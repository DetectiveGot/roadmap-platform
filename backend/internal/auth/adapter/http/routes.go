package http

import "github.com/gofiber/fiber/v3"

func RouteHandler(router fiber.Router, handler *Handler) {
	auth := router.Group("/auth")
	auth.Get("/google", handler.GoogleLogin)
	auth.Get("/google/callback", handler.GoogleCallback)
	auth.Post("/google/logout", handler.GoogleLogout)
	auth.Post("/refresh", handler.Refresh)
}