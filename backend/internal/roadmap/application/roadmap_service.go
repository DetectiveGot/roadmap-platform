package application

import (
	"context"
	"strings"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type RoadmapService struct {
	roadmaps RoadmapRepository
}

func NewRoadmapService(roadmaps RoadmapRepository) *RoadmapService {
	return &RoadmapService{
		roadmaps: roadmaps,
	}
}

func (r *RoadmapService) GetRoadmaps(
	ctx context.Context,
	userID uuid.UUID,
) ([]domain.Roadmap, error) {
	return r.roadmaps.GetRoadmaps(ctx, userID)
}

func (r *RoadmapService) GetRoadmap(
	ctx context.Context,
	roadmapID uuid.UUID,
	userID uuid.UUID,
) (domain.Roadmap, error) {
	roadmap, err := r.roadmaps.GetRoadmap(
		ctx,
		roadmapID,
		userID,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}

func (r *RoadmapService) CreateRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	title string,
	description *string,
) (domain.Roadmap, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return domain.Roadmap{}, ErrInvalidRoadmapTitle
	}
	roadmap := domain.Roadmap{
		UserID: userID,
		Title: title,
		Description: description,
	}
	createdRoadmap, err := r.roadmaps.CreateRoadmap(
		ctx,
		roadmap,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return createdRoadmap, nil
}

func (r *RoadmapService) UpdateRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
	title string,
	description *string,
) (domain.Roadmap, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return domain.Roadmap{}, ErrInvalidRoadmapTitle
	}
	roadmap := domain.Roadmap{
		ID: roadmapID,
		UserID: userID,
		Title: title,
		Description: description,
	}
	updatedRoadmap, err := r.roadmaps.UpdateRoadmap(
		ctx,
		userID,
		roadmap,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return updatedRoadmap, nil
}

func (r *RoadmapService) DeleteRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
) (domain.Roadmap, error) {
	deletedRoadmap, err := r.roadmaps.DeleteRoadmap(
		ctx,
		userID,
		roadmapID,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return deletedRoadmap, nil
}