package http

import "github.com/gofiber/fiber/v3"

func RouteHandler(
	router fiber.Router,
	handler *Handler,
	topicHandler *TopicHandler,
	dependencyHandler *DependencyHandler,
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

	roadmaps.Get("/:roadmap_id/dependencies", dependencyHandler.GetDependencies)
	roadmaps.Post("/:roadmap_id/dependencies", dependencyHandler.CreateDependency)
	roadmaps.Delete("/:roadmap_id/dependencies/:prerequisite_id/:dependent_id", dependencyHandler.DeleteDependency)
	roadmaps.Get("/:roadmap_id/progress", handler.GetRoadmapProgress)
	roadmaps.Get("/:roadmap_id/available-topics", topicHandler.GetAvailableTopics)

	topics := router.Group("/topics", authMiddleware)

	topics.Get("/:topic_id", topicHandler.GetTopic)
	topics.Patch("/:topic_id", topicHandler.UpdateTopic)
	topics.Delete("/:topic_id", topicHandler.DeleteTopic)
	topics.Post("/:topic_id/move", topicHandler.MoveTopic)
	topics.Patch("/:topic_id/status", topicHandler.UpdateLearningStatus)
	topics.Get("/:topic_id/progress", topicHandler.GetTopicProgress)
	topics.Get("/:topic_id/availability", topicHandler.GetTopicAvailability)
}
