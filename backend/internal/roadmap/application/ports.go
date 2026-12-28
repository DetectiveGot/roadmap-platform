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
		roadmapID uuid.UUID,
		patch MetadataPatch,
	) (domain.Roadmap, error)
	DeleteRoadmap(
		ctx context.Context,
		userID uuid.UUID,
		roadmapID uuid.UUID,
	) (domain.Roadmap, error)
	CreateFromList(
		ctx context.Context,
		userID uuid.UUID,
		roadmap domain.Roadmap,
		topics []domain.Topic,
		dependencies []domain.Dependency,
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
		topicID uuid.UUID,
		patch MetadataPatch,
	) (domain.Topic, error)
	UpdateLearningStatus(ctx context.Context, userID, topicID uuid.UUID, status domain.LearningStatus) (domain.Topic, error)
	MoveTopic(ctx context.Context, userID, topicID uuid.UUID, parentID *uuid.UUID) (domain.Topic, error)

	DeleteTopic(
		ctx context.Context,
		userID uuid.UUID,
		topicID uuid.UUID,
	) (domain.Topic, error)
}

type DependencyRepository interface {
	GetDependencies(ctx context.Context, userID, roadmapID uuid.UUID) ([]domain.Dependency, error)
	CreateDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) (domain.Dependency, error)
	DeleteDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) error
}

type WorkspaceRepository interface {
	GetNote(ctx context.Context, userID, topicID uuid.UUID) (domain.Note, error)
	PutNote(ctx context.Context, userID, topicID uuid.UUID, content string) (domain.Note, bool, error)
	DeleteNote(ctx context.Context, userID, topicID uuid.UUID) error
	ListResources(ctx context.Context, userID, topicID uuid.UUID) ([]domain.LearningResource, error)
	GetResource(ctx context.Context, userID, resourceID uuid.UUID) (domain.LearningResource, error)
	CreateResource(ctx context.Context, userID, topicID uuid.UUID, title, url string) (domain.LearningResource, error)
	UpdateResource(ctx context.Context, userID, resourceID uuid.UUID, patch ResourcePatch) (domain.LearningResource, error)
	DeleteResource(ctx context.Context, userID, resourceID uuid.UUID) error
}
