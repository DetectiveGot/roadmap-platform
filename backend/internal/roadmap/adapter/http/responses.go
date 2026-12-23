package http

import (
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type noteResponse struct {
	TopicID   uuid.UUID `json:"topic_id"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func toNoteResponse(note domain.Note) noteResponse {
	return noteResponse{TopicID: note.TopicID, Content: note.Content, CreatedAt: note.CreatedAt, UpdatedAt: note.UpdatedAt}
}

type resourceResponse struct {
	ID        uuid.UUID `json:"id"`
	TopicID   uuid.UUID `json:"topic_id"`
	Title     string    `json:"title"`
	URL       string    `json:"url"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func toResourceResponse(resource domain.LearningResource) resourceResponse {
	return resourceResponse{ID: resource.ID, TopicID: resource.TopicID, Title: resource.Title, URL: resource.URL, CreatedAt: resource.CreatedAt, UpdatedAt: resource.UpdatedAt}
}

type roadmapResponse struct {
	ID          uuid.UUID `json:"id"`
	Title       string    `json:"title"`
	Description *string   `json:"description"`
	Progress    float64   `json:"progress"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func toRoadmapResponse(roadmap domain.Roadmap) roadmapResponse {
	return roadmapResponse{
		ID: roadmap.ID, Title: roadmap.Title, Description: roadmap.Description,
		Progress:  roadmap.Progress.Percentage(),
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
	Progress    float64                `json:"progress"`
	Available   bool                   `json:"available"`
	CreatedAt   time.Time              `json:"created_at"`
	UpdatedAt   time.Time              `json:"updated_at"`
}

func toTopicResponse(topic domain.Topic) topicResponse {
	return topicResponse{
		ID: topic.ID, RoadmapID: topic.RoadmapID, ParentID: topic.ParentID,
		Title: topic.Title, Description: topic.Description, Status: topic.Status,
		Progress: topic.Progress.Percentage(), Available: topic.Available,
		CreatedAt: topic.CreatedAt, UpdatedAt: topic.UpdatedAt,
	}
}

type progressResponse struct {
	TotalLeafTopics     int     `json:"total_leaf_topics"`
	CompletedLeafTopics int     `json:"completed_leaf_topics"`
	Progress            float64 `json:"progress"`
}

func toProgressResponse(progress domain.Progress) progressResponse {
	return progressResponse{
		TotalLeafTopics:     progress.TotalLeafTopics,
		CompletedLeafTopics: progress.CompletedLeafTopics,
		Progress:            progress.Percentage(),
	}
}

type unmetPrerequisiteResponse struct {
	ID     uuid.UUID              `json:"id"`
	Title  string                 `json:"title"`
	Status *domain.LearningStatus `json:"status"`
}

type availabilityResponse struct {
	Available          bool                        `json:"available"`
	UnmetPrerequisites []unmetPrerequisiteResponse `json:"unmet_prerequisites"`
}

func toAvailabilityResponse(topic domain.Topic) availabilityResponse {
	unmet := make([]unmetPrerequisiteResponse, 0, len(topic.UnmetPrerequisites))
	for _, prerequisite := range topic.UnmetPrerequisites {
		unmet = append(unmet, unmetPrerequisiteResponse{ID: prerequisite.ID, Title: prerequisite.Title, Status: prerequisite.Status})
	}
	return availabilityResponse{Available: topic.Available, UnmetPrerequisites: unmet}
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
