package application

import (
	"context"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type UserRepository interface {
	FindByGoogleSub(ctx context.Context, googleSub string) (domain.User, error)
	Create(ctx context.Context, user domain.User) (domain.User, error)
	FindByID(ctx context.Context, userID uuid.UUID) (domain.User, error)
}

type GoogleIdentityProvider interface {
	AuthorizationURL(state, nonce, codeVerifier string) string
	ExchangeIdentity(
		ctx context.Context,
		code, nonce, codeVerifier string,
	) (GoogleIdentity, error)
}

type OAuthSession struct {
	State        string
	Nonce        string
	CodeVerifier string
	ExpiresAt    time.Time
}

type OAuthSessionStore interface {
	Save(ctx context.Context, id string, session OAuthSession) error

	Consume(
		ctx context.Context,
		id string,
		state string,
	) (OAuthSession, error)
}

type AccessTokenIdentity struct {
	UserID    string
	SessionID string
}

type AccessTokenManager interface {
	Issue(
		userID, sessionID string,
		expiresAt time.Time,
	) (string, error)

	Verify(token string) (AccessTokenIdentity, error)
}

type RefreshTokenManager interface {
	Generate() (rawToken, tokenHash string, err error)
	Hash(rawToken string) string
}

type AuthSessionRepository interface {
	CreateWithRefreshToken(
		ctx context.Context,
		userID uuid.UUID,
		tokenHash string,
		expiresAt time.Time,
		prepare func(domain.AuthSession) error,
	) (domain.AuthSession, error)
	RevokeSession(ctx context.Context, sessionID uuid.UUID) (domain.AuthSession, error)
	RevokeByRefreshToken(ctx context.Context, tokenHash string) error
	GetAuthSession(
		ctx context.Context,
		sessionID uuid.UUID,
	) (domain.AuthSession, error)
	RotateRefreshToken(
		ctx context.Context,
		oldTokenHash string,
		newTokenHash string,
		prepare func(domain.AuthSession) error,
	) (domain.AuthSession, error)
}

// LoginTransaction scopes account registration and initial session creation to one transaction.
type LoginTransaction interface {
	WithinTransaction(ctx context.Context, login func(UserRepository, AuthSessionRepository) error) error
}
