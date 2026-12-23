package application

import (
	"errors"
	"testing"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

func TestValidateTopicParent(t *testing.T) {
	roadmapID, otherRoadmapID := uuid.New(), uuid.New()
	rootID, childID, grandchildID := uuid.New(), uuid.New(), uuid.New()
	missingID, foreignID, mismatchedAncestorID := uuid.New(), uuid.New(), uuid.New()
	selfCycleID, firstCycleID, secondCycleID, thirdCycleID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	topics := map[uuid.UUID]domain.Topic{
		rootID:               {ID: rootID, RoadmapID: roadmapID},
		childID:              {ID: childID, RoadmapID: roadmapID, ParentID: &rootID},
		grandchildID:         {ID: grandchildID, RoadmapID: roadmapID, ParentID: &childID},
		foreignID:            {ID: foreignID, RoadmapID: otherRoadmapID},
		mismatchedAncestorID: {ID: mismatchedAncestorID, RoadmapID: roadmapID, ParentID: &foreignID},
		selfCycleID:          {ID: selfCycleID, RoadmapID: roadmapID, ParentID: &selfCycleID},
		firstCycleID:         {ID: firstCycleID, RoadmapID: roadmapID, ParentID: &secondCycleID},
		secondCycleID:        {ID: secondCycleID, RoadmapID: roadmapID, ParentID: &thirdCycleID},
		thirdCycleID:         {ID: thirdCycleID, RoadmapID: roadmapID, ParentID: &firstCycleID},
	}
	lookup := func(id uuid.UUID) (domain.Topic, error) {
		topic, ok := topics[id]
		if !ok {
			return domain.Topic{}, ErrTopicNotFound
		}
		return topic, nil
	}
	for _, tt := range []struct {
		name     string
		parentID uuid.UUID
		want     error
	}{
		{"root parent", rootID, nil},
		{"second-level parent", childID, nil},
		{"third-level parent", grandchildID, ErrHierarchyDepthExceeded},
		{"missing parent", missingID, ErrTopicNotFound},
		{"another roadmap", foreignID, ErrRoadmapMismatch},
		{"ancestor in another roadmap", mismatchedAncestorID, ErrRoadmapMismatch},
		{"self cycle", selfCycleID, ErrHierarchyCycle},
		{"three-node cycle", firstCycleID, ErrHierarchyCycle},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidateTopicParent(roadmapID, tt.parentID, lookup); !errors.Is(err, tt.want) {
				t.Fatalf("ValidateTopicParent error = %v, want %v", err, tt.want)
			}
		})
	}
	databaseErr := errors.New("lookup failed")
	if err := ValidateTopicParent(roadmapID, rootID, func(uuid.UUID) (domain.Topic, error) {
		return domain.Topic{}, databaseErr
	}); !errors.Is(err, databaseErr) {
		t.Fatal("unexpected lookup failures must be propagated")
	}
}
