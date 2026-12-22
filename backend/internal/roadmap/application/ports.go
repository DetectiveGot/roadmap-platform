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