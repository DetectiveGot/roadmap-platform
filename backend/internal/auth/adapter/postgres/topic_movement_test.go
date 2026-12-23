package postgres

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"uuid"

	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/jackc/pgx/v5/pgconn"
)

func movePath(id uuid.UUID) string {
	return "/topics/" + id.String() + "/move"
}

func moveBody(t *testing.T, parent *uuid.UUID) string {
	t.Helper()
	body, err := json.Marshal(map[string]*uuid.UUID{"parent_id": parent})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func moveTestTopic(t *testing.T, f crudFixture, id uuid.UUID, parent *uuid.UUID) topicJSON {
	t.Helper()
	topic := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, movePath(id), moveBody(t, parent), http.StatusOK))
	if topic.ID != id || (parent == nil && topic.ParentID != nil) || (parent != nil && (topic.ParentID == nil || *topic.ParentID != *parent)) {
		t.Fatal("move response has incorrect topic or parent")
	}
	return topic
}

func TestTopicMoveSubtreePreservesDataAndRecalculatesLearning(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Move subtree"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String()
	former := createHierarchyTopic(t, f, roadmap.ID, "Former", nil)
	branch := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, path+"/topics", `{"title":"Branch","description":"Keep this","parent_id":"`+former.ID.String()+`"}`, http.StatusCreated))
	left := createHierarchyTopic(t, f, roadmap.ID, "Left", &branch.ID)
	right := createHierarchyTopic(t, f, roadmap.ID, "Right", &branch.ID)
	destination := createHierarchyTopic(t, f, roadmap.ID, "Destination", nil)
	gate := createHierarchyTopic(t, f, roadmap.ID, "Gate", nil)
	left = updateStatus(t, f, left.ID, "completed")
	right = updateStatus(t, f, right.ID, "skipped")
	destination = updateStatus(t, f, destination.ID, "completed")
	internal := createDependency(t, f, roadmap.ID, left.ID, right.ID)
	external := createDependency(t, f, roadmap.ID, gate.ID, destination.ID)
	checkProgress(t, f, path, 4, 2)
	checkAvailability(t, f, branch.ID)
	checkAvailability(t, f, right.ID)

	// Existing workspace rows are attached to topic IDs. Seed them directly in
	// the test database to verify that moving the subtree preserves all data.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if _, err := f.pool.Exec(ctx, `INSERT INTO notes (topic_id, content) VALUES ($1, 'Branch note'), ($2, 'Leaf note')`, branch.ID, left.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := f.pool.Exec(ctx, `INSERT INTO learning_resources (topic_id, title, url) VALUES ($1, 'Branch resource', 'https://example.com/branch'), ($2, 'Leaf resource', 'https://example.com/leaf')`, branch.ID, left.ID); err != nil {
		t.Fatal(err)
	}
	workspace := func() [2]string {
		t.Helper()
		var result [2]string
		err := f.pool.QueryRow(ctx, `
			SELECT (SELECT jsonb_agg(to_jsonb(n) ORDER BY n.topic_id)::text FROM notes n WHERE n.topic_id IN ($1, $2)),
			       (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id)::text FROM learning_resources r WHERE r.topic_id IN ($1, $2))
		`, branch.ID, left.ID).Scan(&result[0], &result[1])
		if err != nil {
			t.Fatal(err)
		}
		return result
	}
	workspaceBefore := workspace()
	before := hierarchyRoadmap(t, f, roadmap.ID)
	branchBefore := hierarchyTopic(t, f, branch.ID)
	formerBefore := hierarchyTopic(t, f, former.ID)
	destBefore := hierarchyTopic(t, f, destination.ID)
	moved := moveTestTopic(t, f, branch.ID, &destination.ID)
	if moved.Status != nil || moved.Progress != 50 || moved.Available || !moved.CreatedAt.Equal(branchBefore.CreatedAt) || !moved.UpdatedAt.After(branchBefore.UpdatedAt) || moved.Title != branchBefore.Title || moved.Description == nil || *moved.Description != "Keep this" {
		t.Fatal("moved subtree response must preserve metadata and recalculate learning state")
	}
	formerAfter := hierarchyTopic(t, f, former.ID)
	destAfter := hierarchyTopic(t, f, destination.ID)
	if formerAfter.Status == nil || *formerAfter.Status != "not_started" || !formerAfter.UpdatedAt.After(formerBefore.UpdatedAt) || formerAfter.Progress != 0 {
		t.Fatal("former parent must become a Not Started leaf")
	}
	if destAfter.Status != nil || destAfter.Progress != 50 || !destAfter.UpdatedAt.After(destBefore.UpdatedAt) {
		t.Fatal("destination leaf must become a derived parent")
	}
	after := hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) || after.UpdatedAt.Before(moved.UpdatedAt) || after.UpdatedAt.Before(formerAfter.UpdatedAt) || after.UpdatedAt.Before(destAfter.UpdatedAt) || after.Progress != 25 {
		t.Fatal("move must update roadmap activity and progress atomically")
	}
	checkProgress(t, f, path, 4, 1)
	for _, original := range []topicJSON{left, right} {
		leaf := hierarchyTopic(t, f, original.ID)
		if leaf.ParentID == nil || *leaf.ParentID != branch.ID || leaf.Status == nil || *leaf.Status != *original.Status || leaf.Progress != original.Progress || !leaf.CreatedAt.Equal(original.CreatedAt) || !leaf.UpdatedAt.Equal(original.UpdatedAt) {
			t.Fatal("moving a subtree changed a descendant's stored data or timestamps")
		}
		checkAvailability(t, f, leaf.ID, gate.ID)
	}
	if workspace() != workspaceBefore {
		t.Fatal("moving the subtree modified or removed existing workspace data")
	}
	edges := listTestDependencies(t, f, roadmap.ID)
	if len(edges) != 2 || edges[0] != internal || edges[1] != external {
		t.Fatal("move must preserve descendant and destination dependencies")
	}

	// Moving back to the root removes inherited prerequisites. An already
	// derived former/destination parent with other children retains its status.
	later := createHierarchyTopic(t, f, roadmap.ID, "Later sibling", &destination.ID)
	destBefore = hierarchyTopic(t, f, destination.ID)
	moved = moveTestTopic(t, f, branch.ID, nil)
	if !moved.Available || moved.Progress != 50 || !hierarchyTopic(t, f, destination.ID).UpdatedAt.Equal(destBefore.UpdatedAt) {
		t.Fatal("root move should remove inherited prerequisites and preserve a nonempty former parent")
	}
	checkAvailability(t, f, right.ID)
	moved = moveTestTopic(t, f, branch.ID, &destination.ID)
	if moved.Available || !hierarchyTopic(t, f, destination.ID).UpdatedAt.Equal(destBefore.UpdatedAt) || !moved.CreatedAt.Equal(branch.CreatedAt) {
		t.Fatal("moving to an existing parent changed its timestamp or the moved topic's creation order")
	}
	list := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path+"/topics", "", http.StatusOK))
	var siblings []uuid.UUID
	for _, topic := range list {
		if topic.ParentID != nil && *topic.ParentID == destination.ID {
			siblings = append(siblings, topic.ID)
		}
	}
	if len(siblings) != 2 || siblings[0] != branch.ID || siblings[1] != later.ID || workspace() != workspaceBefore {
		t.Fatal("siblings must retain creation order and workspace data after movement")
	}
}

