package http

import (
	"errors"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	googleLogin *application.GoogleLoginService
}

func NewHandler(googleLogin *application.GoogleLoginService) *Handler {
	return &Handler{
		googleLogin: googleLogin,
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
		Name: "oauth_session_id",
		Value: loginData.SessionID,
		Path: "/api/v1/auth/google",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires: loginData.ExpiresAt,
	})
	return c.Redirect().Status(fiber.StatusFound).To(loginData.AuthorizationURL)
}

func (h *Handler) GoogleCallback(c fiber.Ctx) error {
	state := c.Query("state")
	code := c.Query("code")
	sessionID := c.Cookies("oauth_session_id")
	user, err := h.googleLogin.Complete(c.Context(), sessionID, state, code)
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
	c.Cookie(&fiber.Cookie{
		Name: "oauth_session_id",
		Value: "",
		Path: "/api/v1/auth/google",
		SameSite: "Lax",
		HTTPOnly: true,
		Expires: time.Now().Add(-time.Hour),
	})
	return c.Status(fiber.StatusOK).JSON(user)
}