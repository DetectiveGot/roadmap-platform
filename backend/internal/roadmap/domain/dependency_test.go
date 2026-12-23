package domain

import (
	"testing"
	"uuid"
)

func TestDependencyReachable(t *testing.T) {
	a, b, c, d, e, isolated := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	graph := []Dependency{
		{PrerequisiteID: a, DependentID: b},
		{PrerequisiteID: a, DependentID: c},
		{PrerequisiteID: b, DependentID: d},
		{PrerequisiteID: c, DependentID: d},
		{PrerequisiteID: d, DependentID: e},
	}
	for _, tt := range []struct {
		name          string
		start, target uuid.UUID
		want          bool
	}{
		{"direct", a, b, true},
		{"transitive", a, e, true},
		{"branch with shared descendant", c, e, true},
		{"reverse", e, a, false},
		{"sibling branches", b, c, false},
		{"disconnected", a, isolated, false},
		{"isolated start", isolated, a, false},
		{"same vertex", a, a, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got := DependencyReachable(graph, tt.start, tt.target); got != tt.want {
				t.Fatalf("reachability = %t, want %t", got, tt.want)
			}
		})
	}
	if DependencyReachable(nil, a, b) {
		t.Fatal("empty graph connects distinct vertices")
	}
	// Even corrupt existing cycles must not cause an infinite traversal.
	cyclic := append(graph, Dependency{PrerequisiteID: e, DependentID: a})
	if DependencyReachable(cyclic, a, isolated) || !DependencyReachable(cyclic, e, b) {
		t.Fatal("reachability across cyclic data is incorrect")
	}
}

func TestDependencyReachableLongChain(t *testing.T) {
	// Cover the documented minimum supported roadmap size without recursion.
	const count = 500
	vertices := make([]uuid.UUID, count)
	for i := range vertices {
		vertices[i] = uuid.New()
	}
	var graph []Dependency
	for i := 0; i < len(vertices)-1; i++ {
		graph = append(graph, Dependency{PrerequisiteID: vertices[i], DependentID: vertices[i+1]})
	}
	if !DependencyReachable(graph, vertices[0], vertices[count-1]) || DependencyReachable(graph, vertices[count-1], vertices[0]) {
		t.Fatal("long directed chain reachability is incorrect")
	}
}