func TestTopicMoveLeafStatusTransitions(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Leaf transitions"}`, http.StatusCreated))
	for _, status := range []string{"not_started", "in_progress", "completed", "already_known", "skipped"} {
		t.Run(status, func(t *testing.T) {
			destination := createHierarchyTopic(t, f, roadmap.ID, "Destination", nil)
			leaf := createHierarchyTopic(t, f, roadmap.ID, "Leaf", nil)
			destination = updateStatus(t, f, destination.ID, status)
			leaf = updateStatus(t, f, leaf.ID, "already_known")
			moved := moveTestTopic(t, f, leaf.ID, &destination.ID)
			converted := hierarchyTopic(t, f, destination.ID)
			if moved.Status == nil || *moved.Status != "already_known" || moved.Progress != 100 || converted.Status != nil || converted.Progress != 100 || !converted.UpdatedAt.After(destination.UpdatedAt) {
				t.Fatal("moving a leaf under any leaf status must convert only the destination")
			}
			moved = moveTestTopic(t, f, leaf.ID, nil)
			restored := hierarchyTopic(t, f, destination.ID)
			if moved.Status == nil || *moved.Status != "already_known" || restored.Status == nil || *restored.Status != "not_started" || restored.Progress != 0 || !restored.UpdatedAt.After(converted.UpdatedAt) {
				t.Fatal("moving the last child to the root must restore its former parent")
			}
		})
	}
}

