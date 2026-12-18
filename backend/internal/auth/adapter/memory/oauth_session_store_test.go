package memory

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
)

func testSession() application.OAuthSession {
	return application.OAuthSession{
		State:        "test-state",
		Nonce:        "test-nonce",
		CodeVerifier: "test-verifier",
		ExpiresAt:    time.Now().Add(5 * time.Minute),
	}
}

func TestOAuthSessionStore_SaveAndConsume(t *testing.T) {
	store := NewOAuthSessionStore()
	ctx := context.Background()
	session := testSession()

	if err := store.Save(ctx, "session-id", session); err != nil {
		t.Fatal(err)
	}

	result, err := store.Consume(ctx, "session-id", session.State)
	if err != nil {
		t.Fatal(err)
	}

	if result != session {
		t.Error("Returned session does not match")
	}

	_, err = store.Consume(ctx, "session-id", session.State)
	if !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Error("Session should not be reusable")
	}
}

func TestOAuthSessionStore_InvalidState(t *testing.T) {
	store := NewOAuthSessionStore()
	ctx := context.Background()
	session := testSession()

	if err := store.Save(ctx, "session-id", session); err != nil {
		t.Fatal(err)
	}

	_, err := store.Consume(ctx, "session-id", "wrong-state")
	if !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Error("Expected invalid state to be rejected")
	}

	_, err = store.Consume(ctx, "session-id", session.State)
	if err != nil {
		t.Fatal("Correct state should still work:", err)
	}
}

func TestOAuthSessionStore_ExpiredSession(t *testing.T) {
	store := NewOAuthSessionStore()
	ctx := context.Background()

	session := testSession()
	session.ExpiresAt = time.Now().Add(-time.Minute)

	store.sessions["session-id"] = session

	_, err := store.Consume(ctx, "session-id", session.State)

	if !errors.Is(err, application.ErrInvalidOAuthSession) {
		t.Error("Expected expired session to be rejected")
	}

	if _, exists := store.sessions["session-id"]; exists {
		t.Error("Expired session should be removed")
	}
}

func TestOAuthSessionStore_ConcurrentConsume(t *testing.T) {
	store := NewOAuthSessionStore()
	ctx := context.Background()
	session := testSession()

	if err := store.Save(ctx, "session-id", session); err != nil {
		t.Fatal(err)
	}

	results := make(chan error, 2)

	for i := 0; i < 2; i++ {
		go func() {
			_, err := store.Consume(ctx, "session-id", session.State)
			results <- err
		}()
	}

	successes := 0

	for i := 0; i < 2; i++ {
		err := <-results

		if err == nil {
			successes++
		} else if !errors.Is(err, application.ErrInvalidOAuthSession) {
			t.Errorf("Unexpected error: %v", err)
		}
	}

	if successes != 1 {
		t.Errorf("Expected exactly 1 successful consumption, got %d", successes)
	}
}
