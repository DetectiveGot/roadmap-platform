package http

import (
	"errors"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	RoadmapService *application.RoadmapService
}

type RoadmapRequest struct {
	Title string `json:"title"`
	Description *string `json:"description"`
}

func NewHandler(
	roadmapService *application.RoadmapService,
) *Handler {
	return &Handler{
		RoadmapService: roadmapService,
	}
}

func handleRoadmapError(c fiber.Ctx, err error) error {
    switch {
    case errors.Is(err, application.ErrInvalidRoadmapTitle):
        return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
            "error": "Invalid roadmap title",
        })

    case errors.Is(err, application.ErrRoadmapNotFound):
        return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
            "error": "Roadmap not found",
        })
	case errors.Is(err, application.ErrInvalidTopicTitle):
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid topic title",
		})

	case errors.Is(err, application.ErrInvalidTopicParent):
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid topic parent",
		})
	case errors.Is(err, application.ErrTopicNotFound):
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Topic not found",
		})

    default:
        return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
            "error": "Internal server error",
        })
    }
}

func (h *Handler) GetRoadmaps(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.SendStatus(fiber.StatusUnauthorized)
	}

	roadmaps, err := h.RoadmapService.GetRoadmaps(c.Context(), userID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": roadmaps,
	})
}

func (h *Handler) GetRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.SendStatus(fiber.StatusBadRequest)
	}
	roadmap, err := h.RoadmapService.GetRoadmap(c.Context(), roadmapUUID, userID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": roadmap,
	})
}

func (h *Handler) CreateRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	var request RoadmapRequest
	if err := c.Bind().Body(&request); err != nil {
		return c.SendStatus(fiber.StatusBadRequest)
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	createdRoadmap, err := h.RoadmapService.CreateRoadmap(c.Context(), userID, request.Title, request.Description)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"data": createdRoadmap,
	})
}

func (h *Handler) UpdateRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	var request RoadmapRequest
	if err := c.Bind().Body(&request); err != nil {
		return c.SendStatus(fiber.StatusBadRequest)
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.SendStatus(fiber.StatusBadRequest)
	}
	updatedRoadmap, err := h.RoadmapService.UpdateRoadmap(c.Context(), userID, roadmapUUID, request.Title, request.Description)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": updatedRoadmap,
	})
}

func (h *Handler) DeleteRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.SendStatus(fiber.StatusUnauthorized)
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.SendStatus(fiber.StatusBadRequest)
	}
	deletedRoadmap, err := h.RoadmapService.DeleteRoadmap(c.Context(), userID, roadmapUUID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": deletedRoadmap,
	})
}