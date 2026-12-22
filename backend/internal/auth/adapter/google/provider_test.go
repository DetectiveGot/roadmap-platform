package google

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

func TestAuthorizationURL(t *testing.T) {
	provider := &Provider{
		oauthConfig: oauth2.Config{
			ClientID:    "test-client-id",
			RedirectURL: "http://localhost:8082/api/v1/auth/google/callback",
			Endpoint: oauth2.Endpoint{
				AuthURL: "https://accounts.google.com/o/oauth2/v2/auth",
			},
			Scopes: []string{"openid", "email", "profile"},
		},
	}
	verifier := oauth2.GenerateVerifier()
	authURL := provider.AuthorizationURL(
		"test-state",
		"test-nonce",
		verifier,
	)
	parsed, err := url.Parse(authURL)
	if err != nil {
		t.Fatal(err)
	}
	query := parsed.Query()
	if query.Get("state") != "test-state" {
		t.Error("Incorrect state")
	}

	if query.Get("nonce") != "test-nonce" {
		t.Error("Incorrect nonce")
	}

	if query.Get("client_id") != "test-client-id" {
		t.Error("Incorrect client ID")
	}

	if query.Get("code_challenge_method") != "S256" {
		t.Error("Incorrect PKCE method")
	}

	if query.Get("code_challenge") != oauth2.S256ChallengeFromVerifier(verifier) {
		t.Error("Incorrect PKCE challenge")
	}
}

func TestExchangeIdentity_MissingIDToken(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(
		func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Write([]byte(`{
				"access_token": "test-access-token",
				"token_type": "Bearer"
			}`))
		},
	))
	defer server.Close()

	provider := &Provider{
		oauthConfig: oauth2.Config{
			ClientID:     "test-client-id",
			ClientSecret: "test-client-secret",
			Endpoint: oauth2.Endpoint{
				TokenURL: server.URL,
			},
		},
	}

	_, err := provider.ExchangeIdentity(
		context.Background(),
		"test-code",
		"test-nonce",
		oauth2.GenerateVerifier(),
	)

	if !errors.Is(err, application.ErrInvalidGoogleIdentity) || !strings.Contains(err.Error(), "missing ID token") {
		t.Errorf("Expected missing ID token error, got %v", err)
	}
}

func createTestIDToken(
	t *testing.T,
	key *rsa.PrivateKey,
	nonce string,
) string {
	t.Helper()

	now := time.Now()

	claims := map[string]any{
		"iss":   "https://accounts.google.com",
		"aud":   "test-client-id",
		"sub":   "google-123",
		"email": "test@gmail.com",
		"name":  "Test User",
		"nonce": nonce,
		"iat":   now.Unix(),
		"exp":   now.Add(5 * time.Minute).Unix(),
	}

	payload, err := json.Marshal(claims)
	if err != nil {
		t.Fatal(err)
	}

	header := base64.RawURLEncoding.EncodeToString(
		[]byte(`{"alg":"RS256","typ":"JWT"}`),
	)

	message := header + "." +
		base64.RawURLEncoding.EncodeToString(payload)

	digest := sha256.Sum256([]byte(message))

	signature, err := rsa.SignPKCS1v15(
		rand.Reader,
		key,
		crypto.SHA256,
		digest[:],
	)
	if err != nil {
		t.Fatal(err)
	}

	return message + "." +
		base64.RawURLEncoding.EncodeToString(signature)
}

func TestExchangeIdentity_Verification(t *testing.T) {
	trustedKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}

	untrustedKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name    string
		nonce   string
		key     *rsa.PrivateKey
		wantErr bool
	}{
		{"valid token", "test-nonce", trustedKey, false},
		{"wrong nonce", "wrong-nonce", trustedKey, true},
		{"invalid signature", "test-nonce", untrustedKey, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rawIDToken := createTestIDToken(t, tt.key, tt.nonce)

			server := httptest.NewServer(http.HandlerFunc(
				func(w http.ResponseWriter, r *http.Request) {
					w.Header().Set("Content-Type", "application/json")

					json.NewEncoder(w).Encode(map[string]any{
						"access_token": "test-access-token",
						"token_type":   "Bearer",
						"id_token":     rawIDToken,
					})
				},
			))
			defer server.Close()

			provider := &Provider{
				oauthConfig: oauth2.Config{
					ClientID:     "test-client-id",
					ClientSecret: "test-client-secret",
					Endpoint: oauth2.Endpoint{
						TokenURL: server.URL,
					},
				},
				verifier: oidc.NewVerifier(
					"https://accounts.google.com",
					&oidc.StaticKeySet{
						PublicKeys: []crypto.PublicKey{
							&trustedKey.PublicKey,
						},
					},
					&oidc.Config{ClientID: "test-client-id"},
				),
			}

			identity, err := provider.ExchangeIdentity(
				context.Background(),
				"test-code",
				"test-nonce",
				oauth2.GenerateVerifier(),
			)

			if tt.wantErr {
				if err == nil {
					t.Fatal("Expected an error")
				}
				return
			}

			if err != nil {
				t.Fatal(err)
			}

			if identity.GoogleSub != "google-123" ||
				identity.Email != "test@gmail.com" ||
				identity.Name != "Test User" {
				t.Errorf("Incorrect identity: %v", identity)
			}
		})
	}
}
