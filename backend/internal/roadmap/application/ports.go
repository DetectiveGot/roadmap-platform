package application

import (
	"context"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type RoadmapRepository interface {
	GetRoadmaps(
		ctx context.Context,
		userID uuid.UUID,
	) ([]domain.Roadmap, error)
	GetRoadmap(
		ctx context.Context,
		roadmapID uuid.UUID,
		userID uuid.UUID,
	) (domain.Roadmap, error)
	CreateRoadmap(
		ctx context.Context,
		roadmap domain.Roadmap,
	) (domain.Roadmap, error)
	UpdateRoadmap(
		ctx context.Context,
		userID uuid.UUID,
		roadmap domain.Roadmap,
	) (domain.Roadmap, error)
	DeleteRoadmap(
		ctx context.Context,
		userID uuid.UUID,
		roadmapID uuid.UUID,
	) (domain.Roadmap, error)
}

type TopicRepository interface {
    GetTopics(
        ctx context.Context,
        userID uuid.UUID,
        roadmapID uuid.UUID,
    ) ([]domain.Topic, error)

    GetTopic(
        ctx context.Context,
        userID uuid.UUID,
        topicID uuid.UUID,
    ) (domain.Topic, error)

    CreateTopic(
        ctx context.Context,
        userID uuid.UUID,
        topic domain.Topic,
    ) (domain.Topic, error)

    UpdateTopic(
        ctx context.Context,
        userID uuid.UUID,
        topic domain.Topic,
    ) (domain.Topic, error)

    DeleteTopic(
        ctx context.Context,
        userID uuid.UUID,
        topicID uuid.UUID,
    ) (domain.Topic, error)
}