package http

import (
	"errors"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/gofiber/fiber/v3"
)

func (h *Handler) AuthMiddleware(c fiber.Ctx) error {
	rawAccessToken := c.Cookies("access_token")
	session, err := h.sessionService.Authenticate(c.Context(), rawAccessToken)
	if err != nil {
		if errors.Is(err, application.ErrInvalidAccessToken) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized",
			})
		}
		return c.SendStatus(fiber.StatusInternalServerError)
	}
	c.Locals("user_id", session.UserID)
	c.Locals("session_id", session.ID)

	return c.Next()
}
