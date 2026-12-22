package http

import "github.com/gofiber/fiber/v3"

func RouteHandler(
	router fiber.Router, 
	handler *Handler, 
	authMiddleware fiber.Handler,
) {
	roadmaps := router.Group("/roadmaps", authMiddleware)
	roadmaps.Get("/", handler.GetRoadmaps)
    roadmaps.Post("/", handler.CreateRoadmap)
    roadmaps.Get("/:roadmap_id", handler.GetRoadmap)
    roadmaps.Patch("/:roadmap_id", handler.UpdateRoadmap)
    roadmaps.Delete("/:roadmap_id", handler.DeleteRoadmap)
}