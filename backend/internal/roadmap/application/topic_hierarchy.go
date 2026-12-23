package application

import (
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

// ValidateTopicParent walks the proposed parent's ancestry. The caller must hold
// the roadmap mutation lock, and lookup must return only topics owned by the user.
func ValidateTopicParent(roadmapID, parentID uuid.UUID, lookup func(uuid.UUID) (domain.Topic, error)) error {
	visited := make(map[uuid.UUID]struct{}, domain.MaxTopicDepth)
	for depth := 1; ; depth++ {
		parent, err := lookup(parentID)
		if err != nil {
			return err
		}
		if parent.RoadmapID != roadmapID {
			return ErrRoadmapMismatch
		}
		visited[parentID] = struct{}{}
		if parent.ParentID != nil {
			if _, seen := visited[*parent.ParentID]; seen {
				return ErrHierarchyCycle
			}
		}
		// A new child needs one additional level below its parent's ancestry.
		if depth >= domain.MaxTopicDepth {
			return ErrHierarchyDepthExceeded
		}
		if parent.ParentID == nil {
			return nil
		}
		parentID = *parent.ParentID
	}
}
