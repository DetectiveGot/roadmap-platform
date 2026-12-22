package application

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type SessionService struct {
	sessions      AuthSessionRepository
	accessTokens  AccessTokenManager
	refreshTokens RefreshTokenManager
}

type LoginCredentials struct {
	AccessToken           string
	RefreshToken          string
	AccessTokenExpiresAt  time.Time
	RefreshTokenExpiresAt time.Time
}

func NewSessionService(
	sessionRepo AuthSessionRepository,
	accessTokenManager AccessTokenManager,
	refreshTokenManager RefreshTokenManager,
) *SessionService {
	return &SessionService{
		sessions:      sessionRepo,
		accessTokens:  accessTokenManager,
		refreshTokens: refreshTokenManager,
	}
}

func (r *SessionService) Create(
	ctx context.Context,
	userID uuid.UUID,
) (LoginCredentials, error) {
	return r.create(ctx, r.sessions, userID)
}

func (r *SessionService) Login(ctx context.Context, transaction LoginTransaction, identity GoogleIdentity) (LoginCredentials, error) {
	var credentials LoginCredentials
	err := transaction.WithinTransaction(ctx, func(users UserRepository, sessions AuthSessionRepository) error {
		user, err := NewService(users).FindOrCreateUser(ctx, identity)
		if err != nil {
			return err
		}
		credentials, err = r.create(ctx, sessions, user.ID)
		return err
	})
	if err != nil {
		return LoginCredentials{}, err
	}
	return credentials, nil
}

func (r *SessionService) create(ctx context.Context, sessions AuthSessionRepository, userID uuid.UUID) (LoginCredentials, error) {
	refreshToken, hashedRefresh, err := r.refreshTokens.Generate()
	if err != nil {
		return LoginCredentials{}, err
	}
	sessionExpiresAt := time.Now().Add(7 * 24 * time.Hour)
	var credentials LoginCredentials
	_, err = sessions.CreateWithRefreshToken(ctx, userID, hashedRefresh, sessionExpiresAt, func(session domain.AuthSession) error {
		var err error
		credentials, err = r.issueCredentials(session, refreshToken)
		return err
	})
	if err != nil {
		return LoginCredentials{}, err
	}
	return credentials, nil
}

// Logout prefers the refresh credential, which remains usable after the access JWT expires.
func (r *SessionService) Logout(ctx context.Context, rawRefreshToken, rawAccessToken string) error {
	if rawRefreshToken != "" {
		return r.sessions.RevokeByRefreshToken(ctx, r.refreshTokens.Hash(rawRefreshToken))
	}
	return r.RevokeSession(ctx, rawAccessToken)
}

func (r *SessionService) RevokeSession(
	ctx context.Context,
	rawAccessToken string,
) error {
	session, err := r.Authenticate(ctx, rawAccessToken)
	if err != nil {
		return err
	}
	_, err = r.sessions.RevokeSession(ctx, session.ID)
	if errors.Is(err, ErrAuthSessionNotFound) {
		return ErrInvalidAccessToken
	}
	return err
}

func (r *SessionService) Authenticate(
	ctx context.Context,
	rawAccessToken string,
) (domain.AuthSession, error) {
	identity, err := r.accessTokens.Verify(rawAccessToken)
	if err != nil {
		return domain.AuthSession{}, err
	}
	sessionID, err := uuid.Parse(identity.SessionID)
	if err != nil {
		return domain.AuthSession{}, ErrInvalidAccessToken
	}
	userID, err := uuid.Parse(identity.UserID)
	if err != nil {
		return domain.AuthSession{}, ErrInvalidAccessToken
	}

	authSession, err := r.sessions.GetAuthSession(ctx, sessionID)
	if errors.Is(err, ErrAuthSessionNotFound) {
		return domain.AuthSession{}, ErrInvalidAccessToken
	}
	if err != nil {
		return domain.AuthSession{}, err
	}
	if authSession.ID != sessionID || authSession.UserID != userID ||
		authSession.RevokedAt != nil || !time.Now().Before(authSession.ExpiresAt) {
		return domain.AuthSession{}, ErrInvalidAccessToken
	}
	return authSession, nil
}

func (r *SessionService) Refresh(
	ctx context.Context,
	rawRefreshToken string,
) (LoginCredentials, error) {
	if rawRefreshToken == "" {
		return LoginCredentials{}, ErrInvalidRefreshToken
	}
	oldTokenHash := r.refreshTokens.Hash(rawRefreshToken)
	newRefreshToken, newTokenHash, err := r.refreshTokens.Generate()
	if err != nil {
		return LoginCredentials{}, err
	}
	var credentials LoginCredentials
	_, err = r.sessions.RotateRefreshToken(
		ctx,
		oldTokenHash,
		newTokenHash,
		func(session domain.AuthSession) error {
			var err error
			credentials, err = r.issueCredentials(session, newRefreshToken)
			return err
		},
	)
	if err != nil {
		return LoginCredentials{}, err
	}
	return credentials, nil
}

func (r *SessionService) issueCredentials(session domain.AuthSession, refreshToken string) (LoginCredentials, error) {
	accessTokenExpiresAt := time.Now().Add(3 * time.Hour)
	if accessTokenExpiresAt.After(session.ExpiresAt) {
		accessTokenExpiresAt = session.ExpiresAt
	}
	accessTokenExpiresAt = accessTokenExpiresAt.Truncate(time.Second)
	if !accessTokenExpiresAt.After(time.Now()) {
		return LoginCredentials{}, ErrInvalidRefreshToken
	}
	accessToken, err := r.accessTokens.Issue(
		session.UserID.String(),
		session.ID.String(),
		accessTokenExpiresAt,
	)
	if err != nil {
		if !accessTokenExpiresAt.After(time.Now()) {
			return LoginCredentials{}, ErrInvalidRefreshToken
		}
		return LoginCredentials{}, err
	}
	return LoginCredentials{
		AccessToken:           accessToken,
		RefreshToken:          refreshToken,
		AccessTokenExpiresAt:  accessTokenExpiresAt,
		RefreshTokenExpiresAt: session.ExpiresAt,
	}, nil
}
