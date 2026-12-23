package http

import (
	"encoding/json"
	"mime"
	"slices"
	"unicode/utf8"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type WorkspaceHandler struct {
	service *application.WorkspaceService
}

func NewWorkspaceHandler(service *application.WorkspaceService) *WorkspaceHandler {
	return &WorkspaceHandler{service: service}
}

// The note and resource schemas allow only non-null strings with exact field
// names. A missing field is preserved as nil for a partial resource update.
func readWorkspaceFields(c fiber.Ctx, allowed ...string) (map[string]*string, bool) {
	mediaType, _, err := mime.ParseMediaType(c.Get("Content-Type"))
	if err != nil || mediaType != "application/json" || !utf8.Valid(c.Body()) {
		return nil, false
	}
	var fields map[string]*string
	if err := json.Unmarshal(c.Body(), &fields); err != nil || len(fields) == 0 {
		return nil, false
	}
	for name, value := range fields {
		if value == nil || !slices.Contains(allowed, name) {
			return nil, false
		}
	}
	return fields, true
}

func (h *WorkspaceHandler) GetNote(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	note, err := h.service.GetNote(c.Context(), userID, topicID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toNoteResponse(note))
}

func (h *WorkspaceHandler) PutNote(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	fields, ok := readWorkspaceFields(c, "content")
	if !ok || fields["content"] == nil {
		return invalidRequest(c)
	}
	note, created, err := h.service.PutNote(c.Context(), userID, topicID, *fields["content"])
	if err != nil {
		return handleRoadmapError(c, err)
	}
	status := fiber.StatusOK
	if created {
		status = fiber.StatusCreated
	}
	return c.Status(status).JSON(toNoteResponse(note))
}

func (h *WorkspaceHandler) DeleteNote(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	if err := h.service.DeleteNote(c.Context(), userID, topicID); err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusNoContent).Send(nil)
}

func (h *WorkspaceHandler) ListResources(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	resources, err := h.service.ListResources(c.Context(), userID, topicID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	response := make([]resourceResponse, len(resources))
	for i, resource := range resources {
		response[i] = toResourceResponse(resource)
	}
	return c.Status(fiber.StatusOK).JSON(response)
}

func (h *WorkspaceHandler) CreateResource(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	topicID, err := uuid.Parse(c.Params("topic_id"))
	if err != nil {
		return invalidRequest(c)
	}
	fields, ok := readWorkspaceFields(c, "title", "url")
	if !ok || fields["title"] == nil || fields["url"] == nil {
		return invalidRequest(c)
	}
	resource, err := h.service.CreateResource(c.Context(), userID, topicID, *fields["title"], *fields["url"])
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(toResourceResponse(resource))
}

func (h *WorkspaceHandler) GetResource(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	resourceID, err := uuid.Parse(c.Params("resource_id"))
	if err != nil {
		return invalidRequest(c)
	}
	resource, err := h.service.GetResource(c.Context(), userID, resourceID)
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toResourceResponse(resource))
}

func (h *WorkspaceHandler) UpdateResource(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	resourceID, err := uuid.Parse(c.Params("resource_id"))
	if err != nil {
		return invalidRequest(c)
	}
	fields, ok := readWorkspaceFields(c, "title", "url")
	if !ok {
		return invalidRequest(c)
	}
	resource, err := h.service.UpdateResource(c.Context(), userID, resourceID, application.ResourcePatch{Title: fields["title"], URL: fields["url"]})
	if err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(toResourceResponse(resource))
}

func (h *WorkspaceHandler) DeleteResource(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok {
		return unauthorized(c)
	}
	resourceID, err := uuid.Parse(c.Params("resource_id"))
	if err != nil {
		return invalidRequest(c)
	}
	if err := h.service.DeleteResource(c.Context(), userID, resourceID); err != nil {
		return handleRoadmapError(c, err)
	}
	return c.Status(fiber.StatusNoContent).Send(nil)
}
