package domain

import (
	"reflect"
	"testing"
	"uuid"
)

func TestEvaluateTopicAvailability(t *testing.T) {
	a := learningTopic("A", nil, NotStarted)
	p := learningTopic("Parent prerequisite", nil, NotStarted)
	p1 := learningTopic("P1", &p.ID, Completed)
	p2 := learningTopic("P2", &p.ID, Skipped)
	d := learningTopic("Other prerequisite", nil, InProgress)
	q := learningTopic("Dependent parent", nil, NotStarted)
	q1 := learningTopic("Q1", &q.ID, AlreadyKnown)
	q2 := learningTopic("Q2", &q.ID, NotStarted)
	q21 := learningTopic("Q21", &q2.ID, NotStarted)
	topics := []Topic{a, p, p1, p2, d, q, q1, q2, q21}
	edges := []Dependency{
		{PrerequisiteID: a.ID, DependentID: p.ID},
		{PrerequisiteID: p.ID, DependentID: q.ID},
		{PrerequisiteID: d.ID, DependentID: q.ID},
		{PrerequisiteID: a.ID, DependentID: q.ID},
		{PrerequisiteID: q1.ID, DependentID: q2.ID},
	}
	check := func(byID map[uuid.UUID]Topic, id uuid.UUID, want ...uuid.UUID) {
		t.Helper()
		topic := byID[id]
		got := make([]uuid.UUID, 0, len(topic.UnmetPrerequisites))
		for _, unmet := range topic.UnmetPrerequisites {
			got = append(got, unmet.ID)
		}
		if topic.Available != (len(want) == 0) || len(got) != len(want) || (len(want) > 0 && !reflect.DeepEqual(got, want)) {
			t.Fatalf("topic %s availability = %t, unmet = %v, want %v", topic.Title, topic.Available, got, want)
		}
	}
	evaluate := func() map[uuid.UUID]Topic {
		byID := make(map[uuid.UUID]Topic)
		for _, topic := range EvaluateTopics(topics, edges) {
			byID[topic.ID] = topic
		}
		return byID
	}
	byID := evaluate()
	check(byID, a.ID)
	check(byID, p.ID, a.ID)
	check(byID, p1.ID, a.ID)
	check(byID, q.ID, a.ID, d.ID)
	check(byID, q21.ID, a.ID, d.ID)
	if byID[p.ID].Progress.Percentage() != 50 || !byID[p.ID].Progress.SatisfiesPrerequisite() || byID[p.ID].Status != nil {
		t.Fatal("completed and skipped descendants must satisfy a parent prerequisite despite 50% progress")
	}
	// Reverse statuses, including an intermediate prerequisite that was satisfied.
	*a.Status = Skipped
	*d.Status = Completed
	byID = evaluate()
	check(byID, q.ID)
	check(byID, q21.ID)
	*p2.Status = InProgress
	*q1.Status = NotStarted
	byID = evaluate()
	check(byID, q.ID, p.ID)
	check(byID, q21.ID, p.ID, q1.ID)
	if byID[q21.ID].UnmetPrerequisites[0].Status != nil || byID[q21.ID].UnmetPrerequisites[1].Status == nil || *byID[q21.ID].UnmetPrerequisites[1].Status != NotStarted {
		t.Fatal("unmet parent and leaf statuses are incorrect")
	}
	// Removing the inherited edge leaves the direct nested prerequisite intact.
	edges = append(edges[:1], edges[2:]...)
	check(evaluate(), q21.ID, q1.ID)
}

func TestTransitiveDependencyAvailabilityWithSatisfiedIntermediate(t *testing.T) {
	a := learningTopic("A", nil, NotStarted)
	b := learningTopic("B", nil, Completed)
	c := learningTopic("C", nil, NotStarted)
	result := EvaluateTopics([]Topic{a, b, c}, []Dependency{
		{PrerequisiteID: a.ID, DependentID: b.ID},
		{PrerequisiteID: b.ID, DependentID: c.ID},
	})
	if result[2].Available || len(result[2].UnmetPrerequisites) != 1 || result[2].UnmetPrerequisites[0].ID != a.ID {
		t.Fatal("a satisfied intermediate prerequisite must not hide an unmet transitive prerequisite")
	}
}
