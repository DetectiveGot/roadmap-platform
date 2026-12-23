package domain

import "uuid"

// Progress contains transient counts of descendant leaves. Only completed and
// already-known leaves count toward completion; skipped leaves only satisfy
// prerequisites.
type Progress struct {
	TotalLeafTopics     int
	CompletedLeafTopics int
	SatisfiedLeafTopics int
}

func (p Progress) Percentage() float64 {
	if p.TotalLeafTopics == 0 {
		return 0
	}
	return float64(p.CompletedLeafTopics) * 100 / float64(p.TotalLeafTopics)
}

func (p Progress) SatisfiesPrerequisite() bool {
	return p.TotalLeafTopics > 0 && p.SatisfiedLeafTopics == p.TotalLeafTopics
}

func (p Progress) add(other Progress) Progress {
	return Progress{
		TotalLeafTopics:     p.TotalLeafTopics + other.TotalLeafTopics,
		CompletedLeafTopics: p.CompletedLeafTopics + other.CompletedLeafTopics,
		SatisfiedLeafTopics: p.SatisfiedLeafTopics + other.SatisfiedLeafTopics,
	}
}

func leafProgress(status *LearningStatus) Progress {
	progress := Progress{TotalLeafTopics: 1}
	if status != nil {
		switch *status {
		case Completed, AlreadyKnown:
			progress.CompletedLeafTopics = 1
			progress.SatisfiedLeafTopics = 1
		case Skipped:
			progress.SatisfiedLeafTopics = 1
		}
	}
	return progress
}

// CalculateProgress counts each leaf once for the roadmap and once for each
// of its ancestors. Structural parenthood determines which topics are leaves.
func CalculateProgress(topics []Topic) (Progress, map[uuid.UUID]Progress) {
	byID := make(map[uuid.UUID]Topic, len(topics))
	parents := make(map[uuid.UUID]bool)
	for _, topic := range topics {
		byID[topic.ID] = topic
		if topic.ParentID != nil {
			parents[*topic.ParentID] = true
		}
	}
	var total Progress
	byTopic := make(map[uuid.UUID]Progress, len(topics))
	for _, leaf := range topics {
		if parents[leaf.ID] {
			continue
		}
		progress := leafProgress(leaf.Status)
		total = total.add(progress)
		current := leaf
		visited := make(map[uuid.UUID]bool, MaxTopicDepth)
		for !visited[current.ID] {
			visited[current.ID] = true
			byTopic[current.ID] = byTopic[current.ID].add(progress)
			if current.ParentID == nil {
				break
			}
			parent, exists := byID[*current.ParentID]
			if !exists {
				break
			}
			current = parent
		}
	}
	return total, byTopic
}
