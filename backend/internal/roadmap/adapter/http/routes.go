package http

import "github.com/gofiber/fiber/v3"

func RouteHandler(
    router fiber.Router,
    handler *Handler,
    topicHandler *TopicHandler,
    authMiddleware fiber.Handler,
) {
    roadmaps := router.Group("/roadmaps", authMiddleware)

    roadmaps.Get("/", handler.GetRoadmaps)
    roadmaps.Post("/", handler.CreateRoadmap)
    roadmaps.Get("/:roadmap_id", handler.GetRoadmap)
    roadmaps.Patch("/:roadmap_id", handler.UpdateRoadmap)
    roadmaps.Delete("/:roadmap_id", handler.DeleteRoadmap)

    roadmaps.Get("/:roadmap_id/topics", topicHandler.GetTopics)
    roadmaps.Post("/:roadmap_id/topics", topicHandler.CreateTopic)

    topics := router.Group("/topics", authMiddleware)

    topics.Get("/:topic_id", topicHandler.GetTopic)
    topics.Patch("/:topic_id", topicHandler.UpdateTopic)
    topics.Delete("/:topic_id", topicHandler.DeleteTopic)
}