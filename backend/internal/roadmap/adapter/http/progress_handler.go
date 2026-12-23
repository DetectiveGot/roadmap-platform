package http

import (
	"encoding/json"
	"mime"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/gofiber/fiber/v3"
)

func (h *TopicHandler) UpdateLearningStatus(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	mediaType, _, err := mime.ParseMediaType(c.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		return invalidRequest(c)
	}
	var fields map[string]*string
	if err := json.Unmarshal(c.Body(), &fields); err != nil || len(fields) != 1 || fields["status"] == nil {
		return invalidRequest(c)
	}
	topic, err := h.topicService.UpdateLearningStatus(c.Context(), userID, topicID, domain.LearningStatus(*fields["status"]))
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toTopicResponse(topic))
}

func (h *TopicHandler) GetTopicProgress(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	topic, err := h.topicService.GetTopic(c.Context(), userID, topicID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toProgressResponse(topic.Progress))
}

func (h *Handler) GetRoadmapProgress(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	roadmap, err := h.RoadmapService.GetRoadmap(c.Context(), roadmapID, userID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toProgressResponse(roadmap.Progress))
}

func (h *TopicHandler) GetTopicAvailability(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	topic, err := h.topicService.GetTopic(c.Context(), userID, topicID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toAvailabilityResponse(topic))
}

func (h *TopicHandler) GetAvailableTopics(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	topics, err := h.topicService.GetAvailableTopics(c.Context(), userID, roadmapID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	response := make([]topicResponse, len(topics))
	for i, topic := range topics {
		response[i] = toTopicResponse(topic)
	}
	return c.Status(fiber.StatusOK).JSON(response)
}
