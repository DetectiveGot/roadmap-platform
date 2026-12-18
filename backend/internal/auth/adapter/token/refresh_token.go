package token

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
)

type RefreshTokenManager struct{}

var _ application.RefreshTokenManager = (*RefreshTokenManager)(nil)

func NewRefreshTokenManager() *RefreshTokenManager {
	return &RefreshTokenManager{}
}

func (m *RefreshTokenManager) Generate() (string, string, error) {
	var randomBytes [32]byte

	if _, err := rand.Read(randomBytes[:]); err != nil {
		return "", "", err
	}

	rawToken := base64.RawURLEncoding.EncodeToString(randomBytes[:])

	return rawToken, m.Hash(rawToken), nil
}

func (m *RefreshTokenManager) Hash(rawToken string) string {
	hash := sha256.Sum256([]byte(rawToken))

	return hex.EncodeToString(hash[:])
}
