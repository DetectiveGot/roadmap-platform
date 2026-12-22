package http

import (
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type TopicHandler struct {
    topicService *application.TopicService
}

type TopicRequest struct {
    Title       string  `json:"title"`
    Description *string `json:"description"`
    ParentID    *string `json:"parent_id"`
}

func NewTopicHandler(
    topicService *application.TopicService,
) *TopicHandler {
    return &TopicHandler{
        topicService: topicService,
    }
}

func (h *TopicHandler) CreateTopic(c fiber.Ctx) error {
    userIDString, ok := c.Locals("user_id").(string)
    if !ok {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    userID, err := uuid.Parse(userIDString)
    if err != nil {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
    if err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    var request TopicRequest
    if err := c.Bind().Body(&request); err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    var parentID *uuid.UUID

    if request.ParentID != nil {
        id, err := uuid.Parse(*request.ParentID)
        if err != nil {
            return c.SendStatus(fiber.StatusBadRequest)
        }
        parentID = &id
    }

    topic, err := h.topicService.CreateTopic(
        c.Context(),
        userID,
        roadmapID,
        request.Title,
        request.Description,
        parentID,
    )
    if err != nil {
        return handleRoadmapError(c, err)
    }

    return c.Status(fiber.StatusCreated).JSON(fiber.Map{
        "data": topic,
    })
}

func topicUserID(c fiber.Ctx) (uuid.UUID, error) {
    rawID, ok := c.Locals("user_id").(string)
    if !ok {
        return uuid.UUID{}, fiber.ErrUnauthorized
    }

    return uuid.Parse(rawID)
}

func (h *TopicHandler) GetTopics(c fiber.Ctx) error {
    userID, err := topicUserID(c)
    if err != nil {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
    if err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    topics, err := h.topicService.GetTopics(
        c.Context(), userID, roadmapID,
    )
    if err != nil {
        return handleRoadmapError(c, err)
    }

    return c.Status(fiber.StatusOK).JSON(fiber.Map{
        "data": topics,
    })
}

func (h *TopicHandler) GetTopic(c fiber.Ctx) error {
    userID, err := topicUserID(c)
    if err != nil {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    topicID, err := uuid.Parse(c.Params("topic_id"))
    if err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    topic, err := h.topicService.GetTopic(
        c.Context(), userID, topicID,
    )
    if err != nil {
        return handleRoadmapError(c, err)
    }

    return c.Status(fiber.StatusOK).JSON(fiber.Map{
        "data": topic,
    })
}

func (h *TopicHandler) UpdateTopic(c fiber.Ctx) error {
    userID, err := topicUserID(c)
    if err != nil {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    topicID, err := uuid.Parse(c.Params("topic_id"))
    if err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    var request struct {
        Title       string  `json:"title"`
        Description *string `json:"description"`
    }

    if err := c.Bind().Body(&request); err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    topic, err := h.topicService.UpdateTopic(
        c.Context(),
        userID,
        topicID,
        request.Title,
        request.Description,
    )
    if err != nil {
        return handleRoadmapError(c, err)
    }

    return c.Status(fiber.StatusOK).JSON(fiber.Map{
        "data": topic,
    })
}

func (h *TopicHandler) DeleteTopic(c fiber.Ctx) error {
    userID, err := topicUserID(c)
    if err != nil {
        return c.SendStatus(fiber.StatusUnauthorized)
    }

    topicID, err := uuid.Parse(c.Params("topic_id"))
    if err != nil {
        return c.SendStatus(fiber.StatusBadRequest)
    }

    topic, err := h.topicService.DeleteTopic(
        c.Context(), userID, topicID,
    )
    if err != nil {
        return handleRoadmapError(c, err)
    }

    return c.Status(fiber.StatusOK).JSON(fiber.Map{
        "data": topic,
    })
}