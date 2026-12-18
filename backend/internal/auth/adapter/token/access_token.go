package token

import (
	"encoding/base64"
	"errors"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/golang-jwt/jwt/v5"
)

const (
	issuer   = "roadmap-platform"
	audience = "roadmap-api"
)

type AccessTokenManager struct {
	secret []byte
}

type accessTokenClaims struct {
	SessionID string `json:"sid"`
	jwt.RegisteredClaims
}

var _ application.AccessTokenManager = (*AccessTokenManager)(nil)

func NewAccessTokenManager(secret string) (*AccessTokenManager, error) {
	key, err := base64.StdEncoding.DecodeString(secret)

	if err != nil || len(key) < 32 {
		return nil, errors.New("invalid JWT signing key")
	}

	return &AccessTokenManager{
		secret: key,
	}, nil
}

func (m *AccessTokenManager) Issue(
	userID, sessionID string,
	expiresAt time.Time,
) (string, error) {
	now := time.Now()

	if userID == "" || sessionID == "" ||
		!expiresAt.Truncate(time.Second).After(now) {
		return "", errors.New("invalid access token parameters")
	}

	claims := accessTokenClaims{
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    issuer,
			Audience:  jwt.ClaimStrings{audience},
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)

	return token.SignedString(m.secret)
}

func (m *AccessTokenManager) Verify(
	rawToken string,
) (application.AccessTokenIdentity, error) {
	claims := &accessTokenClaims{}

	token, err := jwt.ParseWithClaims(
		rawToken,
		claims,
		func(token *jwt.Token) (any, error) {
			return m.secret, nil
		},
		jwt.WithValidMethods([]string{"HS256"}),
		jwt.WithIssuer(issuer),
		jwt.WithAudience(audience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(),
	)

	if err != nil || !token.Valid {
		return application.AccessTokenIdentity{},
			application.ErrInvalidAccessToken
	}

	if claims.Subject == "" || claims.SessionID == "" ||
		claims.IssuedAt == nil {
		return application.AccessTokenIdentity{},
			application.ErrInvalidAccessToken
	}

	return application.AccessTokenIdentity{
		UserID:    claims.Subject,
		SessionID: claims.SessionID,
	}, nil
}
