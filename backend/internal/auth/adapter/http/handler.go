package http

import (
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/httpserver"
	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	googleLogin    *application.GoogleLoginService
	sessionService *application.SessionService
	userService    *application.Service
	config         Config
}

type Config struct {
	RoadmapURL     string
	FrontendOrigin string
	SecureCookies  bool
	CookieSameSite string
}

func NewHandler(googleLogin *application.GoogleLoginService, sessionService *application.SessionService, userService *application.Service, config Config) *Handler {
	return &Handler{
		googleLogin:    googleLogin,
		sessionService: sessionService,
		userService:    userService,
		config:         config,
	}
}

func (h *Handler) GoogleLogin(c fiber.Ctx) error {
	loginData, err := h.googleLogin.Begin(c.Context())
	if err != nil {
		return handleAuthError(c, err)
	}
	c.Cookie(&fiber.Cookie{
		Name:     "oauth_session_id",
		Value:    loginData.SessionID,
		Path:     "/api/v1/auth/google",
		SameSite: "Lax",
		HTTPOnly: true,
		Secure:   h.config.SecureCookies,
		Expires:  loginData.ExpiresAt,
	})
	return c.Redirect().Status(fiber.StatusFound).To(loginData.AuthorizationURL)
}

func (h *Handler) GoogleCallback(c fiber.Ctx) error {
	// Google redirects to this endpoint from a different origin. OAuth state, nonce
	// and PKCE protect the callback independently of the API mutation origin check.
	tempSessionID := c.Cookies("oauth_session_id")
	h.clearOAuthCookie(c)
	if providerError := c.Query("error"); providerError != "" {
		if providerError == "access_denied" {
			return h.redirectLoginError(c, loginCancelled)
		}
		return h.redirectLoginError(c, loginFailed)
	}
	state := c.Query("state")
	code := c.Query("code")
	credentials, err := h.googleLogin.Complete(c.Context(), tempSessionID, state, code)
	if err != nil {
		if !errors.Is(err, application.ErrInvalidOAuthSession) && !errors.Is(err, application.ErrInvalidGoogleIdentity) {
			httpserver.LogUnexpectedError(c, err)
		}
		return h.redirectLoginError(c, loginFailed)
	}
	h.setCredentials(c, credentials)
	return c.Redirect().Status(fiber.StatusFound).To(h.config.RoadmapURL)
}

// Values of the auth_error query parameter read by the frontend.
const (
	loginCancelled = "cancelled"
	loginFailed    = "failed"
)

// The callback is a browser navigation, so a JSON error would leave the user on
// a raw API response. Only fixed codes are sent, never provider or error text.
// The user is not signed in, so they return to the site's start page.
func (h *Handler) redirectLoginError(c fiber.Ctx, code string) error {
	return c.Redirect().Status(fiber.StatusFound).To(h.config.FrontendOrigin + "?auth_error=" + code)
}

func (h *Handler) Logout(c fiber.Ctx) error {
	err := h.sessionService.Logout(c.Context(), c.Cookies("refresh_token"), c.Cookies("access_token"))
	if err != nil {
		if errors.Is(err, application.ErrInvalidAccessToken) || errors.Is(err, application.ErrInvalidRefreshToken) {
			h.clearCredentials(c)
		}
		return handleAuthError(c, err)
	}
	h.clearCredentials(c)
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *Handler) Refresh(c fiber.Ctx) error {
	rawRefreshToken := c.Cookies("refresh_token")
	credentials, err := h.sessionService.Refresh(
		c.Context(),
		rawRefreshToken,
	)
	if err != nil {
		if errors.Is(err, application.ErrInvalidRefreshToken) {
			h.clearCredentials(c)
		}
		return handleAuthError(c, err)
	}
	h.setCredentials(c, credentials)
	return c.SendStatus(fiber.StatusNoContent)
}

type userResponse struct {
	ID        uuid.UUID `json:"id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (h *Handler) Me(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return handleAuthError(c, application.ErrInvalidAccessToken)
	}
	user, err := h.userService.GetUser(c.Context(), userID)
	if err != nil {
		return handleAuthError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(userResponse{
		ID: user.ID, Email: user.Email, Name: user.Name,
		CreatedAt: user.CreatedAt, UpdatedAt: user.UpdatedAt,
	})
}

func (h *Handler) setCredentials(c fiber.Ctx, credentials application.LoginCredentials) {
	c.Cookie(&fiber.Cookie{
		Name:     "access_token",
		Value:    credentials.AccessToken,
		Path:     "/",
		SameSite: h.config.CookieSameSite,
		HTTPOnly: true,
		Secure:   h.config.SecureCookies,
		Expires:  credentials.AccessTokenExpiresAt,
	})
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    credentials.RefreshToken,
		Path:     "/api/v1/auth",
		SameSite: h.config.CookieSameSite,
		HTTPOnly: true,
		Secure:   h.config.SecureCookies,
		Expires:  credentials.RefreshTokenExpiresAt,
	})
}

func (h *Handler) clearCredentials(c fiber.Ctx) {
	h.clearCookie(c, "access_token", "/", h.config.CookieSameSite)
	h.clearCookie(c, "refresh_token", "/api/v1/auth", h.config.CookieSameSite)
}

func (h *Handler) clearOAuthCookie(c fiber.Ctx) {
	h.clearCookie(c, "oauth_session_id", "/api/v1/auth/google", "Lax")
}

func (h *Handler) clearCookie(c fiber.Ctx, name, path, sameSite string) {
	c.Cookie(&fiber.Cookie{
		Name: name, Path: path, SameSite: sameSite,
		HTTPOnly: true, Secure: h.config.SecureCookies,
		MaxAge: -1, Expires: time.Now().Add(-time.Hour),
	})
}

type authErrorResponse struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func authError(c fiber.Ctx, status int, code, message string) error {
	c.Set("Cache-Control", "no-store")
	return c.Status(status).JSON(authErrorResponse{Code: code, Message: message})
}

func handleAuthError(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, application.ErrInvalidOAuthSession), errors.Is(err, application.ErrInvalidGoogleIdentity):
		return authError(c, fiber.StatusBadRequest, "INVALID_REQUEST", "Invalid or expired Google login attempt.")
	case errors.Is(err, application.ErrInvalidAccessToken), errors.Is(err, application.ErrInvalidRefreshToken), errors.Is(err, application.ErrUserNotFound):
		return authError(c, fiber.StatusUnauthorized, "UNAUTHORIZED", "Authentication is required or the credentials are invalid.")
	default:
		httpserver.LogUnexpectedError(c, err)
		return authError(c, fiber.StatusInternalServerError, "INTERNAL_ERROR", "An unexpected error occurred.")
	}
}
