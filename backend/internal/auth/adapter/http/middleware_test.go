package http

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"log"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
	"github.com/gofiber/fiber/v3"
	"github.com/golang-jwt/jwt/v5"
)

type middlewareSessionRepository struct {
	application.AuthSessionRepository
	session domain.AuthSession
	err     error
}

func (r middlewareSessionRepository) GetAuthSession(context.Context, uuid.UUID) (domain.AuthSession, error) {
	return r.session, r.err
}

func TestAuthMiddleware(t *testing.T) {
	now := time.Now()
	session := domain.AuthSession{ID: uuid.New(), UserID: uuid.New(), ExpiresAt: now.Add(time.Hour)}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	manager, err := token.NewAccessTokenManager(base64.StdEncoding.EncodeToString(key))
	if err != nil {
		t.Fatal(err)
	}
	validToken, err := manager.Issue(session.UserID.String(), session.ID.String(), now.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	expiredToken, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": session.UserID.String(),
		"sid": session.ID.String(),
		"iss": "roadmap-platform",
		"aud": "roadmap-api",
		"iat": now.Add(-2 * time.Hour).Unix(),
		"exp": now.Add(-time.Hour).Unix(),
	}).SignedString(key)
	if err != nil {
		t.Fatal(err)
	}

	expiredSession := session
	expiredSession.ExpiresAt = now.Add(-time.Second)
	revokedSession := session
	revokedSession.RevokedAt = &now
	mismatchedSession := session
	mismatchedSession.UserID = uuid.New()
	databaseError := errors.New("unexpected database failure")

	tests := []struct {
		name       string
		cookie     string
		session    domain.AuthSession
		lookupErr  error
		wantStatus int
	}{
		{name: "active session", cookie: validToken, session: session, wantStatus: nethttp.StatusOK},
		{name: "missing cookie", session: session, wantStatus: nethttp.StatusUnauthorized},
		{name: "invalid JWT", cookie: "invalid-jwt", session: session, wantStatus: nethttp.StatusUnauthorized},
		{name: "expired JWT", cookie: expiredToken, session: session, wantStatus: nethttp.StatusUnauthorized},
		{name: "missing session", cookie: validToken, lookupErr: application.ErrAuthSessionNotFound, wantStatus: nethttp.StatusUnauthorized},
		{name: "expired session", cookie: validToken, session: expiredSession, wantStatus: nethttp.StatusUnauthorized},
		{name: "revoked session", cookie: validToken, session: revokedSession, wantStatus: nethttp.StatusUnauthorized},
		{name: "mismatched user", cookie: validToken, session: mismatchedSession, wantStatus: nethttp.StatusUnauthorized},
		{name: "database error", cookie: validToken, lookupErr: databaseError, wantStatus: nethttp.StatusInternalServerError},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var logs bytes.Buffer
			previous := log.Writer()
			log.SetOutput(&logs)
			t.Cleanup(func() { log.SetOutput(previous) })
			repo := middlewareSessionRepository{session: tt.session, err: tt.lookupErr}
			service := application.NewSessionService(repo, manager, nil)
			handler := NewHandler(nil, service, nil, Config{})
			app := fiber.New()
			app.Get("/protected", handler.AuthMiddleware, func(c fiber.Ctx) error {
				userID, userOK := c.Locals("user_id").(uuid.UUID)
				sessionID, sessionOK := c.Locals("session_id").(uuid.UUID)
				if !userOK || userID != session.UserID || !sessionOK || sessionID != session.ID {
					return c.SendStatus(fiber.StatusBadRequest)
				}
				return c.SendStatus(fiber.StatusOK)
			})

			req := httptest.NewRequest(nethttp.MethodGet, "/protected", nil)
			if tt.cookie != "" {
				req.AddCookie(&nethttp.Cookie{Name: "access_token", Value: tt.cookie})
			}
			resp, err := app.Test(req)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			if resp.StatusCode != tt.wantStatus {
				t.Fatalf("status = %d, want %d", resp.StatusCode, tt.wantStatus)
			}
			body, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(string(body), databaseError.Error()) {
				t.Error("response disclosed an internal database error")
			}
			if tt.wantStatus == nethttp.StatusInternalServerError {
				if !strings.Contains(logs.String(), `method="GET" route="/protected"`) || strings.Contains(logs.String(), databaseError.Error()) || strings.Contains(logs.String(), tt.cookie) {
					t.Error("expected safe diagnostics for the unexpected authentication error")
				}
			} else if logs.Len() != 0 {
				t.Error("expected authentication results should not emit unexpected error logs")
			}
			if tt.wantStatus != nethttp.StatusOK {
				var response authErrorResponse
				wantCode := "UNAUTHORIZED"
				if tt.wantStatus == nethttp.StatusInternalServerError {
					wantCode = "INTERNAL_ERROR"
				}
				if err := json.Unmarshal(body, &response); err != nil || response.Code != wantCode || response.Message == "" {
					t.Errorf("expected structured error %s", wantCode)
				}
			}
		})
	}
}