func TestTopicMoveValidationAndOwnership(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Target"}`, http.StatusCreated))
	other := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Other"}`, http.StatusCreated))
	foreign := readRoadmap(t, f.request(t, f.otherToken, http.MethodPost, "/roadmaps", `{"title":"Private"}`, http.StatusCreated))
	root := createHierarchyTopic(t, f, roadmap.ID, "Root", nil)
	middle := createHierarchyTopic(t, f, roadmap.ID, "Middle", &root.ID)
	leaf := createHierarchyTopic(t, f, roadmap.ID, "Leaf", &middle.ID)
	otherRoot := createHierarchyTopic(t, f, roadmap.ID, "Other root", nil)
	otherMiddle := createHierarchyTopic(t, f, roadmap.ID, "Other middle", &otherRoot.ID)
	otherLeaf := createHierarchyTopic(t, f, roadmap.ID, "Other leaf", &otherMiddle.ID)
	free := createHierarchyTopic(t, f, roadmap.ID, "Free", nil)
	otherTopic := createHierarchyTopic(t, f, other.ID, "Different roadmap", nil)
	foreignTopicPath := "/roadmaps/" + foreign.ID.String() + "/topics"
	foreignTopic := readTopic(t, f.request(t, f.otherToken, http.MethodPost, foreignTopicPath, `{"title":"Private topic"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String() + "/topics"
	before := hierarchyRoadmap(t, f, roadmap.ID)
	otherBefore := hierarchyRoadmap(t, f, other.ID)
	foreignBefore := readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK))
	snapshot := f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)
	otherSnapshot := f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+other.ID.String()+"/topics", "", http.StatusOK)
	foreignSnapshot := f.request(t, f.otherToken, http.MethodGet, foreignTopicPath, "", http.StatusOK)
	for _, body := range []string{`{}`, `null`, `[]`, `{"parent_id":false}`, `{"parent_id":17}`, `{"parent_id":"invalid"}`, `{"parent_id":null,"title":"ignored"}`, `{"status":null}`, `{"parent_id":`} {
		f.request(t, f.ownerToken, http.MethodPost, movePath(free.ID), body, http.StatusBadRequest)
	}
	f.request(t, f.ownerToken, http.MethodPost, "/topics/invalid/move", `{"parent_id":null}`, http.StatusBadRequest)
	missing := uuid.New()
	for _, tc := range []struct {
		source, dest uuid.UUID
		status       int
		code         string
	}{
		{root.ID, root.ID, 409, "HIERARCHY_CYCLE"},
		{root.ID, middle.ID, 409, "HIERARCHY_CYCLE"},
		{root.ID, leaf.ID, 409, "HIERARCHY_CYCLE"},
		{free.ID, otherLeaf.ID, 409, "HIERARCHY_DEPTH_EXCEEDED"},
		{middle.ID, otherMiddle.ID, 409, "HIERARCHY_DEPTH_EXCEEDED"},
		{root.ID, free.ID, 409, "HIERARCHY_DEPTH_EXCEEDED"},
		{free.ID, otherTopic.ID, 409, "ROADMAP_MISMATCH"},
		{foreignTopic.ID, free.ID, 404, "NOT_FOUND"},
		{free.ID, foreignTopic.ID, 404, "NOT_FOUND"},
		{free.ID, missing, 404, "NOT_FOUND"},
		{missing, free.ID, 404, "NOT_FOUND"},
	} {
		f.request(t, f.ownerToken, http.MethodPost, movePath(tc.source), moveBody(t, &tc.dest), tc.status, tc.code)
	}
	f.request(t, f.otherToken, http.MethodPost, movePath(free.ID), `{"parent_id":null}`, http.StatusNotFound)
	f.request(t, "", http.MethodPost, movePath(free.ID), `{"parent_id":null}`, http.StatusUnauthorized)
	request := httptest.NewRequest(http.MethodPost, "/api/v1"+movePath(free.ID), strings.NewReader(`{"parent_id":null}`))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: "access_token", Value: f.ownerToken})
	response, err := f.app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusForbidden {
		t.Fatal("move endpoint must require a trusted Origin")
	}
	if !bytes.Equal(snapshot, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("rejected movement changed hierarchy, status, progress or activity")
	}
	if !bytes.Equal(otherSnapshot, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+other.ID.String()+"/topics", "", http.StatusOK)) || !hierarchyRoadmap(t, f, other.ID).UpdatedAt.Equal(otherBefore.UpdatedAt) {
		t.Fatal("cross-roadmap move changed destination roadmap")
	}
	if !bytes.Equal(foreignSnapshot, f.request(t, f.otherToken, http.MethodGet, foreignTopicPath, "", http.StatusOK)) || !readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK)).UpdatedAt.Equal(foreignBefore.UpdatedAt) {
		t.Fatal("cross-user move changed private roadmap")
	}
}

func TestTopicMoveDependencyRestrictionsAndNoOp(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Move restrictions"}`, http.StatusCreated))
	parent := createHierarchyTopic(t, f, roadmap.ID, "Parent", nil)
	a := createHierarchyTopic(t, f, roadmap.ID, "A", &parent.ID)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", &parent.ID)
	r1 := createHierarchyTopic(t, f, roadmap.ID, "Root 1", nil)
	r2 := createHierarchyTopic(t, f, roadmap.ID, "Root 2", nil)
	edge := createDependency(t, f, roadmap.ID, a.ID, b.ID)
	rootEdge := createDependency(t, f, roadmap.ID, r1.ID, r2.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	path := "/roadmaps/" + roadmap.ID.String() + "/topics"
	beforeTopics := f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)
	for _, topic := range []topicJSON{a, b} {
		f.request(t, f.ownerToken, http.MethodPost, movePath(topic.ID), `{"parent_id":null}`, http.StatusConflict, "TOPIC_HAS_DEPENDENCIES")
		unchanged := f.request(t, f.ownerToken, http.MethodGet, "/topics/"+topic.ID.String(), "", http.StatusOK)
		if !bytes.Equal(unchanged, f.request(t, f.ownerToken, http.MethodPost, movePath(topic.ID), moveBody(t, &parent.ID), http.StatusOK)) {
			t.Fatal("same-parent move must return unchanged topic even when it has dependencies")
		}
	}
	f.request(t, f.ownerToken, http.MethodPost, movePath(r1.ID), moveBody(t, &parent.ID), http.StatusConflict, "TOPIC_HAS_DEPENDENCIES")
	rootBefore := f.request(t, f.ownerToken, http.MethodGet, "/topics/"+r1.ID.String(), "", http.StatusOK)
	if !bytes.Equal(rootBefore, f.request(t, f.ownerToken, http.MethodPost, movePath(r1.ID), `{"parent_id":null}`, http.StatusOK)) || !bytes.Equal(beforeTopics, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("root no-op and rejected moves must preserve all timestamps and data")
	}
	list := listTestDependencies(t, f, roadmap.ID)
	if len(list) != 2 || list[0] != edge || list[1] != rootEdge {
		t.Fatal("failed and no-op moves must preserve dependency relationships")
	}
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, b.ID), "", http.StatusNoContent)
	parentBefore := hierarchyTopic(t, f, parent.ID)
	moved := moveTestTopic(t, f, b.ID, nil)
	if !moved.Available || moved.Status == nil || *moved.Status != "not_started" || !hierarchyTopic(t, f, parent.ID).UpdatedAt.Equal(parentBefore.UpdatedAt) {
		t.Fatal("explicit dependency deletion should allow the move and preserve a nonempty former parent")
	}
	list = listTestDependencies(t, f, roadmap.ID)
	if len(list) != 1 || list[0] != rootEdge {
		t.Fatal("move after explicit edge removal must preserve unrelated dependencies")
	}
}

