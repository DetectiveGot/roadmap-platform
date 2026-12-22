package postgres

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"testing"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/jackc/pgx/v5/pgxpool"
)

func testAccessTokenManager(t *testing.T) *token.AccessTokenManager {
	t.Helper()
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	manager, err := token.NewAccessTokenManager(base64.StdEncoding.EncodeToString(key))
	if err != nil {
		t.Fatal(err)
	}
	return manager
}

func testGoogleIdentity(t *testing.T, pool *pgxpool.Pool) application.GoogleIdentity {
	t.Helper()
	identity := application.GoogleIdentity{
		GoogleSub: "test-" + rand.Text(), Email: "test@example.com", Name: "Test User",
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := pool.Exec(ctx, "DELETE FROM users WHERE google_sub=$1", identity.GoogleSub); err != nil {
			t.Error(err)
		}
	})
	return identity
}

type failingAccessTokenManager struct {
	application.AccessTokenManager
	err error
}

func (m failingAccessTokenManager) Issue(string, string, time.Time) (string, error) {
	return "", m.err
}

func TestLoginTransaction_RollsBackFailedTokenIssuance(t *testing.T) {
	pool := setupTestDB(t)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	identity := testGoogleIdentity(t, pool)
	users := NewUserRepository(pool)
	sessions := NewAuthSessionRepository(pool)
	transaction := NewLoginTransaction(pool)
	manager := testAccessTokenManager(t)
	refresh := token.NewRefreshTokenManager()
	signerErr := errors.New("test signing failure")
	failing := application.NewSessionService(sessions, failingAccessTokenManager{manager, signerErr}, refresh)
	service := application.NewSessionService(sessions, manager, refresh)

	credentials, err := failing.Login(ctx, transaction, identity)
	if !errors.Is(err, signerErr) || credentials != (application.LoginCredentials{}) {
		t.Fatal("expected failed login without credentials")
	}
	if _, err := users.FindByGoogleSub(ctx, identity.GoogleSub); !errors.Is(err, application.ErrUserNotFound) {
		t.Fatal("failed login persisted an account or lookup failed")
	}

	credentials, err = service.Login(ctx, transaction, identity)
	if err != nil {
		t.Fatal(err)
	}
	first, err := service.Authenticate(ctx, credentials.AccessToken)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := failing.Login(ctx, transaction, identity); !errors.Is(err, signerErr) {
		t.Fatal("returning login should fail when signing fails")
	}
	var count int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM auth_sessions WHERE user_id=$1", first.UserID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("failed returning login left %d sessions, want 1", count)
	}
	credentials, err = service.Login(ctx, transaction, identity)
	if err != nil {
		t.Fatal(err)
	}
	second, err := service.Authenticate(ctx, credentials.AccessToken)
	if err != nil {
		t.Fatal(err)
	}
	if second.UserID != first.UserID || second.ID == first.ID {
		t.Fatal("returning login must keep the existing account and create a new session")
	}
}

func TestRefresh_RollbackAndReuseDetection(t *testing.T) {
	pool := setupTestDB(t)
	user := createTestUser(t, NewUserRepository(pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	manager := testAccessTokenManager(t)
	refresh := token.NewRefreshTokenManager()
	sessions := NewAuthSessionRepository(pool)
	service := application.NewSessionService(sessions, manager, refresh)
	credentials, err := service.Create(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}
	session, err := service.Authenticate(ctx, credentials.AccessToken)
	if err != nil {
		t.Fatal(err)
	}
	signerErr := errors.New("test signing failure")
	failing := application.NewSessionService(sessions, failingAccessTokenManager{manager, signerErr}, refresh)
	failed, err := failing.Refresh(ctx, credentials.RefreshToken)
	if !errors.Is(err, signerErr) || failed != (application.LoginCredentials{}) {
		t.Fatal("expected refresh to fail without returning replacement credentials")
	}
	var usedAt *time.Time
	if err := pool.QueryRow(ctx, "SELECT used_at FROM refresh_tokens WHERE token_hash=$1", refresh.Hash(credentials.RefreshToken)).Scan(&usedAt); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM refresh_tokens WHERE session_id=$1", session.ID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if usedAt != nil || count != 1 {
		t.Fatal("failed signing consumed or duplicated a refresh credential")
	}
	rotated, err := service.Refresh(ctx, credentials.RefreshToken)
	if err != nil {
		t.Fatal(err)
	}
	if rotated.RefreshToken == credentials.RefreshToken {
		t.Fatal("refresh must issue a different token")
	}
	if _, err := service.Authenticate(ctx, rotated.AccessToken); err != nil {
		t.Fatal(err)
	}
	if _, err := service.Refresh(ctx, credentials.RefreshToken); !errors.Is(err, application.ErrInvalidRefreshToken) {
		t.Fatal("consumed refresh credential was accepted")
	}
	if _, err := service.Authenticate(ctx, rotated.AccessToken); !errors.Is(err, application.ErrInvalidAccessToken) {
		t.Fatal("replay must invalidate access JWTs")
	}
	if _, err := service.Refresh(ctx, rotated.RefreshToken); !errors.Is(err, application.ErrInvalidRefreshToken) {
		t.Fatal("replay must invalidate replacement refresh credentials")
	}
}

func TestRefresh_ConcurrentReuse(t *testing.T) {
	pool := setupTestDB(t)
	user := createTestUser(t, NewUserRepository(pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	service := application.NewSessionService(NewAuthSessionRepository(pool), testAccessTokenManager(t), token.NewRefreshTokenManager())
	credentials, err := service.Create(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}
	type result struct {
		credentials application.LoginCredentials
		err         error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	for i := 0; i < 2; i++ {
		go func() {
			<-start
			issued, err := service.Refresh(ctx, credentials.RefreshToken)
			results <- result{issued, err}
		}()
	}
	close(start)
	var success application.LoginCredentials
	succeeded, rejected := 0, 0
	for i := 0; i < 2; i++ {
		out := <-results
		switch {
		case out.err == nil:
			succeeded++
			success = out.credentials
		case errors.Is(out.err, application.ErrInvalidRefreshToken):
			rejected++
		default:
			t.Fatal(out.err)
		}
	}
	if succeeded != 1 || rejected != 1 {
		t.Fatal("concurrent refresh must rotate once and detect reuse")
	}
	if _, err := service.Authenticate(ctx, success.AccessToken); !errors.Is(err, application.ErrInvalidAccessToken) {
		t.Fatal("concurrent reuse must revoke the session")
	}
}
