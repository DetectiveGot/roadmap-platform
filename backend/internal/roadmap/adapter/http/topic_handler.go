package http

import (
	"encoding/json"
	"mime"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type TopicHandler struct {
	topicService *application.TopicService
}

func NewTopicHandler(
	topicService *application.TopicService,
) *TopicHandler {
	return &TopicHandler{
		topicService: topicService,
	}
}

func (h *TopicHandler) MoveTopic(c fiber.Ctx) error {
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
	if err := json.Unmarshal(c.Body(), &fields); err != nil || len(fields) != 1 {
		return invalidRequest(c)
	}
	parent, exists := fields["parent_id"]
	if !exists {
		return invalidRequest(c)
	}
	var parentID *uuid.UUID
	if parent != nil {
		id, err := uuid.Parse(*parent)
		if err != nil {
			return invalidRequest(c)
		}
		parentID = &id
	}
	topic, err := h.topicService.MoveTopic(c.Context(), userID, topicID, parentID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toTopicResponse(topic))
}

func (h *TopicHandler) CreateTopic(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}

	request, err := readMetadata(c, true)
	if err != nil || request.Title == nil {
		return invalidRequest(c)
	}

	topic, err := h.topicService.CreateTopic(
		c.Context(),
		userID,
		roadmapID,
		*request.Title,
		request.Description,
		request.ParentID,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}

	return c.Status(fiber.StatusCreated).JSON(toTopicResponse(topic))
}

func (h *TopicHandler) GetTopics(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}

	topics, err := h.topicService.GetTopics(
		c.Context(), userID, roadmapID,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}

	response := make([]topicResponse, len(topics))
	for i, topic := range topics {
		response[i] = toTopicResponse(topic)
	}
	return c.Status(fiber.StatusOK).JSON(response)
}

func (h *TopicHandler) GetTopic(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}

	topic, err := h.topicService.GetTopic(
		c.Context(), userID, topicID,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}

	return c.Status(fiber.StatusOK).JSON(toTopicResponse(topic))
}

func (h *TopicHandler) UpdateTopic(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}

	request, err := readMetadata(c, false)
	if err != nil {
		return invalidRequest(c)
	}

	topic, err := h.topicService.UpdateTopic(
		c.Context(),
		userID,
		topicID,
		request.MetadataPatch,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}

	return c.Status(fiber.StatusOK).JSON(toTopicResponse(topic))
}

func (h *TopicHandler) DeleteTopic(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}

	_, err = h.topicService.DeleteTopic(
		c.Context(), userID, topicID,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}

	return c.SendStatus(fiber.StatusNoContent)
}
