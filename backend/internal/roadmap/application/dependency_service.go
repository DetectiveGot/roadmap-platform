package application

import (
	"context"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type DependencyService struct {
	dependencies DependencyRepository
}

func NewDependencyService(dependencies DependencyRepository) *DependencyService {
	return &DependencyService{dependencies: dependencies}
}

func (s *DependencyService) GetDependencies(ctx context.Context, userID, roadmapID uuid.UUID) ([]domain.Dependency, error) {
	return s.dependencies.GetDependencies(ctx, userID, roadmapID)
}

func (s *DependencyService) CreateDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) (domain.Dependency, error) {
	return s.dependencies.CreateDependency(ctx, userID, roadmapID, prerequisiteID, dependentID)
}

func (s *DependencyService) DeleteDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) error {
	return s.dependencies.DeleteDependency(ctx, userID, roadmapID, prerequisiteID, dependentID)
}

// ValidateDependencyTopics checks the eligibility of two already-owned topics.
// The caller holds the roadmap mutation lock during these checks and insertion.
func ValidateDependencyTopics(roadmapID uuid.UUID, prerequisite, dependent domain.Topic) error {
	if prerequisite.RoadmapID != roadmapID || dependent.RoadmapID != roadmapID {
		return ErrRoadmapMismatch
	}
	if prerequisite.ID == dependent.ID {
		return ErrSelfDependency
	}
	if (prerequisite.ParentID == nil) != (dependent.ParentID == nil) ||
		(prerequisite.ParentID != nil && *prerequisite.ParentID != *dependent.ParentID) {
		return ErrDependencyNotSiblings
	}
	return nil
}

// ValidateDependencyGraph checks a proposed edge against the locked graph.
func ValidateDependencyGraph(dependencies []domain.Dependency, prerequisiteID, dependentID uuid.UUID) error {
	for _, dependency := range dependencies {
		if dependency.PrerequisiteID == prerequisiteID && dependency.DependentID == dependentID {
			return ErrDependencyAlreadyExists
		}
	}
	// An edge prerequisite -> dependent closes a cycle if dependent can
	// already reach prerequisite through the existing directed edges.
	if domain.DependencyReachable(dependencies, dependentID, prerequisiteID) {
		return ErrDependencyCycle
	}
	return nil
}
