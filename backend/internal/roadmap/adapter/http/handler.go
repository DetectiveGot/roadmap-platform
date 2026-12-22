package http

import (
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
	roadmapService application.RoadmapService,
) *Handler {
	return &Handler{
		RoadmapService: &roadmapService,
	}
}

func (h *Handler) GetRoadmaps(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "user_id failed type check",
		});
	}
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}

	roadmaps, err := h.RoadmapService.GetRoadmaps(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err,
		})
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": roadmaps,
	})
}

func (h *Handler) GetRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "user_id failed type check",
		});
	}
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	roadmap, err := h.RoadmapService.GetRoadmap(c.Context(), roadmapUUID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err,
		})
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": roadmap,
	})
}

func (h *Handler) CreateRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "user_id failed type check",
		});
	}
	var request RoadmapRequest
	if err := c.Bind().Body(&request); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	createdRoadmap, err := h.RoadmapService.CreateRoadmap(c.Context(), userID, request.Title, request.Description)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err,
		})
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": createdRoadmap,
	})
}

func (h *Handler) UpdateRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "user_id failed type check",
		});
	}
	var request RoadmapRequest
	if err := c.Bind().Body(&request); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	updatedRoadmap, err := h.RoadmapService.UpdateRoadmap(c.Context(), userID, roadmapUUID, request.Title, request.Description)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err,
		})
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": updatedRoadmap,
	})
}

func (h *Handler) DeleteRoadmap(c fiber.Ctx) error {
	userIDString, ok := c.Locals("user_id").(string)
	if !ok {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "user_id failed type check",
		});
	}
	
	userID, err := uuid.Parse(userIDString)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to parse uuid",
		})
	}
	deletedRoadmap, err := h.RoadmapService.DeleteRoadmap(c.Context(), userID, roadmapUUID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err,
		})
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": deletedRoadmap,
	})
}