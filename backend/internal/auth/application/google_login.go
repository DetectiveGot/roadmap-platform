package application

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type GoogleLoginService struct {
	users    *Service
	provider GoogleIdentityProvider
	sessions OAuthSessionStore
}

func NewGoogleLoginService(
	users *Service,
	provider GoogleIdentityProvider,
	sessions OAuthSessionStore,
) *GoogleLoginService {
	return &GoogleLoginService{
		users:    users,
		provider: provider,
		sessions: sessions,
	}
}

type GoogleLoginStart struct {
	AuthorizationURL string
	SessionID        string
	ExpiresAt        time.Time
}

func (s *GoogleLoginService) Begin(
	ctx context.Context,
) (GoogleLoginStart, error) {
	sessionID := rand.Text()
	state := rand.Text()
	nonce := rand.Text()

	var verifierBytes [32]byte
	if _, err := rand.Read(verifierBytes[:]); err != nil {
		return GoogleLoginStart{}, err
	}

	codeVerifier := base64.RawURLEncoding.EncodeToString(
		verifierBytes[:],
	)

	session := OAuthSession{
		State:        state,
		Nonce:        nonce,
		CodeVerifier: codeVerifier,
		ExpiresAt:    time.Now().Add(5 * time.Minute),
	}

	if err := s.sessions.Save(ctx, sessionID, session); err != nil {
		return GoogleLoginStart{}, err
	}

	return GoogleLoginStart{
		AuthorizationURL: s.provider.AuthorizationURL(
			state,
			nonce,
			codeVerifier,
		),
		SessionID: sessionID,
		ExpiresAt: session.ExpiresAt,
	}, nil
}

func (s *GoogleLoginService) Complete(
	ctx context.Context,
	sessionID, state, code string,
) (domain.User, error) {
	if sessionID == "" || state == "" || code == "" {
		return domain.User{}, ErrInvalidOAuthSession
	}

	session, err := s.sessions.Consume(ctx, sessionID, state)
	if err != nil {
		return domain.User{}, err
	}

	identity, err := s.provider.ExchangeIdentity(
		ctx,
		code,
		session.Nonce,
		session.CodeVerifier,
	)
	if err != nil {
		return domain.User{}, err
	}

	return s.users.FindOrCreateUser(ctx, identity)
}
