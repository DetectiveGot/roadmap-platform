package http

import "github.com/gofiber/fiber/v3"

func RouteHandler(router fiber.Router, handler *Handler) {
	auth := router.Group("/auth", func(c fiber.Ctx) error {
		c.Set("Cache-Control", "no-store")
		return c.Next()
	})
	auth.Get("/google", handler.GoogleLogin)
	auth.Get("/google/callback", handler.GoogleCallback)
	auth.Post("/logout", handler.Logout)
	auth.Post("/refresh", handler.Refresh)
	auth.Get("/me", handler.AuthMiddleware, handler.Me)
}
