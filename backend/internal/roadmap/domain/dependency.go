package domain

import (
	"time"
	"uuid"
)

type Dependency struct {
	PrerequisiteID uuid.UUID
	DependentID    uuid.UUID
	CreatedAt      time.Time
}

// DependencyReachable reports whether a directed path leads from start to target.
// A visited set also makes traversal terminate if existing data contains a cycle.
func DependencyReachable(dependencies []Dependency, start, target uuid.UUID) bool {
	adjacency := make(map[uuid.UUID][]uuid.UUID)
	for _, dependency := range dependencies {
		adjacency[dependency.PrerequisiteID] = append(adjacency[dependency.PrerequisiteID], dependency.DependentID)
	}
	visited := map[uuid.UUID]bool{start: true}
	stack := []uuid.UUID{start}
	for len(stack) > 0 {
		last := len(stack) - 1
		current := stack[last]
		stack = stack[:last]
		if current == target {
			return true
		}
		for _, next := range adjacency[current] {
			if !visited[next] {
				visited[next] = true
				stack = append(stack, next)
			}
		}
	}
	return false
}
