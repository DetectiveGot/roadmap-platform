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

type ImportRoadmap struct {
	Title       string
	Description *string
}

type ImportTopic struct {
	Ref         int
	ParentRef   *int
	Title       string
	Description *string
}

type ImportDependency struct {
	PrerequisiteRef int
	DependentRef    int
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
	if !validMetadataTitle(title) {
		return domain.Roadmap{}, ErrInvalidRoadmapTitle
	}
	if !validDescription(description) {
		return domain.Roadmap{}, ErrInvalidMetadata
	}
	roadmap := domain.Roadmap{
		UserID:      userID,
		Title:       title,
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
	patch MetadataPatch,
) (domain.Roadmap, error) {
	patch, err := normalizeMetadataPatch(patch, ErrInvalidRoadmapTitle)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return r.roadmaps.UpdateRoadmap(ctx, userID, roadmapID, patch)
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


func (r * RoadmapService) CreateFromList(
	ctx context.Context,
	userID uuid.UUID,
	roadmap ImportRoadmap,
	topics []ImportTopic,
	dependencies []ImportDependency,
) (domain.Roadmap, error) {
	lenTopics := len(topics)
	lenDependencies := len(dependencies)
	if !(lenTopics>=1 && lenTopics<=500) || !(lenDependencies<=1000) {
		return domain.Roadmap{}, ErrInvalidMetadata
	}
	
	ids := make(map[int]uuid.UUID, len(topics))
	roadmapTitle := strings.TrimSpace(roadmap.Title)
	if !validMetadataTitle(roadmapTitle) {
			return domain.Roadmap{}, ErrInvalidRoadmapTitle
		}
	if !validDescription(roadmap.Description) {
		return domain.Roadmap{}, ErrInvalidMetadata
	}
	formatRoadmap := domain.Roadmap{
		Title: roadmapTitle,
		Description: roadmap.Description,
	}
	formatTopic := make([]domain.Topic, len(topics))
	for i, topic := range topics {
		if _, exists := ids[topic.Ref]; exists {
			return domain.Roadmap{}, ErrInvalidMetadata
		}
		var parentID *uuid.UUID
		if topic.ParentRef != nil {
			id, ok := ids[*topic.ParentRef]
			if !ok {
				return domain.Roadmap{}, ErrInvalidMetadata
			}
			parentID = &id
		}
		title := strings.TrimSpace(topic.Title)
		if !validMetadataTitle(title) {
			return domain.Roadmap{}, ErrInvalidTopicTitle
		}
		if !validDescription(topic.Description) {
			return domain.Roadmap{}, ErrInvalidMetadata
		}
		ids[topic.Ref] = uuid.New()
		formatTopic[i] = domain.Topic{
			ID: ids[topic.Ref],
			ParentID: parentID,
			Title: title,
			Description: topic.Description,
		}
	}
	formatDependencies := make([]domain.Dependency, len(dependencies))
	for i, dependency := range dependencies {
		prerequisiteID, ok := ids[dependency.PrerequisiteRef]
		if !ok {
			return domain.Roadmap{}, ErrInvalidMetadata
		}
		dependentID, ok := ids[dependency.DependentRef]
		if !ok {
			return domain.Roadmap{}, ErrInvalidMetadata
		}
		formatDependencies[i] = domain.Dependency{
			PrerequisiteID: prerequisiteID,
			DependentID: dependentID,
		}
	}
	createdRoadmap, err := r.roadmaps.CreateFromList(
		ctx,
		userID,
		formatRoadmap, 
		formatTopic,
		formatDependencies,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return createdRoadmap, err
}