func TestTopicMoveRollback(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Move rollback"}`, http.StatusCreated))
	former := createHierarchyTopic(t, f, roadmap.ID, "Former", nil)
	child := createHierarchyTopic(t, f, roadmap.ID, "Child", &former.ID)
	destination := createHierarchyTopic(t, f, roadmap.ID, "Destination", nil)
	updateStatus(t, f, destination.ID, "completed")
	updateStatus(t, f, child.ID, "already_known")
	path := "/roadmaps/" + roadmap.ID.String() + "/topics"
	beforeTopics := f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// Force the final roadmap activity update to overflow after both status
	// transitions and the parent reference update have executed.
	var timestamp string
	if err := f.pool.QueryRow(ctx, `UPDATE roadmaps SET updated_at = '294276-12-31 23:59:59.999999+00'::timestamptz WHERE id = $1 RETURNING updated_at::text`, roadmap.ID).Scan(&timestamp); err != nil {
		t.Fatal(err)
	}
	service := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	_, err := service.MoveTopic(ctx, f.ownerID, child.ID, &destination.ID)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "22008" {
		t.Fatalf("expected timestamp overflow, got %v", err)
	}
	f.request(t, f.ownerToken, http.MethodPost, movePath(child.ID), moveBody(t, &destination.ID), http.StatusInternalServerError)
	var after string
	if err := f.pool.QueryRow(ctx, `SELECT updated_at::text FROM roadmaps WHERE id = $1`, roadmap.ID).Scan(&after); err != nil || after != timestamp || !bytes.Equal(beforeTopics, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) {
		t.Fatal("failed move must roll back parent changes, status transitions and activity")
	}
	if _, err := f.pool.Exec(ctx, `UPDATE roadmaps SET updated_at = $1 WHERE id = $2`, before.UpdatedAt, roadmap.ID); err != nil {
		t.Fatal(err)
	}
	moveTestTopic(t, f, child.ID, &destination.ID)
	if converted := hierarchyTopic(t, f, destination.ID); converted.Status != nil || converted.Progress != 100 {
		t.Fatal("successful retry has incorrect destination state")
	}
	if restored := hierarchyTopic(t, f, former.ID); restored.Status == nil || *restored.Status != "not_started" {
		t.Fatal("successful retry did not restore old parent's learning status")
	}
}

