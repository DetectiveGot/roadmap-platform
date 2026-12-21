package application

import (
	"context"
	"time"
	"uuid"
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