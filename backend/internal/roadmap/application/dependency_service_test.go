package application

import (
	"errors"
	"testing"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

func TestValidateDependencyTopics(t *testing.T) {
	roadmapID, otherRoadmapID := uuid.New(), uuid.New()
	a := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	b := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	child := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &a.ID}
	sibling := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &a.ID}
	otherChild := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &b.ID}
	other := domain.Topic{ID: uuid.New(), RoadmapID: otherRoadmapID}
	for _, tt := range []struct {
		name                    string
		prerequisite, dependent domain.Topic
		want                    error
	}{
		{"top-level siblings", a, b, nil},
		{"nested siblings", child, sibling, nil},
		{"self", a, a, ErrSelfDependency},
		{"parent and child", a, child, ErrDependencyNotSiblings},
		{"child and parent", child, a, ErrDependencyNotSiblings},
		{"different parents", child, otherChild, ErrDependencyNotSiblings},
		{"roadmap mismatch", a, other, ErrRoadmapMismatch},
		{"wrong prerequisite roadmap", other, b, ErrRoadmapMismatch},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidateDependencyTopics(roadmapID, tt.prerequisite, tt.dependent); !errors.Is(err, tt.want) {
				t.Fatalf("validation error = %v, want %v", err, tt.want)
			}
		})
	}
}

func TestValidateDependencyGraph(t *testing.T) {
	a, b, c, d := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	graph := []domain.Dependency{{PrerequisiteID: a, DependentID: b}, {PrerequisiteID: b, DependentID: c}}
	for _, tt := range []struct {
		name                    string
		prerequisite, dependent uuid.UUID
		want                    error
	}{
		{"duplicate", a, b, ErrDependencyAlreadyExists},
		{"direct cycle", b, a, ErrDependencyCycle},
		{"indirect cycle", c, a, ErrDependencyCycle},
		{"transitive edge", a, c, nil},
		{"additional prerequisite", d, c, nil},
		{"extend graph", c, d, nil},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidateDependencyGraph(graph, tt.prerequisite, tt.dependent); !errors.Is(err, tt.want) {
				t.Fatalf("graph validation error = %v, want %v", err, tt.want)
			}
		})
	}
}
