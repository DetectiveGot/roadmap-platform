package http

import (
	"encoding/json"
	"mime"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type DependencyHandler struct {
	service *application.DependencyService
}

func NewDependencyHandler(service *application.DependencyService) *DependencyHandler {
	return &DependencyHandler{service: service}
}

func (h *DependencyHandler) GetDependencies(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	dependencies, err := h.service.GetDependencies(c.Context(), userID, roadmapID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	response := make([]dependencyResponse, len(dependencies))
	for i, dependency := range dependencies {
		response[i] = toDependencyResponse(dependency)
	}
	return c.Status(fiber.StatusOK).JSON(response)
}

func (h *DependencyHandler) CreateDependency(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	mediaType, _, err := mime.ParseMediaType(c.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		return invalidRequest(c)
	}
	var fields map[string]*string
	if err := json.Unmarshal(c.Body(), &fields); err != nil || len(fields) != 2 || fields["prerequisite_id"] == nil || fields["dependent_id"] == nil {
		return invalidRequest(c)
	}
	prerequisiteID, err := uuid.Parse(*fields["prerequisite_id"])
	if err != nil {
		return invalidRequest(c)
	}
	dependentID, err := uuid.Parse(*fields["dependent_id"])
	if err != nil {
		return invalidRequest(c)
	}
	dependency, err := h.service.CreateDependency(c.Context(), userID, roadmapID, prerequisiteID, dependentID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(toDependencyResponse(dependency))
}

func (h *DependencyHandler) DeleteDependency(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	prerequisiteID, err := uuid.Parse(c.Params("prerequisite_id"))
	if err != nil {
		return invalidRequest(c)
	}
	dependentID, err := uuid.Parse(c.Params("dependent_id"))
	if err != nil {
		return invalidRequest(c)
	}
	if err := h.service.DeleteDependency(c.Context(), userID, roadmapID, prerequisiteID, dependentID); err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusNoContent).Send(nil)
}
