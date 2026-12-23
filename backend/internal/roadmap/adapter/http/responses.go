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
