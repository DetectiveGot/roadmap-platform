package http

import (
	"encoding/json"
	"mime"
	"unicode/utf8"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
)

type metadataRequest struct {
	application.MetadataPatch
	ParentID *uuid.UUID
}

// Decode only the exact properties allowed by the request schema. Raw JSON
// preserves the difference between an omitted description and an explicit null.
func readMetadata(c fiber.Ctx, allowParent bool) (metadataRequest, error) {
	mediaType, _, err := mime.ParseMediaType(c.Get("Content-Type"))
	if err != nil || mediaType != "application/json" || !utf8.Valid(c.Body()) {
		return metadataRequest{}, application.ErrInvalidMetadata
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(c.Body(), &fields); err != nil || fields == nil {
		return metadataRequest{}, application.ErrInvalidMetadata
	}
	var request metadataRequest
	for name, value := range fields {
		switch name {
		case "title":
			if err := json.Unmarshal(value, &request.Title); err != nil || request.Title == nil {
				return metadataRequest{}, application.ErrInvalidMetadata
			}
		case "description":
			if err := json.Unmarshal(value, &request.Description); err != nil {
				return metadataRequest{}, application.ErrInvalidMetadata
			}
			request.DescriptionSet = true
		case "parent_id":
			if !allowParent {
				return metadataRequest{}, application.ErrInvalidMetadata
			}
			var parent *string
			if err := json.Unmarshal(value, &parent); err != nil {
				return metadataRequest{}, application.ErrInvalidMetadata
			}
			if parent != nil {
				id, err := uuid.Parse(*parent)
				if err != nil {
					return metadataRequest{}, application.ErrInvalidMetadata
				}
				request.ParentID = &id
			}
		default:
			return metadataRequest{}, application.ErrInvalidMetadata
		}
	}
	return request, nil
}
