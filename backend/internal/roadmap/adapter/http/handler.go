package http

import (
	"errors"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/httpserver"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	RoadmapService *application.RoadmapService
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
	case errors.Is(err, application.ErrInvalidRoadmapTitle), errors.Is(err, application.ErrInvalidTopicTitle), errors.Is(err, application.ErrInvalidMetadata), errors.Is(err, application.ErrInvalidLearningStatus), errors.Is(err, application.ErrInvalidNote), errors.Is(err, application.ErrInvalidResource):
		return invalidRequest(c)
	case errors.Is(err, application.ErrRoadmapMismatch):
		return writeError(c, fiber.StatusConflict, "ROADMAP_MISMATCH", "The topics must belong to the requested roadmap.")
	case errors.Is(err, application.ErrHierarchyDepthExceeded):
		return writeError(c, fiber.StatusConflict, "HIERARCHY_DEPTH_EXCEEDED", "Topics may be nested up to three levels.")
	case errors.Is(err, application.ErrHierarchyCycle):
		return writeError(c, fiber.StatusConflict, "HIERARCHY_CYCLE", "Circular topic hierarchy relationships are prohibited.")
	case errors.Is(err, application.ErrSelfDependency):
		return writeError(c, fiber.StatusConflict, "SELF_DEPENDENCY", "A topic cannot be its own prerequisite.")
	case errors.Is(err, application.ErrDependencyNotSiblings):
		return writeError(c, fiber.StatusConflict, "DEPENDENCY_NOT_SIBLINGS", "Dependency topics must be siblings.")
	case errors.Is(err, application.ErrDependencyAlreadyExists):
		return writeError(c, fiber.StatusConflict, "DEPENDENCY_ALREADY_EXISTS", "The dependency already exists.")
	case errors.Is(err, application.ErrDependencyCycle):
		return writeError(c, fiber.StatusConflict, "DEPENDENCY_CYCLE", "The dependency would introduce a directed cycle.")
	case errors.Is(err, application.ErrTopicNotLeaf):
		return writeError(c, fiber.StatusConflict, "TOPIC_NOT_LEAF", "Only leaf topics have editable learning statuses.")
	case errors.Is(err, application.ErrTopicHasDependencies):
		return writeError(c, fiber.StatusConflict, "TOPIC_HAS_DEPENDENCIES", "Remove the topic's prerequisite and dependent relationships before moving it.")
	case errors.Is(err, application.ErrTopicNotFound), errors.Is(err, application.ErrRoadmapNotFound), errors.Is(err, application.ErrDependencyNotFound), errors.Is(err, application.ErrNoteNotFound), errors.Is(err, application.ErrResourceNotFound):
		return writeError(c, fiber.StatusNotFound, "NOT_FOUND", "The requested resource was not found.")
	default:
		httpserver.LogUnexpectedError(c, err)
		return writeError(c, fiber.StatusInternalServerError, "INTERNAL_ERROR", "An unexpected error occurred.")
	}
}

func writeError(c fiber.Ctx, status int, code, message string) error {
	return c.Status(status).JSON(fiber.Map{"code": code, "message": message})
}

func invalidRequest(c fiber.Ctx) error {
	return writeError(c, fiber.StatusBadRequest, "INVALID_REQUEST", "The request contains invalid fields.")
}

func unauthorized(c fiber.Ctx) error {
	return writeError(c, fiber.StatusUnauthorized, "UNAUTHORIZED", "Authentication is required or the credentials are invalid.")
}

func (h *Handler) GetRoadmaps(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	roadmaps, err := h.RoadmapService.GetRoadmaps(c.Context(), userID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	response := make([]roadmapResponse, len(roadmaps))
	for i, roadmap := range roadmaps {
		response[i] = toRoadmapResponse(roadmap)
	}
	return c.Status(fiber.StatusOK).JSON(response)
}

func (h *Handler) GetRoadmap(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	roadmap, err := h.RoadmapService.GetRoadmap(c.Context(), roadmapUUID, userID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toRoadmapResponse(roadmap))
}

func (h *Handler) CreateRoadmap(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	request, err := readMetadata(c, false)
	if err != nil || request.Title == nil {
		return invalidRequest(c)
	}

	createdRoadmap, err := h.RoadmapService.CreateRoadmap(c.Context(), userID, *request.Title, request.Description)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(toRoadmapResponse(createdRoadmap))
}

func (h *Handler) UpdateRoadmap(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	request, err := readMetadata(c, false)
	if err != nil {
		return invalidRequest(c)
	}

	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	updatedRoadmap, err := h.RoadmapService.UpdateRoadmap(c.Context(), userID, roadmapUUID, request.MetadataPatch)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toRoadmapResponse(updatedRoadmap))
}

func (h *Handler) DeleteRoadmap(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}

	roadmapUUID, err := uuid.Parse(c.Params("roadmap_id"))
	if err != nil {
		return invalidRequest(c)
	}
	_, err = h.RoadmapService.DeleteRoadmap(c.Context(), userID, roadmapUUID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *Handler) CreateFromList(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}	
	request, err := readFromListRoadmap(c)
	if err != nil {
		return invalidRequest(c)
	}
	roadmap := application.ImportRoadmap{
		Title: request.Roadmap.Title,
		Description: request.Roadmap.Description,
	}
	topics := make([]application.ImportTopic, len(request.Topics))
	depencendies := make([]application.ImportDependency, len(request.Dependencies))
	for i, topic := range request.Topics {
		topics[i] = application.ImportTopic{
			Ref: topic.Ref,
			ParentRef: topic.ParentRef,
			Title: topic.Title,
			Description: topic.Description,
		}
	}
	for i, dependency := range request.Dependencies {
		depencendies[i] = application.ImportDependency{
			PrerequisiteRef: dependency.PrerequisiteRef,
			DependentRef: dependency.DependentRef,
		}
	}
	createdRoadmap, err := h.RoadmapService.CreateFromList(
		c.Context(),
		userID,
		roadmap,
		topics,
		depencendies,
	)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(toRoadmapResponse(createdRoadmap))
}