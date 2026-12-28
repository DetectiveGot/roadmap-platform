package postgres

import (
	"context"
	"net/http"
	"testing"
	"time"
)

const importPath = "/roadmaps/import"

func TestRoadmapImport(t *testing.T) {
	f := newCRUDFixture(t)
	body := `{
		"roadmap": {"title": " Machine learning ", "description": "Basics"},
		"topics": [
			{"ref": 1, "parent_ref": null, "title": "Mathematics", "description": "First"},
			{"ref": 2, "parent_ref": 1, "title": "Probability", "description": null},
			{"ref": 3, "parent_ref": 1, "title": "Statistics", "description": null},
			{"ref": 4, "parent_ref": 3, "title": "Mean", "description": null},
			{"ref": 5, "parent_ref": null, "title": "Models", "description": null}
		],
		"dependencies": [
			{"prerequisite_ref": 2, "dependent_ref": 3},
			{"prerequisite_ref": 1, "dependent_ref": 5}
		]
	}`
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, importPath, body, http.StatusCreated))
	if roadmap.Title != "Machine learning" || roadmap.Description == nil || *roadmap.Description != "Basics" || roadmap.Progress != 0 {
		t.Fatalf("unexpected roadmap: %+v", roadmap)
	}

	path := "/roadmaps/" + roadmap.ID.String()
	topics := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path+"/topics", "", http.StatusOK))
	want := []struct {
		title     string
		parent    int // The parent's place in this list, or -1.
		leaf      bool
		available bool
	}{
		{"Mathematics", -1, false, true},
		{"Probability", 0, true, true},
		{"Statistics", 0, false, false},
		{"Mean", 2, true, false},
		{"Models", -1, true, false},
	}
	if len(topics) != len(want) {
		t.Fatalf("saved %d topics, want %d", len(topics), len(want))
	}
	for i, w := range want {
		topic := topics[i]
		if topic.Title != w.title {
			t.Fatalf("topic %d is %s, want %s: the list's order must be kept", i, topic.Title, w.title)
		}
		if w.parent == -1 && topic.ParentID != nil || w.parent >= 0 && (topic.ParentID == nil || *topic.ParentID != topics[w.parent].ID) {
			t.Fatalf("%s has the wrong parent", w.title)
		}
		// Only topics without subtopics have a status of their own.
		if w.leaf && (topic.Status == nil || *topic.Status != "not_started") || !w.leaf && topic.Status != nil {
			t.Fatalf("%s has the wrong status", w.title)
		}
		if topic.Available != w.available {
			t.Fatalf("%s: available = %t, want %t", w.title, topic.Available, w.available)
		}
	}
	// The API never shows a parent's stored status, so look in the database.
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var parentsWithStatus int
	if err := f.pool.QueryRow(ctx, `
		SELECT count(*) FROM topics parent
		WHERE parent.roadmap_id = $1 AND parent.status IS NOT NULL
			AND EXISTS (SELECT 1 FROM topics child WHERE child.parent_id = parent.id)
	`, roadmap.ID).Scan(&parentsWithStatus); err != nil {
		t.Fatal(err)
	}
	if parentsWithStatus != 0 {
		t.Fatalf("%d topics with subtopics still have a status", parentsWithStatus)
	}
	if topics[0].Description == nil || *topics[0].Description != "First" || topics[1].Description != nil {
		t.Fatal("descriptions must stay with their topics")
	}

	// Compared without their order, which has no meaning here.
	edges := map[[2]string]bool{}
	for _, edge := range listTestDependencies(t, f, roadmap.ID) {
		edges[[2]string{edge.PrerequisiteID.String(), edge.DependentID.String()}] = true
	}
	if len(edges) != 2 || !edges[[2]string{topics[1].ID.String(), topics[2].ID.String()}] || !edges[[2]string{topics[0].ID.String(), topics[4].ID.String()}] {
		t.Fatalf("unexpected dependencies: %v", edges)
	}

	f.request(t, f.otherToken, http.MethodGet, path, "", http.StatusNotFound)
}

func TestRoadmapImportRejectsInvalidListsAndSavesNothing(t *testing.T) {
	f := newCRUDFixture(t)
	const twoTopics = `[{"ref":1,"title":"A"},{"ref":2,"title":"B"}]`
	list := func(topics, dependencies string) string {
		return `{"roadmap":{"title":"Roadmap"},"topics":` + topics + `,"dependencies":` + dependencies + `}`
	}
	for _, tt := range []struct {
		name, body string
		status     int
		code       string
	}{
		{"not JSON", `# Roadmap`, http.StatusBadRequest, "INVALID_REQUEST"},
		{"unknown field", list(`[{"ref":1,"title":"A","status":"completed"}]`, `[]`), http.StatusBadRequest, "INVALID_REQUEST"},
		{"no topics", list(`[]`, `[]`), http.StatusBadRequest, "INVALID_REQUEST"},
		{"unknown parent", list(`[{"ref":1,"parent_ref":9,"title":"A"}]`, `[]`), http.StatusBadRequest, "INVALID_REQUEST"},
		// These are found while saving, so the roadmap and topics are already written
		// by then. All of it must be taken back.
		{"fourth level", list(`[{"ref":1,"title":"A"},{"ref":2,"parent_ref":1,"title":"B"},{"ref":3,"parent_ref":2,"title":"C"},{"ref":4,"parent_ref":3,"title":"D"}]`, `[]`), http.StatusConflict, "HIERARCHY_DEPTH_EXCEEDED"},
		{"needs itself", list(twoTopics, `[{"prerequisite_ref":1,"dependent_ref":1}]`), http.StatusConflict, "SELF_DEPENDENCY"},
		{"different groups", list(`[{"ref":1,"title":"A"},{"ref":2,"parent_ref":1,"title":"B"}]`, `[{"prerequisite_ref":1,"dependent_ref":2}]`), http.StatusConflict, "DEPENDENCY_NOT_SIBLINGS"},
		{"repeated dependency", list(twoTopics, `[{"prerequisite_ref":1,"dependent_ref":2},{"prerequisite_ref":1,"dependent_ref":2}]`), http.StatusConflict, "DEPENDENCY_ALREADY_EXISTS"},
		{"circle", list(twoTopics, `[{"prerequisite_ref":1,"dependent_ref":2},{"prerequisite_ref":2,"dependent_ref":1}]`), http.StatusConflict, "DEPENDENCY_CYCLE"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			f.request(t, f.ownerToken, http.MethodPost, importPath, tt.body, tt.status, tt.code)
			requireNoRoadmaps(t, f)
		})
	}
	t.Run("signed out", func(t *testing.T) {
		f.request(t, "", http.MethodPost, importPath, list(twoTopics, `[]`), http.StatusUnauthorized)
		requireNoRoadmaps(t, f)
	})
}

func requireNoRoadmaps(t *testing.T, f crudFixture) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var count int
	if err := f.pool.QueryRow(ctx, `SELECT count(*) FROM roadmaps WHERE user_id = $1`, f.ownerID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Fatalf("a refused list left %d roadmaps behind", count)
	}
}
