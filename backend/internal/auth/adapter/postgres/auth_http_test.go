package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	authhttp "github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/http"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/memory"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/gofiber/fiber/v3"
)

type callbackProvider struct {
	identity  application.GoogleIdentity
	err       error
	exchanges int
}

func (p *callbackProvider) AuthorizationURL(state, _, _ string) string {
	return "https://accounts.example.test/authorize?state=" + url.QueryEscape(state)
}

func (p *callbackProvider) ExchangeIdentity(context.Context, string, string, string) (application.GoogleIdentity, error) {
	p.exchanges++
	return p.identity, p.err
}

func TestCookieAuthenticationFlow(t *testing.T) {
	tests := []struct {
		name, roadmapURL, origin, sameSite string
		secure                              bool
		cookieSameSite                      http.SameSite
	}{
		{"local", "http://localhost:3000/roadmaps", "http://localhost:3000", "Lax", false, http.SameSiteLaxMode},
		{"production cross-site", "https://app.example.test/roadmaps", "https://app.example.test", "None", true, http.SameSiteNoneMode},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			pool := setupTestDB(t)
			identity := testGoogleIdentity(t, pool)
			users := NewUserRepository(pool)
			service := application.NewSessionService(NewAuthSessionRepository(pool), testAccessTokenManager(t), token.NewRefreshTokenManager())
			provider := &callbackProvider{identity: identity}
			login := application.NewGoogleLoginService(provider, memory.NewOAuthSessionStore(), service, NewLoginTransaction(pool))
			handler := authhttp.NewHandler(login, service, application.NewService(users), authhttp.Config{
				RoadmapURL: tt.roadmapURL, FrontendOrigin: tt.origin,
				CookieSameSite: tt.sameSite, SecureCookies: tt.secure,
			})
			app := fiber.New()
			app.Use(handler.CORS())
			authhttp.RouteHandler(app.Group("/api/v1", handler.CSRFProtection), handler)

			request := func(method, path, origin string, status int, cookies ...*http.Cookie) (*http.Response, []byte) {
				t.Helper()
				req := httptest.NewRequest(method, "/api/v1"+path, nil)
				if origin != "" {
					req.Header.Set("Origin", origin)
				}
				for _, cookie := range cookies {
					req.AddCookie(cookie)
				}
				response, err := app.Test(req)
				if err != nil {
					t.Fatal(err)
				}
				defer response.Body.Close()
				if response.StatusCode != status {
					t.Fatalf("%s %s status = %d, want %d", method, strings.SplitN(path, "?", 2)[0], response.StatusCode, status)
				}
				body, err := io.ReadAll(response.Body)
				if err != nil {
					t.Fatal(err)
				}
				return response, body
			}
			findCookie := func(resp *http.Response, name string) *http.Cookie {
				t.Helper()
				for _, cookie := range resp.Cookies() {
					if cookie.Name == name {
						return cookie
					}
				}
				t.Fatalf("missing %s cookie", name)
				return nil
			}
			checkCookie := func(cookie *http.Cookie, path string, sameSite http.SameSite, clearing bool) {
				t.Helper()
				if cookie.Path != path || !cookie.HttpOnly || cookie.Secure != tt.secure || cookie.SameSite != sameSite || cookie.Domain != "" {
					t.Fatalf("unexpected attributes for %s cookie", cookie.Name)
				}
				if clearing && (cookie.Value != "" || cookie.MaxAge >= 0 || !cookie.Expires.Before(time.Now())) {
					t.Fatalf("%s cookie was not cleared", cookie.Name)
				}
				if !clearing && (cookie.Value == "" || !cookie.Expires.After(time.Now())) {
					t.Fatalf("%s cookie is missing or expired", cookie.Name)
				}
			}
			assertError := func(body []byte, wantCode string) {
				t.Helper()
				var data struct{ Code, Message string }
				if err := json.Unmarshal(body, &data); err != nil || data.Code != wantCode || data.Message == "" {
					t.Fatalf("expected structured error %s", wantCode)
				}
			}
			// A failed callback returns to the frontend with a fixed code only, clears
			// the temporary cookie and never sets credentials.
			assertLoginError := func(response *http.Response, wantCode string) {
				t.Helper()
				if got, want := response.Header.Get("Location"), tt.origin+"?auth_error="+wantCode; got != want {
					t.Fatalf("login error redirect = %q, want %q", got, want)
				}
				if response.Header.Get("Cache-Control") != "no-store" {
					t.Fatal("login error redirect must not be cached")
				}
				checkCookie(findCookie(response, "oauth_session_id"), "/api/v1/auth/google", http.SameSiteLaxMode, true)
				for _, cookie := range response.Cookies() {
					if cookie.Name == "access_token" || cookie.Name == "refresh_token" {
						t.Fatal("failed callback set credentials")
					}
				}
			}
			begin := func() (*http.Cookie, string) {
				t.Helper()
				response, _ := request(http.MethodGet, "/auth/google", "", http.StatusFound)
				cookie := findCookie(response, "oauth_session_id")
				checkCookie(cookie, "/api/v1/auth/google", http.SameSiteLaxMode, false)
				location, err := url.Parse(response.Header.Get("Location"))
				if err != nil || location.Query().Get("state") == "" {
					t.Fatal("login redirect has no state")
				}
				return cookie, location.Query().Get("state")
			}

			oauthCookie, state := begin()
			callbackPath := "/auth/google/callback?code=test-code&state=" + url.QueryEscape(state)
			response, _ := request(http.MethodGet, callbackPath+"&error=access_denied", "", http.StatusFound, oauthCookie)
			assertLoginError(response, "cancelled")
			response, _ = request(http.MethodGet, callbackPath+"&error=%26evil%3Dtext", "", http.StatusFound, oauthCookie)
			assertLoginError(response, "failed")
			response, _ = request(http.MethodGet, "/auth/google/callback?code=test-code&state=wrong", "", http.StatusFound, oauthCookie)
			assertLoginError(response, "failed")
			response, _ = request(http.MethodGet, callbackPath, "", http.StatusFound)
			assertLoginError(response, "failed")
			if provider.exchanges != 0 {
				t.Fatal("provider errors and invalid attempts must prevent token exchange")
			}
			if _, err := users.FindByGoogleSub(context.Background(), identity.GoogleSub); !errors.Is(err, application.ErrUserNotFound) {
				t.Fatal("cancelled login must not create an account")
			}

			// An upstream failure also returns to the frontend without credentials.
			oauthCookie, state = begin()
			provider.err = errors.New("test provider failure")
			callbackPath = "/auth/google/callback?code=test-code&state=" + url.QueryEscape(state)
			response, _ = request(http.MethodGet, callbackPath, "", http.StatusFound, oauthCookie)
			assertLoginError(response, "failed")
			provider.err = nil

			oauthCookie, state = begin()
			callbackPath = "/auth/google/callback?code=test-code&state=" + url.QueryEscape(state)
			response, _ = request(http.MethodGet, callbackPath, "", http.StatusFound, oauthCookie)
			if response.Header.Get("Location") != tt.roadmapURL || response.Header.Get("Cache-Control") != "no-store" {
				t.Fatal("callback must redirect to the configured roadmaps page with no-store")
			}
			access, refresh := findCookie(response, "access_token"), findCookie(response, "refresh_token")
			checkCookie(access, "/", tt.cookieSameSite, false)
			checkCookie(refresh, "/api/v1/auth", tt.cookieSameSite, false)
			checkCookie(findCookie(response, "oauth_session_id"), "/api/v1/auth/google", http.SameSiteLaxMode, true)

			response, body := request(http.MethodGet, "/auth/me", tt.origin, http.StatusOK, access)
			var account map[string]json.RawMessage
			if err := json.Unmarshal(body, &account); err != nil || len(account) != 5 || account["id"] == nil || account["email"] == nil || account["name"] == nil || account["created_at"] == nil || account["updated_at"] == nil {
				t.Fatal("me response does not match the User contract")
			}
			if response.Header.Get("Access-Control-Allow-Origin") != tt.origin || response.Header.Get("Access-Control-Allow-Credentials") != "true" {
				t.Fatal("trusted credentialed CORS must be enabled")
			}
			_, body = request(http.MethodGet, "/auth/me", "", http.StatusUnauthorized)
			assertError(body, "UNAUTHORIZED")

			preflight := httptest.NewRequest(http.MethodOptions, "/api/v1/auth/refresh", nil)
			preflight.Header.Set("Origin", tt.origin)
			preflight.Header.Set("Access-Control-Request-Method", http.MethodPost)
			preflight.Header.Set("Access-Control-Request-Headers", "Content-Type")
			preflightResponse, err := app.Test(preflight)
			if err != nil {
				t.Fatal(err)
			}
			preflightResponse.Body.Close()
			if preflightResponse.StatusCode != http.StatusNoContent || preflightResponse.Header.Get("Access-Control-Allow-Origin") != tt.origin || preflightResponse.Header.Get("Access-Control-Allow-Credentials") != "true" {
				t.Fatal("trusted CORS preflight must permit credentialed API requests")
			}

			_, body = request(http.MethodPost, "/auth/refresh", "", http.StatusForbidden, refresh)
			assertError(body, "CSRF_REJECTED")
			response, body = request(http.MethodPost, "/auth/refresh", "https://attacker.example.test", http.StatusForbidden, refresh)
			assertError(body, "CSRF_REJECTED")
			if response.Header.Get("Access-Control-Allow-Origin") != "" {
				t.Fatal("untrusted origin received CORS access")
			}
			_, body = request(http.MethodPost, "/auth/logout", "https://attacker.example.test", http.StatusForbidden, refresh)
			assertError(body, "CSRF_REJECTED")

			response, body = request(http.MethodPost, "/auth/refresh", tt.origin, http.StatusNoContent, refresh)
			if len(body) != 0 {
				t.Fatal("refresh must have no response body")
			}
			newAccess, newRefresh := findCookie(response, "access_token"), findCookie(response, "refresh_token")
			checkCookie(newAccess, "/", tt.cookieSameSite, false)
			checkCookie(newRefresh, "/api/v1/auth", tt.cookieSameSite, false)
			if newRefresh.Value == refresh.Value {
				t.Fatal("refresh cookie was not rotated")
			}

			// Browsers omit expired access cookies, so logout sends only the refresh cookie.
			response, body = request(http.MethodPost, "/auth/logout", tt.origin, http.StatusNoContent, newRefresh)
			if len(body) != 0 {
				t.Fatal("logout must have no response body")
			}
			checkCookie(findCookie(response, "access_token"), "/", tt.cookieSameSite, true)
			checkCookie(findCookie(response, "refresh_token"), "/api/v1/auth", tt.cookieSameSite, true)
			_, body = request(http.MethodGet, "/auth/me", tt.origin, http.StatusUnauthorized, newAccess)
			assertError(body, "UNAUTHORIZED")
			response, body = request(http.MethodPost, "/auth/refresh", tt.origin, http.StatusUnauthorized, newRefresh)
			assertError(body, "UNAUTHORIZED")
			checkCookie(findCookie(response, "access_token"), "/", tt.cookieSameSite, true)
			checkCookie(findCookie(response, "refresh_token"), "/api/v1/auth", tt.cookieSameSite, true)
		})
	}
}
