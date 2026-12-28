package application

import (
	"context"
	"errors"
	"testing"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

// importRepository remembers what the service asked it to save. Calling any
// other repository method panics, because the embedded interface is nil.
type importRepository struct {
	RoadmapRepository
	calls        int
	userID       uuid.UUID
	roadmap      domain.Roadmap
	topics       []domain.Topic
	dependencies []domain.Dependency
}

func (r *importRepository) CreateFromList(_ context.Context, userID uuid.UUID, roadmap domain.Roadmap, topics []domain.Topic, dependencies []domain.Dependency) (domain.Roadmap, error) {
	r.calls++
	r.userID, r.roadmap, r.topics, r.dependencies = userID, roadmap, topics, dependencies
	return roadmap, nil
}

func ptr[T any](value T) *T { return &value }

func TestCreateFromListConnectsRefs(t *testing.T) {
	repo := &importRepository{}
	userID := uuid.New()
	// Refs are only labels, so they need not start at 1 or be in order.
	_, err := NewRoadmapService(repo).CreateFromList(context.Background(), userID,
		ImportRoadmap{Title: "  Machine learning ", Description: ptr("Basics")},
		[]ImportTopic{
			{Ref: 7, Title: " Mathematics ", Description: ptr("First")},
			{Ref: 3, ParentRef: ptr(7), Title: "Probability"},
			{Ref: 5, ParentRef: ptr(7), Title: "Statistics"},
		},
		[]ImportDependency{{PrerequisiteRef: 3, DependentRef: 5}},
	)
	if err != nil {
		t.Fatal(err)
	}
	if repo.calls != 1 || repo.userID != userID {
		t.Fatal("the list must be saved once, for the signed-in user")
	}
	if repo.roadmap.Title != "Machine learning" || *repo.roadmap.Description != "Basics" {
		t.Fatalf("unexpected roadmap: %+v", repo.roadmap)
	}
	if len(repo.topics) != 3 {
		t.Fatalf("saved %d topics, want 3", len(repo.topics))
	}
	mathematics, probability, statistics := repo.topics[0], repo.topics[1], repo.topics[2]
	if mathematics.Title != "Mathematics" || probability.Title != "Probability" || statistics.Title != "Statistics" {
		t.Fatal("titles must be trimmed and keep the order of the list")
	}
	if *mathematics.Description != "First" || probability.Description != nil {
		t.Fatal("descriptions must stay with their topics")
	}
	if mathematics.ID == probability.ID || mathematics.ID == statistics.ID || probability.ID == statistics.ID {
		t.Fatal("every topic needs its own ID")
	}
	if mathematics.ParentID != nil {
		t.Fatal("a topic without a parent ref must be at the top level")
	}
	for _, child := range []domain.Topic{probability, statistics} {
		if child.ParentID == nil || *child.ParentID != mathematics.ID {
			t.Fatalf("%s must be inside Mathematics", child.Title)
		}
	}
	want := domain.Dependency{PrerequisiteID: probability.ID, DependentID: statistics.ID}
	if len(repo.dependencies) != 1 || repo.dependencies[0] != want {
		t.Fatalf("dependencies = %+v, want %+v", repo.dependencies, want)
	}
}

func TestCreateFromListRejectsInvalidLists(t *testing.T) {
	valid := ImportRoadmap{Title: "Roadmap"}
	a, b := ImportTopic{Ref: 1, Title: "A"}, ImportTopic{Ref: 2, Title: "B"}
	for _, tt := range []struct {
		name         string
		roadmap      ImportRoadmap
		topics       []ImportTopic
		dependencies []ImportDependency
		want         error
	}{
		{"blank roadmap title", ImportRoadmap{Title: "  "}, []ImportTopic{a}, nil, ErrInvalidRoadmapTitle},
		{"invalid roadmap description", ImportRoadmap{Title: "Roadmap", Description: ptr("a\x00b")}, []ImportTopic{a}, nil, ErrInvalidMetadata},
		{"no topics", valid, nil, nil, ErrInvalidMetadata},
		{"blank topic title", valid, []ImportTopic{{Ref: 1, Title: " "}}, nil, ErrInvalidTopicTitle},
		{"invalid topic description", valid, []ImportTopic{{Ref: 1, Title: "A", Description: ptr("a\x00b")}}, nil, ErrInvalidMetadata},
		{"repeated ref", valid, []ImportTopic{a, {Ref: 1, Title: "B"}}, nil, ErrInvalidMetadata},
		{"unknown parent", valid, []ImportTopic{{Ref: 1, ParentRef: ptr(9), Title: "A"}}, nil, ErrInvalidMetadata},
		{"parent after its child", valid, []ImportTopic{{Ref: 1, ParentRef: ptr(2), Title: "A"}, b}, nil, ErrInvalidMetadata},
		{"its own parent", valid, []ImportTopic{{Ref: 1, ParentRef: ptr(1), Title: "A"}}, nil, ErrInvalidMetadata},
		{"unknown prerequisite", valid, []ImportTopic{a, b}, []ImportDependency{{PrerequisiteRef: 9, DependentRef: 1}}, ErrInvalidMetadata},
		{"unknown dependent", valid, []ImportTopic{a, b}, []ImportDependency{{PrerequisiteRef: 1, DependentRef: 9}}, ErrInvalidMetadata},
	} {
		t.Run(tt.name, func(t *testing.T) {
			repo := &importRepository{}
			_, err := NewRoadmapService(repo).CreateFromList(context.Background(), uuid.New(), tt.roadmap, tt.topics, tt.dependencies)
			if !errors.Is(err, tt.want) {
				t.Fatalf("error = %v, want %v", err, tt.want)
			}
			if repo.calls != 0 {
				t.Fatal("an invalid list must never reach the database")
			}
		})
	}
}

func TestCreateFromListLimits(t *testing.T) {
	for _, tt := range []struct {
		name                 string
		topics, dependencies int
		want                 error
	}{
		{"most topics", 500, 0, nil},
		{"too many topics", 501, 0, ErrInvalidMetadata},
		{"most dependencies", 2, 1000, nil},
		{"too many dependencies", 2, 1001, ErrInvalidMetadata},
	} {
		t.Run(tt.name, func(t *testing.T) {
			topics := make([]ImportTopic, tt.topics)
			for i := range topics {
				topics[i] = ImportTopic{Ref: i + 1, Title: "Topic"}
			}
			// Repeated on purpose: the repository looks for repeats, not the service.
			dependencies := make([]ImportDependency, tt.dependencies)
			for i := range dependencies {
				dependencies[i] = ImportDependency{PrerequisiteRef: 1, DependentRef: 2}
			}
			_, err := NewRoadmapService(&importRepository{}).CreateFromList(context.Background(), uuid.New(), ImportRoadmap{Title: "Roadmap"}, topics, dependencies)
			if !errors.Is(err, tt.want) {
				t.Fatalf("error = %v, want %v", err, tt.want)
			}
		})
	}
}
