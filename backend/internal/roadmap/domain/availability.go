package domain

import "uuid"

type UnmetPrerequisite struct {
	ID     uuid.UUID
	Title  string
	Status *LearningStatus
}

// EvaluateTopics derives progress and availability for a single roadmap snapshot.
// Each incoming dependency of a topic or ancestor is applicable. Following
// incoming dependencies recursively includes unmet transitive prerequisites even
// when an intermediate prerequisite's own learning status is satisfied.
func EvaluateTopics(topics []Topic, dependencies []Dependency) []Topic {
	_, progress := CalculateProgress(topics)
	byID := make(map[uuid.UUID]Topic, len(topics))
	parents := make(map[uuid.UUID]bool)
	for _, topic := range topics {
		if topic.ParentID != nil {
			parents[*topic.ParentID] = true
		}
	}
	for _, topic := range topics {
		if parents[topic.ID] {
			topic.Status = nil
		}
		byID[topic.ID] = topic
	}
	incoming := make(map[uuid.UUID][]uuid.UUID)
	for _, dependency := range dependencies {
		incoming[dependency.DependentID] = append(incoming[dependency.DependentID], dependency.PrerequisiteID)
	}
	result := make([]Topic, 0, len(topics))
	for _, original := range topics {
		topic := byID[original.ID]
		topic.Progress = progress[topic.ID]
		unmet := unmetPrerequisiteIDs(topic.ID, byID, incoming, progress)
		topic.UnmetPrerequisites = make([]UnmetPrerequisite, 0, len(unmet))
		// Preserve the input topic order for stable and deduplicated responses.
		for _, candidate := range topics {
			if unmet[candidate.ID] {
				prerequisite := byID[candidate.ID]
				topic.UnmetPrerequisites = append(topic.UnmetPrerequisites, UnmetPrerequisite{
					ID: prerequisite.ID, Title: prerequisite.Title, Status: prerequisite.Status,
				})
			}
		}
		topic.Available = len(unmet) == 0
		result = append(result, topic)
	}
	return result
}

func unmetPrerequisiteIDs(id uuid.UUID, topics map[uuid.UUID]Topic, incoming map[uuid.UUID][]uuid.UUID, progress map[uuid.UUID]Progress) map[uuid.UUID]bool {
	unmet := make(map[uuid.UUID]bool)
	visited := map[uuid.UUID]bool{id: true}
	stack := []uuid.UUID{id}
	for len(stack) > 0 {
		last := len(stack) - 1
		current := stack[last]
		stack = stack[:last]
		// Ancestors contribute their own prerequisites, but are not themselves
		// prerequisites merely by being parents.
		if topic := topics[current]; topic.ParentID != nil && !visited[*topic.ParentID] {
			visited[*topic.ParentID] = true
			stack = append(stack, *topic.ParentID)
		}
		for _, prerequisite := range incoming[current] {
			if !progress[prerequisite].SatisfiesPrerequisite() {
				unmet[prerequisite] = true
			}
			if !visited[prerequisite] {
				visited[prerequisite] = true
				stack = append(stack, prerequisite)
			}
		}
	}
	return unmet
}
