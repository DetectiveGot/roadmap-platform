package application

import (
	"errors"
	"testing"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

func TestValidateTopicMove(t *testing.T) {
	roadmapID := uuid.New()
	root := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	middle := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &root.ID}
	leaf := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &middle.ID}
	otherRoot := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	otherMiddle := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &otherRoot.ID}
	otherLeaf := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &otherMiddle.ID}
	free := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	foreign := domain.Topic{ID: uuid.New(), RoadmapID: uuid.New()}
	topics := []domain.Topic{root, middle, leaf, otherRoot, otherMiddle, otherLeaf, free}
	for _, tt := range []struct {
		name            string
		source          domain.Topic
		destination     *domain.Topic
		hasDependencies bool
		changed         bool
		want            error
	}{
		{"root no-op with dependencies", root, nil, true, false, nil},
		{"nested no-op with dependencies", middle, &root, true, false, nil},
		{"move leaf to root", leaf, nil, false, true, nil},
		{"move leaf to level three", free, &otherMiddle, false, true, nil},
		{"move two-level subtree to root", middle, nil, false, true, nil},
		{"fit two-level subtree under root", middle, &otherRoot, false, true, nil},
		{"move to former ancestor", leaf, &root, false, true, nil},
		{"leaf exceeds depth", free, &otherLeaf, false, false, ErrHierarchyDepthExceeded},
		{"subtree exceeds depth", middle, &otherMiddle, false, false, ErrHierarchyDepthExceeded},
		{"three-level subtree exceeds depth", root, &free, false, false, ErrHierarchyDepthExceeded},
		{"self", root, &root, false, false, ErrHierarchyCycle},
		{"direct descendant", root, &middle, false, false, ErrHierarchyCycle},
		{"deep descendant", root, &leaf, false, false, ErrHierarchyCycle},
		{"different roadmap", free, &foreign, false, false, ErrRoadmapMismatch},
		{"dependencies block move to parent", free, &otherRoot, true, false, ErrTopicHasDependencies},
		{"dependencies block move to root", leaf, nil, true, false, ErrTopicHasDependencies},
	} {
		t.Run(tt.name, func(t *testing.T) {
			changed, err := ValidateTopicMove(tt.source, tt.destination, topics, tt.hasDependencies)
			if changed != tt.changed || !errors.Is(err, tt.want) {
				t.Fatalf("changed=%t error=%v; want %t, %v", changed, err, tt.changed, tt.want)
			}
		})
	}
	// Defensive handling of corrupt existing ancestry must terminate.
	loop := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID}
	loop.ParentID = &loop.ID
	if _, err := ValidateTopicMove(free, &loop, append(topics, loop), false); !errors.Is(err, ErrHierarchyCycle) {
		t.Fatal("cyclic destination ancestry was not rejected")
	}
	missing := uuid.New()
	broken := domain.Topic{ID: uuid.New(), RoadmapID: roadmapID, ParentID: &missing}
	if _, err := ValidateTopicMove(free, &broken, append(topics, broken), false); !errors.Is(err, ErrTopicNotFound) {
		t.Fatal("missing destination ancestor was not rejected")
	}
}
