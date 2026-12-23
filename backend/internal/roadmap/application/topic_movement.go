package application

import (
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

// ValidateTopicMove validates a proposed move using the current, locked roadmap
// snapshot. Destination ownership is checked by the caller; nil means the root.
// It returns false without an error when the parent is already unchanged.
func ValidateTopicMove(topic domain.Topic, destination *domain.Topic, topics []domain.Topic, hasDependencies bool) (bool, error) {
	if destination != nil && destination.RoadmapID != topic.RoadmapID {
		return false, ErrRoadmapMismatch
	}
	if (destination == nil && topic.ParentID == nil) ||
		(destination != nil && topic.ParentID != nil && destination.ID == *topic.ParentID) {
		return false, nil
	}
	if hasDependencies {
		return false, ErrTopicHasDependencies
	}

	byID := make(map[uuid.UUID]domain.Topic, len(topics))
	children := make(map[uuid.UUID][]uuid.UUID)
	for _, item := range topics {
		byID[item.ID] = item
		if item.ParentID != nil {
			children[*item.ParentID] = append(children[*item.ParentID], item.ID)
		}
	}

	// Walk the destination's ancestry first to reject moves into the subtree,
	// even when such a move would also violate the maximum depth.
	destinationDepth := 0
	ancestors := make(map[uuid.UUID]bool, domain.MaxTopicDepth)
	for current := destination; current != nil; {
		if current.ID == topic.ID || ancestors[current.ID] {
			return false, ErrHierarchyCycle
		}
		if current.RoadmapID != topic.RoadmapID {
			return false, ErrRoadmapMismatch
		}
		ancestors[current.ID] = true
		destinationDepth++
		if current.ParentID == nil {
			break
		}
		ancestor, exists := byID[*current.ParentID]
		if !exists {
			return false, ErrTopicNotFound
		}
		current = &ancestor
	}

	// The subtree's deepest descendant must fit below the new parent. The
	// moved topic itself contributes one level, including at the roadmap root.
	type subtreeNode struct {
		id    uuid.UUID
		depth int
	}
	stack := []subtreeNode{{id: topic.ID, depth: 1}}
	visited := make(map[uuid.UUID]bool)
	for len(stack) > 0 {
		last := len(stack) - 1
		node := stack[last]
		stack = stack[:last]
		if visited[node.id] {
			return false, ErrHierarchyCycle
		}
		visited[node.id] = true
		if destinationDepth+node.depth > domain.MaxTopicDepth {
			return false, ErrHierarchyDepthExceeded
		}
		for _, childID := range children[node.id] {
			stack = append(stack, subtreeNode{id: childID, depth: node.depth + 1})
		}
	}
	return true, nil
}
