package token

import (
	"bytes"
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/golang-jwt/jwt/v5"
)

func setupTokenManager(t *testing.T, keyByte byte) *AccessTokenManager {
	t.Helper()

	secret := base64.StdEncoding.EncodeToString(
		bytes.Repeat([]byte{keyByte}, 32),
	)

	manager, err := NewAccessTokenManager(secret)
	if err != nil {
		t.Fatal(err)
	}

	return manager
}

func TestAccessTokenManager_IssueAndVerify(t *testing.T) {
	manager := setupTokenManager(t, 1)

	rawToken, err := manager.Issue(
		"user-123",
		"session-456",
		time.Now().Add(15*time.Minute),
	)
	if err != nil {
		t.Fatal(err)
	}

	identity, err := manager.Verify(rawToken)
	if err != nil {
		t.Fatal(err)
	}

	if identity.UserID != "user-123" {
		t.Error("Incorrect user ID")
	}

	if identity.SessionID != "session-456" {
		t.Error("Incorrect session ID")
	}
}

func TestAccessTokenManager_ExpiredToken(t *testing.T) {
	manager := setupTokenManager(t, 1)

	claims := accessTokenClaims{
		SessionID: "session-456",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "user-123",
			Issuer:    issuer,
			Audience:  jwt.ClaimStrings{audience},
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-time.Hour)),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-time.Minute)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)

	rawToken, err := token.SignedString(manager.secret)
	if err != nil {
		t.Fatal(err)
	}

	_, err = manager.Verify(rawToken)

	if !errors.Is(err, application.ErrInvalidAccessToken) {
		t.Errorf("Expected ErrInvalidAccessToken, got %v", err)
	}
}

func TestAccessTokenManager_WrongKey(t *testing.T) {
	manager1 := setupTokenManager(t, 1)
	manager2 := setupTokenManager(t, 2)

	rawToken, err := manager1.Issue(
		"user-123",
		"session-456",
		time.Now().Add(15*time.Minute),
	)
	if err != nil {
		t.Fatal(err)
	}

	_, err = manager2.Verify(rawToken)

	if !errors.Is(err, application.ErrInvalidAccessToken) {
		t.Errorf("Expected ErrInvalidAccessToken, got %v", err)
	}
}

func TestAccessTokenManager_TamperedToken(t *testing.T) {
	manager := setupTokenManager(t, 1)
	expiresAt := time.Now().Add(15 * time.Minute)

	original, err := manager.Issue(
		"user-123",
		"session-456",
		expiresAt,
	)
	if err != nil {
		t.Fatal(err)
	}

	other, err := manager.Issue(
		"user-999",
		"session-456",
		expiresAt,
	)
	if err != nil {
		t.Fatal(err)
	}

	parts := strings.Split(original, ".")
	otherParts := strings.Split(other, ".")

	parts[1] = otherParts[1]

	tampered := strings.Join(parts, ".")

	_, err = manager.Verify(tampered)

	if !errors.Is(err, application.ErrInvalidAccessToken) {
		t.Errorf("Expected ErrInvalidAccessToken, got %v", err)
	}
}
