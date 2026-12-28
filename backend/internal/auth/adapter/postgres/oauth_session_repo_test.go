package postgres

import (
	"context"
	"crypto/rand"
	"errors"
	"testing"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/jackc/pgx/v5/pgxpool"
)

func testOAuthSession() application.OAuthSession {
	return application.OAuthSession{
		State:        "test-state",
		Nonce:        "test-nonce",
		CodeVerifier: "test-verifier",
		ExpiresAt:    time.Now().Add(5 * time.Minute),
	}
}

// newOAuthSessionID returns an unused ID and deletes its row after the test.
func newOAuthSessionID(t *testing.T, pool *pgxpool.Pool) string {
	t.Helper()
	id := "test-" + rand.Text()
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), "DELETE FROM oauth_sessions WHERE id = $1", id); err != nil {
			t.Error(err)
		}
	})
	return id
}

func insertExpiredOAuthSession(t *testing.T, pool *pgxpool.Pool, id string) {
	t.Helper()
	_, err := pool.Exec(context.Background(), `
		INSERT INTO oauth_sessions (id, state, nonce, code_verifier, expires_at)
		VALUES ($1, 'test-state', 'test-nonce', 'test-verifier', $2)
	`, id, time.Now().Add(-time.Minute))
	if err != nil {
		t.Fatal(err)
	}
}

func TestOAuthSessionRepository_AnotherCopyFinishesSignIn(t *testing.T) {
	ctx := context.Background()
	// Two pools stand for two running copies of the backend.
	firstPool, secondPool := setupTestDB(t), setupTestDB(t)
	first, second := NewOAuthSessionRepository(firstPool), NewOAuthSessionRepository(secondPool)
	id := newOAuthSessionID(t, firstPool)
	session := testOAuthSession()

	if err := first.Save(ctx, id, session); err != nil {
		t.Fatal(err)
	}
	result, err := second.Consume(ctx, id, session.State)
	if err != nil {
		t.Fatal(err)
	}
	if result.State != session.State || result.Nonce != session.Nonce || result.CodeVerifier != session.CodeVerifier {
		t.Error("Returned session does not match")
	}
	// PostgreSQL keeps microseconds, so the time can differ by less than one.
	if diff := result.ExpiresAt.Sub(session.ExpiresAt).Abs(); diff > time.Microsecond {
		t.Errorf("ExpiresAt differs by %v", diff)
	}

	if _, err := first.Consume(ctx, id, session.State); !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Errorf("Second use error = %v, want ErrInvalidOAuthSession", err)
	}
}

func TestOAuthSessionRepository_WrongStateKeepsSession(t *testing.T) {
	ctx := context.Background()
	pool := setupTestDB(t)
	repo := NewOAuthSessionRepository(pool)
	id := newOAuthSessionID(t, pool)
	session := testOAuthSession()

	if err := repo.Save(ctx, id, session); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Consume(ctx, id, "wrong-state"); !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Errorf("Wrong state error = %v, want ErrInvalidOAuthSession", err)
	}
	if _, err := repo.Consume(ctx, id, session.State); err != nil {
		t.Errorf("Correct state should still work: %v", err)
	}
}

func TestOAuthSessionRepository_UnknownSession(t *testing.T) {
	repo := NewOAuthSessionRepository(setupTestDB(t))
	if _, err := repo.Consume(context.Background(), "test-"+rand.Text(), "test-state"); !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Errorf("Unknown session error = %v, want ErrInvalidOAuthSession", err)
	}
}

func TestOAuthSessionRepository_ExpiredSession(t *testing.T) {
	ctx := context.Background()
	pool := setupTestDB(t)
	repo := NewOAuthSessionRepository(pool)
	expiredID, newID := newOAuthSessionID(t, pool), newOAuthSessionID(t, pool)
	insertExpiredOAuthSession(t, pool, expiredID)

	if _, err := repo.Consume(ctx, expiredID, "test-state"); !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Errorf("Expired session error = %v, want ErrInvalidOAuthSession", err)
	}

	// The next sign-in clears it away.
	if err := repo.Save(ctx, newID, testOAuthSession()); err != nil {
		t.Fatal(err)
	}
	var exists bool
	if err := pool.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM oauth_sessions WHERE id = $1)", expiredID).Scan(&exists); err != nil {
		t.Fatal(err)
	}
	if exists {
		t.Error("Expired session should be removed")
	}
}

func TestOAuthSessionRepository_SaveRejects(t *testing.T) {
	ctx := context.Background()
	pool := setupTestDB(t)
	repo := NewOAuthSessionRepository(pool)
	id := newOAuthSessionID(t, pool)

	invalid := map[string]func(*application.OAuthSession){
		"no state":         func(s *application.OAuthSession) { s.State = "" },
		"no nonce":         func(s *application.OAuthSession) { s.Nonce = "" },
		"no code verifier": func(s *application.OAuthSession) { s.CodeVerifier = "" },
		"already expired":  func(s *application.OAuthSession) { s.ExpiresAt = time.Now().Add(-time.Second) },
	}
	for name, change := range invalid {
		session := testOAuthSession()
		change(&session)
		if err := repo.Save(ctx, id, session); !errors.Is(err, application.ErrInvalidOAuthSession) {
			t.Errorf("%s: error = %v, want ErrInvalidOAuthSession", name, err)
		}
	}
	if err := repo.Save(ctx, "", testOAuthSession()); !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Errorf("no ID: error = %v, want ErrInvalidOAuthSession", err)
	}

	// An ID that is in use is never replaced.
	if err := repo.Save(ctx, id, testOAuthSession()); err != nil {
		t.Fatal(err)
	}
	other := testOAuthSession()
	other.State = "other-state"
	if err := repo.Save(ctx, id, other); !errors.Is(err, application.ErrOAuthSessionExists) {
		t.Errorf("Used ID error = %v, want ErrOAuthSessionExists", err)
	}
	if _, err := repo.Consume(ctx, id, "test-state"); err != nil {
		t.Errorf("First session should be unchanged: %v", err)
	}
}

func TestOAuthSessionRepository_ConcurrentConsume(t *testing.T) {
	ctx := context.Background()
	pool := setupTestDB(t)
	repo := NewOAuthSessionRepository(pool)
	id := newOAuthSessionID(t, pool)
	session := testOAuthSession()
	if err := repo.Save(ctx, id, session); err != nil {
		t.Fatal(err)
	}

	const requests = 8
	start := make(chan struct{})
	results := make(chan error, requests)
	for range requests {
		go func() {
			<-start
			_, err := repo.Consume(ctx, id, session.State)
			results <- err
		}()
	}
	close(start)

	successes := 0
	for range requests {
		if err := <-results; err == nil {
			successes++
		} else if !errors.Is(err, application.ErrInvalidOAuthSession) {
			t.Errorf("Unexpected error: %v", err)
		}
	}
	if successes != 1 {
		t.Errorf("Sign-in was used %d times, want 1", successes)
	}
}
