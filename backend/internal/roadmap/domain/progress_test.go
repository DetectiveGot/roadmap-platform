package domain

import (
	"math"
	"testing"
	"uuid"
)

func learningTopic(title string, parent *uuid.UUID, status LearningStatus) Topic {
	return Topic{ID: uuid.New(), Title: title, ParentID: parent, Status: &status}
}

func TestCalculateProgress(t *testing.T) {
	empty, emptyTopics := CalculateProgress(nil)
	if empty != (Progress{}) || empty.Percentage() != 0 || empty.SatisfiesPrerequisite() || len(emptyTopics) != 0 {
		t.Fatal("empty roadmap must have zero progress")
	}
	root := learningTopic("Root", nil, Completed)
	branch := learningTopic("Branch", &root.ID, AlreadyKnown)
	completed := learningTopic("Completed", &branch.ID, Completed)
	known := learningTopic("Known", &branch.ID, AlreadyKnown)
	skipped := learningTopic("Skipped", &root.ID, Skipped)
	working := learningTopic("Working", nil, InProgress)
	unstarted := learningTopic("Unstarted", nil, NotStarted)
	topics := []Topic{root, branch, completed, known, skipped, working, unstarted}
	progress, byTopic := CalculateProgress(topics)
	if progress != (Progress{TotalLeafTopics: 5, CompletedLeafTopics: 2, SatisfiedLeafTopics: 3}) || progress.Percentage() != 40 {
		t.Fatalf("unexpected roadmap progress: %+v", progress)
	}
	if byTopic[root.ID] != (Progress{TotalLeafTopics: 3, CompletedLeafTopics: 2, SatisfiedLeafTopics: 3}) || math.Abs(byTopic[root.ID].Percentage()-200.0/3) > 1e-9 || !byTopic[root.ID].SatisfiesPrerequisite() {
		t.Fatal("parent must use equally weighted descendant leaves including skipped leaves")
	}
	if byTopic[branch.ID].Percentage() != 100 || byTopic[branch.ID].TotalLeafTopics != 2 {
		t.Fatal("nested parent progress is incorrect")
	}
	for _, leaf := range []Topic{completed, known, skipped, working, unstarted} {
		p := byTopic[leaf.ID]
		wantComplete := *leaf.Status == Completed || *leaf.Status == AlreadyKnown
		if p.TotalLeafTopics != 1 || (p.Percentage() == 100) != wantComplete || p.SatisfiesPrerequisite() != (wantComplete || *leaf.Status == Skipped) {
			t.Fatalf("unexpected leaf progress for %s: %+v", *leaf.Status, p)
		}
	}
	// Structural parents ignore any stale status, and changes recompute from leaves.
	*topics[2].Status = NotStarted
	changed, changedTopics := CalculateProgress(topics)
	if changed.Percentage() != 20 || changedTopics[root.ID].SatisfiesPrerequisite() {
		t.Fatal("status reversal did not reduce completion and prerequisite satisfaction")
	}
	derived := EvaluateTopics(topics, nil)
	if derived[0].Status != nil || derived[1].Status != nil || derived[0].Progress != changedTopics[root.ID] {
		t.Fatal("parent responses must have derived progress and null status")
	}
}

func TestLearningStatusValidity(t *testing.T) {
	for _, status := range []LearningStatus{NotStarted, InProgress, Completed, AlreadyKnown, Skipped} {
		if !status.Valid() {
			t.Fatalf("valid status rejected: %s", status)
		}
	}
	for _, status := range []LearningStatus{"", "Completed", "unknown"} {
		if status.Valid() {
			t.Fatalf("invalid status accepted: %s", status)
		}
	}
}
