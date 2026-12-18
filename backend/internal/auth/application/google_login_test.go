package application

import (
	"context"
	"errors"
	"testing"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type fakeGoogleProvider struct {
	identity      GoogleIdentity
	exchangeCalls int
}

func (p *fakeGoogleProvider) AuthorizationURL(
	state, nonce, codeVerifier string,
) string {
	return "https://example.com/authorize"
}

func (p *fakeGoogleProvider) ExchangeIdentity(
	ctx context.Context,
	code, nonce, codeVerifier string,
) (GoogleIdentity, error) {
	p.exchangeCalls++
	return p.identity, nil
}

type fakeOAuthSessionStore struct {
	id      string
	session OAuthSession
	exists  bool
}

func (s *fakeOAuthSessionStore) Save(
	ctx context.Context,
	id string,
	session OAuthSession,
) error {
	s.id = id
	s.session = session
	s.exists = true
	return nil
}

func (s *fakeOAuthSessionStore) Consume(
	ctx context.Context,
	id, state string,
) (OAuthSession, error) {
	if !s.exists || s.id != id || s.session.State != state {
		return OAuthSession{}, ErrInvalidOAuthSession
	}

	s.exists = false
	return s.session, nil
}

func TestGoogleLoginService_Begin(t *testing.T) {
	repo := &fakeUserRepository{}
	provider := &fakeGoogleProvider{}
	store := &fakeOAuthSessionStore{}

	service := NewGoogleLoginService(
		NewService(repo),
		provider,
		store,
	)

	result, err := service.Begin(context.Background())
	if err != nil {
		t.Fatal(err)
	}

	if result.AuthorizationURL != "https://example.com/authorize" {
		t.Error("Incorrect authorization URL")
	}

	if result.SessionID == "" {
		t.Error("Expected a session ID")
	}

	if !store.exists {
		t.Error("Expected OAuth session to be saved")
	}

	if result.SessionID != store.id {
		t.Error("Session ID does not match")
	}

	if store.session.State == "" {
		t.Error("State is missing")
	}

	if store.session.Nonce == "" {
		t.Error("Nonce is missing")
	}

	if store.session.CodeVerifier == "" {
		t.Error("Code verifier is missing")
	}
}

func TestGoogleLoginService_Complete(t *testing.T) {
	expectedUser := domain.User{
		GoogleSub: "google-123",
		Email:     "test@example.com",
		Name:      "Test User",
	}

	repo := &fakeUserRepository{
		findErr: ErrUserNotFound,
	}

	provider := &fakeGoogleProvider{
		identity: GoogleIdentity{
			GoogleSub: expectedUser.GoogleSub,
			Email:     expectedUser.Email,
			Name:      expectedUser.Name,
		},
	}

	store := &fakeOAuthSessionStore{}

	service := NewGoogleLoginService(
		NewService(repo),
		provider,
		store,
	)

	ctx := context.Background()

	start, err := service.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}

	user, err := service.Complete(
		ctx,
		start.SessionID,
		store.session.State,
		"test-code",
	)
	if err != nil {
		t.Fatal(err)
	}

	if user != expectedUser {
		t.Errorf("Expected %v, got %v", expectedUser, user)
	}

	if provider.exchangeCalls != 1 {
		t.Error("Expected one identity exchange")
	}

	if repo.createCalls != 1 {
		t.Error("Expected one user creation")
	}

	if store.exists {
		t.Error("Expected OAuth session to be consumed")
	}

	// Attempt to reuse the same session.
	_, err = service.Complete(
		ctx,
		start.SessionID,
		store.session.State,
		"test-code",
	)

	if !errors.Is(err, ErrInvalidOAuthSession) {
		t.Errorf("Expected ErrInvalidOAuthSession, got %v", err)
	}

	if provider.exchangeCalls != 1 {
		t.Error("Should not exchange identity again")
	}
}

func TestGoogleLoginService_InvalidState(t *testing.T) {
	repo := &fakeUserRepository{}
	provider := &fakeGoogleProvider{}
	store := &fakeOAuthSessionStore{}

	service := NewGoogleLoginService(
		NewService(repo),
		provider,
		store,
	)

	ctx := context.Background()

	start, err := service.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}

	_, err = service.Complete(
		ctx,
		start.SessionID,
		"incorrect-state",
		"test-code",
	)

	if !errors.Is(err, ErrInvalidOAuthSession) {
		t.Errorf("Expected ErrInvalidOAuthSession, got %v", err)
	}

	if provider.exchangeCalls != 0 {
		t.Error("Should not contact Google")
	}

	if repo.createCalls != 0 {
		t.Error("Should not create a user")
	}
}
