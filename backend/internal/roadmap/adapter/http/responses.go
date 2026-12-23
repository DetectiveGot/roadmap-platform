package http

import (
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type roadmapResponse struct {
	ID          uuid.UUID `json:"id"`
	Title       string    `json:"title"`
	Description *string   `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func toRoadmapResponse(roadmap domain.Roadmap) roadmapResponse {
	return roadmapResponse{
		ID: roadmap.ID, Title: roadmap.Title, Description: roadmap.Description,
		CreatedAt: roadmap.CreatedAt, UpdatedAt: roadmap.UpdatedAt,
	}
}

type topicResponse struct {
	ID          uuid.UUID              `json:"id"`
	RoadmapID   uuid.UUID              `json:"roadmap_id"`
	ParentID    *uuid.UUID             `json:"parent_id"`
	Title       string                 `json:"title"`
	Description *string                `json:"description"`
	Status      *domain.LearningStatus `json:"status"`
	CreatedAt   time.Time              `json:"created_at"`
	UpdatedAt   time.Time              `json:"updated_at"`
}

func toTopicResponse(topic domain.Topic) topicResponse {
	return topicResponse{
		ID: topic.ID, RoadmapID: topic.RoadmapID, ParentID: topic.ParentID,
		Title: topic.Title, Description: topic.Description, Status: topic.Status,
		CreatedAt: topic.CreatedAt, UpdatedAt: topic.UpdatedAt,
	}
}

type dependencyResponse struct {
	PrerequisiteID uuid.UUID `json:"prerequisite_id"`
	DependentID    uuid.UUID `json:"dependent_id"`
	CreatedAt      time.Time `json:"created_at"`
}

func toDependencyResponse(dependency domain.Dependency) dependencyResponse {
	return dependencyResponse{
		PrerequisiteID: dependency.PrerequisiteID,
		DependentID:    dependency.DependentID,
		CreatedAt:      dependency.CreatedAt,
	}
}
