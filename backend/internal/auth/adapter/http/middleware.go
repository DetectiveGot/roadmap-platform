package http

import (
	"errors"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/gofiber/fiber/v3"
)

func (h *Handler) AuthMiddleware(c fiber.Ctx) error {
	rawAccessToken := c.Cookies("access_token")
	identity, err := h.sessionService.GetAuthSession(c.Context(), rawAccessToken)
	if err != nil {
		if errors.Is(err, application.ErrInvalidAccessToken) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
                "error": "Unauthorized",
            })
		}
		return c.SendStatus(fiber.StatusInternalServerError)
	}
	c.Locals("user_id", identity.UserID)
	c.Locals("session_id", identity.ID)
	
	return c.Next()
}