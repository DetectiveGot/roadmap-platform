package http

import (
	"errors"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	googleLogin    *application.GoogleLoginService
	sessionService *application.SessionService
}

func NewHandler(googleLogin *application.GoogleLoginService, sessionService *application.SessionService) *Handler {
	return &Handler{
		googleLogin:    googleLogin,
		sessionService: sessionService,
	}
}

func (h *Handler) GoogleLogin(c fiber.Ctx) error {
	loginData, err := h.googleLogin.Begin(c.Context())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to initiate Google login",
		})
	}
	c.Cookie(&fiber.Cookie{
		Name:     "oauth_session_id",
		Value:    loginData.SessionID,
		Path:     "/api/v1/auth/google",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  loginData.ExpiresAt,
	})
	return c.Redirect().Status(fiber.StatusFound).To(loginData.AuthorizationURL)
}

func (h *Handler) GoogleCallback(c fiber.Ctx) error {
	state := c.Query("state")
	code := c.Query("code")
	tempSessionID := c.Cookies("oauth_session_id")
	user, err := h.googleLogin.Complete(c.Context(), tempSessionID, state, code)
	if err != nil {
		if errors.Is(err, application.ErrInvalidOAuthSession) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "Invalid or expired login attempt",
			})
		}
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Failed to complete Google login",
		})
	}
	credientials, err := h.sessionService.Create(c.Context(), user.ID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Error creating access token",
		})
	}
	c.Cookie(&fiber.Cookie{
		Name:     "access_token",
		Value:    credientials.AccessToken,
		Path:     "/",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  credientials.AccessTokenExpiresAt,
	})
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    credientials.RefreshToken,
		Path:     "/api/v1/auth",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  credientials.RefreshTokenExpiresAt,
	})
	c.Cookie(&fiber.Cookie{
		Name:     "oauth_session_id",
		Value:    "",
		Path:     "/api/v1/auth/google",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  time.Now().Add(-time.Hour),
	})
	return c.Status(fiber.StatusOK).JSON(user)
}

func (h *Handler) GoogleLogout(c fiber.Ctx) error {
	rawAccessToken := c.Cookies("access_token")
	err := h.sessionService.RevokeSession(c.Context(), rawAccessToken)
	if err != nil {
		if errors.Is(err, application.ErrInvalidAccessToken) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to revoke session",
		})
	}
	c.Cookie(&fiber.Cookie{
		Name:     "access_token",
		Value:    "",
		Path:     "/",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  time.Now().Add(-time.Hour),
	})
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/api/v1/auth",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  time.Now().Add(-time.Hour),
	})
	return c.Status(fiber.StatusOK).SendString("Logout success")
}

func (h *Handler) Refresh(c fiber.Ctx) error {
	rawRefreshToken := c.Cookies("refresh_token")
	credentials, err := h.sessionService.Refresh(
		c.Context(),
		rawRefreshToken,
	)
	if err != nil {
		if errors.Is(err, application.ErrInvalidRefreshToken) {
			return c.SendStatus(fiber.StatusUnauthorized)
		}
		return c.SendStatus(fiber.StatusInternalServerError)
	}
	c.Cookie(&fiber.Cookie{
		Name:     "access_token",
		Value:    credentials.AccessToken,
		Path:     "/",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  credentials.AccessTokenExpiresAt,
	})
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    credentials.RefreshToken,
		Path:     "/api/v1/auth",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires:  credentials.RefreshTokenExpiresAt,
	})
	return c.SendStatus(fiber.StatusNoContent)
}
