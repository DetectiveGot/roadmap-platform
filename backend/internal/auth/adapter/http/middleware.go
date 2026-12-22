package http

import (
	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
)

func (h *Handler) AuthMiddleware(c fiber.Ctx) error {
	rawAccessToken := c.Cookies("access_token")
	session, err := h.sessionService.Authenticate(c.Context(), rawAccessToken)
	if err != nil {
		return handleAuthError(c, err)
	}
	c.Locals("user_id", session.UserID)
	c.Locals("session_id", session.ID)

	return c.Next()
}

func (h *Handler) CORS() fiber.Handler {
	return cors.New(cors.Config{
		AllowOrigins:     []string{h.config.FrontendOrigin},
		AllowCredentials: true,
		AllowMethods:     []string{"GET", "HEAD", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Content-Type"},
	})
}

// Require a trusted browser origin on every state-changing API request.
func (h *Handler) CSRFProtection(c fiber.Ctx) error {
	switch c.Method() {
	case fiber.MethodGet, fiber.MethodHead, fiber.MethodOptions:
		return c.Next()
	}
	if c.Get("Origin") == "" || c.Get("Origin") != h.config.FrontendOrigin {
		return authError(c, fiber.StatusForbidden, "CSRF_REJECTED", "The request origin is not allowed.")
	}
	return c.Next()
}
