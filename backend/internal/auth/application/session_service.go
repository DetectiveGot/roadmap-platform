package application

import (
	"context"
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
	refreshToken, hashedRefresh, err := r.refreshTokens.Generate()
	if err != nil {
		return LoginCredentials{}, err
	}
	sessionExpiresAt := time.Now().Add(7*24*time.Hour)
	session, err := r.sessions.CreateWithRefreshToken(ctx, userID, hashedRefresh, sessionExpiresAt)
	if err != nil {
		return LoginCredentials{}, err
	}
	accessTokenExpiresAt := time.Now().Add(3 * time.Hour)
	accessToken, err := r.accessTokens.Issue(userID.String(), session.ID.String(), accessTokenExpiresAt)
	if err != nil {
		return LoginCredentials{}, err
	}
	return LoginCredentials{
		AccessToken: accessToken,
		RefreshToken: refreshToken,
		AccessTokenExpiresAt: accessTokenExpiresAt,
		RefreshTokenExpiresAt: sessionExpiresAt,
	}, nil
}

func (r *SessionService) RevokeSession(
	ctx context.Context,
	rawAccessToken string,
) error {
	identity, err := r.accessTokens.Verify(rawAccessToken)
	if err != nil {
		return err
	}
	sessionID, err := uuid.Parse(identity.SessionID)
	if err != nil {
		return ErrInvalidAccessToken
	}
	_, err = r.sessions.RevokeSession(ctx, sessionID)
	return err
}

func (r *SessionService) GetAuthSession(
	ctx context.Context,
	rawAccessToken string,
) (domain.AuthSession, error) {
	identity, err := r.accessTokens.Verify(rawAccessToken)
	if err != nil {
		return domain.AuthSession{}, err
	}
	sessionID, err := uuid.Parse(identity.SessionID)
	if err != nil {
		return domain.AuthSession{}, err
	}
	authSession, err := r.sessions.GetAuthSession(ctx, sessionID)
	if err != nil {
		return domain.AuthSession{}, err
	}
	return authSession, nil
}

func (r *SessionService) Authenticate(
	ctx context.Context,
	rawAccessToken string,
) (AccessTokenIdentity, error) {
	identity, err := r.accessTokens.Verify(rawAccessToken)
	if err != nil {
		return AccessTokenIdentity{}, err
	}
	sessionID, err := uuid.Parse(identity.SessionID)
    if err != nil {
        return AccessTokenIdentity{}, ErrInvalidAccessToken
    }
	authSession, err := r.sessions.GetAuthSession(ctx, sessionID)
	if err != nil {
		return AccessTokenIdentity{}, err
	}
	if identity.UserID != authSession.ID.String() || authSession.RevokedAt != nil || !time.Now().Before(authSession.ExpiresAt) {
		return AccessTokenIdentity{}, ErrInvalidAccessToken
	}
	return identity, nil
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
	session, err := r.sessions.RotateRefreshToken(
		ctx,
		oldTokenHash,
		newTokenHash,
	)
	if err != nil {
		return LoginCredentials{}, err
	}
	accessTokenExpiresAt := time.Now().Add(3*time.Hour)
	if accessTokenExpiresAt.After(session.ExpiresAt) {
		accessTokenExpiresAt = session.ExpiresAt
	}
	accesToken, err := r.accessTokens.Issue(
		session.UserID.String(),
		session.ID.String(),
		accessTokenExpiresAt,
	)
	if err != nil {
		return LoginCredentials{}, err
	}
	return LoginCredentials{
		AccessToken: accesToken,
		RefreshToken: newRefreshToken,
		AccessTokenExpiresAt: accessTokenExpiresAt,
		RefreshTokenExpiresAt: session.ExpiresAt,
	}, nil
}