func TestConcurrentTopicMoves(t *testing.T) {
	for _, scenario := range []string{"opposing moves", "subtree depth"} {
		t.Run(scenario, func(t *testing.T) {
			f := newCRUDFixture(t)
			roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Concurrent moves"}`, http.StatusCreated))
			a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
			b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
			moves := [][2]uuid.UUID{{a.ID, b.ID}, {b.ID, a.ID}}
			wantErr := roadmapapp.ErrHierarchyCycle
			if scenario == "subtree depth" {
				c := createHierarchyTopic(t, f, roadmap.ID, "C", &b.ID)
				d := createHierarchyTopic(t, f, roadmap.ID, "D", nil)
				moves = [][2]uuid.UUID{{a.ID, c.ID}, {b.ID, d.ID}}
				wantErr = roadmapapp.ErrHierarchyDepthExceeded
			}
			service := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			start := make(chan struct{})
			results := make(chan error, 2)
			for _, move := range moves {
				go func(move [2]uuid.UUID) {
					<-start
					_, err := service.MoveTopic(ctx, f.ownerID, move[0], &move[1])
					results <- err
				}(move)
			}
			close(start)
			first, second := <-results, <-results
			if !((first == nil && errors.Is(second, wantErr)) || (second == nil && errors.Is(first, wantErr))) {
				t.Fatalf("concurrent moves = %v, %v; want one success and one %v", first, second, wantErr)
			}
			topics, err := service.GetTopics(ctx, f.ownerID, roadmap.ID)
			if err != nil {
				t.Fatal(err)
			}
			byID := make(map[uuid.UUID]*uuid.UUID)
			for _, topic := range topics {
				byID[topic.ID] = topic.ParentID
			}
			for _, topic := range topics {
				depth := 1
				for parent := topic.ParentID; parent != nil; parent = byID[*parent] {
					depth++
					if depth > 3 {
						t.Fatal("concurrent moves violated depth or created a cycle")
					}
					if _, exists := byID[*parent]; !exists {
						t.Fatal("concurrent move left orphaned topic")
					}
				}
			}
		})
	}
}

func TestConcurrentTopicMoveAndDependencyCreation(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Move and dependency race"}`, http.StatusCreated))
	a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
	destination := createHierarchyTopic(t, f, roadmap.ID, "Destination", nil)
	moveService := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	dependencyService := roadmapapp.NewDependencyService(roadmappostgres.NewDependencyRepository(f.pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	start := make(chan struct{})
	moveResult, dependencyResult := make(chan error, 1), make(chan error, 1)
	go func() {
		<-start
		_, err := moveService.MoveTopic(ctx, f.ownerID, a.ID, &destination.ID)
		moveResult <- err
	}()
	go func() {
		<-start
		_, err := dependencyService.CreateDependency(ctx, f.ownerID, roadmap.ID, a.ID, b.ID)
		dependencyResult <- err
	}()
	close(start)
	moveErr, dependencyErr := <-moveResult, <-dependencyResult
	after := hierarchyTopic(t, f, a.ID)
	edges := listTestDependencies(t, f, roadmap.ID)
	switch {
	case moveErr == nil && errors.Is(dependencyErr, roadmapapp.ErrDependencyNotSiblings):
		if after.ParentID == nil || *after.ParentID != destination.ID || len(edges) != 0 {
			t.Fatal("successful move must reject dependency between non-siblings")
		}
	case dependencyErr == nil && errors.Is(moveErr, roadmapapp.ErrTopicHasDependencies):
		if after.ParentID != nil || len(edges) != 1 || edges[0].PrerequisiteID != a.ID || edges[0].DependentID != b.ID {
			t.Fatal("successful dependency must prevent move and preserve edge")
		}
	default:
		t.Fatalf("concurrent move and dependency = %v, %v", moveErr, dependencyErr)
	}
}
