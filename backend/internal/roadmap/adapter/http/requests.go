package http

import (
	"bytes"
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

type importRequest struct {
	Roadmap      importRoadmap      `json:"roadmap"`
	Topics       []importTopic      `json:"topics"`
	Dependencies []importDependency `json:"dependencies"`
}

type importRoadmap struct {
	Title       string  `json:"title"`
	Description *string `json:"description"`
}

type importTopic struct {
	Ref         int     `json:"ref"`
	ParentRef   *int    `json:"parent_ref"` // nil = top level
	Title       string  `json:"title"`
	Description *string `json:"description"`
}

type importDependency struct {
	PrerequisiteRef int `json:"prerequisite_ref"`
	DependentRef    int `json:"dependent_ref"`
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

func readFromListRoadmap(c fiber.Ctx) (importRequest, error) {
	mediaType, _, err := mime.ParseMediaType(c.Get("Content-Type"))
	if err != nil || mediaType != "application/json" || !utf8.Valid(c.Body()) {
		return importRequest{}, application.ErrInvalidMetadata
	}
	var request importRequest
	decoder := json.NewDecoder(bytes.NewReader(c.Body()))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		return importRequest{}, application.ErrInvalidMetadata
	}
	
	return request, nil
}
