package application

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"time"
)

type GoogleLoginService struct {
	provider       GoogleIdentityProvider
	sessions       OAuthSessionStore
	sessionService *SessionService
	transaction    LoginTransaction
}

func NewGoogleLoginService(
	provider GoogleIdentityProvider,
	sessions OAuthSessionStore,
	sessionService *SessionService,
	transaction LoginTransaction,
) *GoogleLoginService {
	return &GoogleLoginService{
		provider:       provider,
		sessions:       sessions,
		sessionService: sessionService,
		transaction:    transaction,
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
) (LoginCredentials, error) {
	if sessionID == "" || state == "" || code == "" {
		return LoginCredentials{}, ErrInvalidOAuthSession
	}

	session, err := s.sessions.Consume(ctx, sessionID, state)
	if err != nil {
		return LoginCredentials{}, err
	}

	identity, err := s.provider.ExchangeIdentity(
		ctx,
		code,
		session.Nonce,
		session.CodeVerifier,
	)
	if err != nil {
		return LoginCredentials{}, err
	}

	return s.sessionService.Login(ctx, s.transaction, identity)
}
