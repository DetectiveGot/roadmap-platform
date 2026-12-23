package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"uuid"

	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	roadmapdomain "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5/pgconn"
)

type progressJSON struct {
	TotalLeafTopics     int     `json:"total_leaf_topics"`
	CompletedLeafTopics int     `json:"completed_leaf_topics"`
	Progress            float64 `json:"progress"`
}

type unmetPrerequisiteJSON struct {
	ID     uuid.UUID `json:"id"`
	Title  string    `json:"title"`
	Status *string   `json:"status"`
}

type availabilityJSON struct {
	Available          bool                    `json:"available"`
	UnmetPrerequisites []unmetPrerequisiteJSON `json:"unmet_prerequisites"`
}

func checkProgress(t *testing.T, f crudFixture, path string, total, completed int) {
	t.Helper()
	data := f.request(t, f.ownerToken, http.MethodGet, path+"/progress", "", http.StatusOK)
	progress := decodeResource[progressJSON](t, data, "total_leaf_topics", "completed_leaf_topics", "progress")
	want := 0.0
	if total != 0 {
		want = float64(completed) * 100 / float64(total)
	}
	if progress.TotalLeafTopics != total || progress.CompletedLeafTopics != completed || math.Abs(progress.Progress-want) > 1e-9 {
		t.Fatalf("%s progress = %+v, want %d/%d (%f%%)", path, progress, completed, total, want)
	}
}

func updateStatus(t *testing.T, f crudFixture, topicID uuid.UUID, status string) topicJSON {
	t.Helper()
	data := f.request(t, f.ownerToken, http.MethodPatch, "/topics/"+topicID.String()+"/status", `{"status":"`+status+`"}`, http.StatusOK)
	topic := readTopic(t, data)
	wantProgress := 0.0
	if status == "completed" || status == "already_known" {
		wantProgress = 100
	}
	if topic.ID != topicID || topic.Status == nil || *topic.Status != status || topic.Progress != wantProgress {
		t.Fatal("status update response has incorrect leaf status or progress")
	}
	return topic
}

func checkAvailability(t *testing.T, f crudFixture, topicID uuid.UUID, wants ...uuid.UUID) availabilityJSON {
	t.Helper()
	path := "/topics/" + topicID.String()
	data := f.request(t, f.ownerToken, http.MethodGet, path+"/availability", "", http.StatusOK)
	availability := decodeResource[availabilityJSON](t, data, "available", "unmet_prerequisites")
	if availability.Available != (len(wants) == 0) || availability.UnmetPrerequisites == nil || len(availability.UnmetPrerequisites) != len(wants) {
		t.Fatalf("unexpected availability for %s: %+v, want %v", topicID, availability, wants)
	}
	want := make(map[uuid.UUID]bool, len(wants))
	for _, id := range wants {
		want[id] = true
	}
	for _, unmet := range availability.UnmetPrerequisites {
		if !want[unmet.ID] || unmet.Title == "" {
			t.Fatal("unexpected or duplicate unmet prerequisite")
		}
		delete(want, unmet.ID)
	}
	var object struct {
		Unmet []json.RawMessage `json:"unmet_prerequisites"`
	}
	if err := json.Unmarshal(data, &object); err != nil {
		t.Fatal(err)
	}
	for _, unmet := range object.Unmet {
		decodeResource[unmetPrerequisiteJSON](t, unmet, "id", "title", "status")
	}
	if hierarchyTopic(t, f, topicID).Available != availability.Available {
		t.Fatal("topic and availability endpoint disagree")
	}
	return availability
}

func TestLearningProgressAndStatusUpdates(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Learning progress"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String()
	if roadmap.Progress != 0 || string(f.request(t, f.ownerToken, http.MethodGet, path+"/available-topics", "", http.StatusOK)) != "[]" {
		t.Fatal("new roadmap must have zero progress and an empty available-topic array")
	}
	checkProgress(t, f, path, 0, 0)
	root := createHierarchyTopic(t, f, roadmap.ID, "Root", nil)
	branch := createHierarchyTopic(t, f, roadmap.ID, "Branch", &root.ID)
	a := createHierarchyTopic(t, f, roadmap.ID, "Completed", &branch.ID)
	b := createHierarchyTopic(t, f, roadmap.ID, "Known", &branch.ID)
	c := createHierarchyTopic(t, f, roadmap.ID, "Skipped", &root.ID)
	d := createHierarchyTopic(t, f, roadmap.ID, "Working", nil)
	e := createHierarchyTopic(t, f, roadmap.ID, "Not started", nil)
	if !a.Available || a.Progress != 0 {
		t.Fatal("new independent leaf must be available with zero progress")
	}
	before := hierarchyRoadmap(t, f, roadmap.ID)
	parentBefore := hierarchyTopic(t, f, root.ID)
	changed := updateStatus(t, f, a.ID, "completed")
	after := hierarchyRoadmap(t, f, roadmap.ID)
	if !changed.UpdatedAt.After(a.UpdatedAt) || !after.UpdatedAt.After(before.UpdatedAt) || after.UpdatedAt.Before(changed.UpdatedAt) || !hierarchyTopic(t, f, root.ID).UpdatedAt.Equal(parentBefore.UpdatedAt) {
		t.Fatal("status update must advance leaf and roadmap timestamps only")
	}
	updateStatus(t, f, b.ID, "already_known")
	updateStatus(t, f, c.ID, "skipped")
	updateStatus(t, f, d.ID, "in_progress")
	updateStatus(t, f, e.ID, "not_started")
	checkProgress(t, f, path, 5, 2)
	checkProgress(t, f, "/topics/"+root.ID.String(), 3, 2)
	checkProgress(t, f, "/topics/"+branch.ID.String(), 2, 2)
	checkProgress(t, f, "/topics/"+c.ID.String(), 1, 0)
	if hierarchyRoadmap(t, f, roadmap.ID).Progress != 40 || math.Abs(hierarchyTopic(t, f, root.ID).Progress-200.0/3) > 1e-9 || hierarchyTopic(t, f, branch.ID).Status != nil {
		t.Fatal("resource progress fields disagree with dedicated endpoints")
	}
	before = hierarchyRoadmap(t, f, roadmap.ID)
	unchanged := updateStatus(t, f, a.ID, "completed")
	if !unchanged.UpdatedAt.Equal(changed.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("repeated status must be a no-op")
	}
	f.request(t, f.ownerToken, http.MethodPatch, "/topics/"+branch.ID.String()+"/status", `{"status":"completed"}`, http.StatusConflict, "TOPIC_NOT_LEAF")
	for _, body := range []string{`{}`, `null`, `[]`, `{"status":null}`, `{"status":false}`, `{"status":"unknown"}`, `{"status":"Completed"}`, `{"status":"skipped","title":"not allowed"}`} {
		f.request(t, f.ownerToken, http.MethodPatch, "/topics/"+a.ID.String()+"/status", body, http.StatusBadRequest)
	}
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) || hierarchyTopic(t, f, branch.ID).Status != nil {
		t.Fatal("rejected status updates changed activity or parent status")
	}
	updateStatus(t, f, a.ID, "not_started")
	checkProgress(t, f, path, 5, 1)
	checkProgress(t, f, "/topics/"+root.ID.String(), 3, 1)
	updateStatus(t, f, a.ID, "already_known")
	checkProgress(t, f, path, 5, 2)
	// Topic and roadmap metadata responses must preserve the calculated fields.
	patched := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, "/topics/"+a.ID.String(), `{"description":"Updated"}`, http.StatusOK))
	patchedRoadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"title":"Updated progress"}`, http.StatusOK))
	if patched.Progress != 100 || !patched.Available || patchedRoadmap.Progress != 40 {
		t.Fatal("metadata responses did not include current derived values")
	}
	topicList := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path+"/topics", "", http.StatusOK))
	if len(topicList) != 7 || topicList[0].ID != root.ID || math.Abs(topicList[0].Progress-200.0/3) > 1e-9 || topicList[1].ID != branch.ID || topicList[1].Progress != 100 || !topicList[1].Available {
		t.Fatal("topic collection must include derived progress and availability")
	}
	otherRoadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Other progress"}`, http.StatusCreated))
	otherLeaf := createHierarchyTopic(t, f, otherRoadmap.ID, "Independent leaf", nil)
	updateStatus(t, f, otherLeaf.ID, "completed")
	list := decodeResource[[]roadmapJSON](t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK))
	if len(list) != 2 || list[0].ID != otherRoadmap.ID || list[0].Progress != 100 || list[1].ID != roadmap.ID || list[1].Progress != 40 {
		t.Fatal("roadmap collection must calculate each roadmap's progress independently and preserve activity ordering")
	}
	// A completed leaf becomes a parent on its first child, then returns to Not Started on last-child deletion.
	updateStatus(t, f, d.ID, "completed")
	checkProgress(t, f, path, 5, 3)
	child := createHierarchyTopic(t, f, roadmap.ID, "New child", &d.ID)
	if parent := hierarchyTopic(t, f, d.ID); parent.Status != nil || parent.Progress != 0 {
		t.Fatal("new child did not convert a completed leaf to a derived parent")
	}
	checkProgress(t, f, path, 5, 2)
	updateStatus(t, f, child.ID, "completed")
	checkProgress(t, f, path, 5, 3)
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+child.ID.String(), "", http.StatusNoContent)
	if restored := hierarchyTopic(t, f, d.ID); restored.Status == nil || *restored.Status != "not_started" || restored.Progress != 0 {
		t.Fatal("last child deletion must restore Not Started and recompute progress")
	}
	checkProgress(t, f, path, 5, 2)
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+branch.ID.String(), "", http.StatusNoContent)
	checkProgress(t, f, path, 3, 0)
}

func TestLearningAvailabilityAndPrerequisiteReversal(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Prerequisites"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String()
	a := createHierarchyTopic(t, f, roadmap.ID, "Upstream", nil)
	p := createHierarchyTopic(t, f, roadmap.ID, "Parent prerequisite", nil)
	p1 := createHierarchyTopic(t, f, roadmap.ID, "P1", &p.ID)
	p2 := createHierarchyTopic(t, f, roadmap.ID, "P2", &p.ID)
	d := createHierarchyTopic(t, f, roadmap.ID, "Other prerequisite", nil)
	q := createHierarchyTopic(t, f, roadmap.ID, "Dependent parent", nil)
	q1 := createHierarchyTopic(t, f, roadmap.ID, "Q1", &q.ID)
	q2 := createHierarchyTopic(t, f, roadmap.ID, "Q2", &q.ID)
	createDependency(t, f, roadmap.ID, a.ID, p.ID)
	createDependency(t, f, roadmap.ID, p.ID, q.ID)
	createDependency(t, f, roadmap.ID, d.ID, q.ID)
	createDependency(t, f, roadmap.ID, q1.ID, q2.ID)
	q21 := createHierarchyTopic(t, f, roadmap.ID, "Q21", &q2.ID)
	if q21.Available {
		t.Fatal("new grandchild should inherit unmet ancestor prerequisites")
	}
	availability := checkAvailability(t, f, q21.ID, a.ID, p.ID, d.ID, q1.ID)
	for _, unmet := range availability.UnmetPrerequisites {
		if unmet.ID == p.ID && (unmet.Status != nil || unmet.Title != p.Title) {
			t.Fatal("unmet parent prerequisite should have null status and its own title")
		}
	}
	checkAvailability(t, f, q.ID, a.ID, p.ID, d.ID)
	checkAvailability(t, f, p1.ID, a.ID)
	if updateStatus(t, f, q1.ID, "completed").Available {
		t.Fatal("blocked topic must remain editable and blocked until prerequisites are met")
	}
	updateStatus(t, f, p1.ID, "completed")
	updateStatus(t, f, p2.ID, "skipped")
	checkProgress(t, f, "/topics/"+p.ID.String(), 2, 1)
	// P is now satisfied, but the upstream unmet A must still block Q and its descendants.
	checkAvailability(t, f, q21.ID, a.ID, d.ID)
	createDependency(t, f, roadmap.ID, a.ID, q.ID)
	checkAvailability(t, f, q21.ID, a.ID, d.ID)
	updateStatus(t, f, a.ID, "skipped")
	checkAvailability(t, f, q21.ID, d.ID)
	updateStatus(t, f, d.ID, "already_known")
	checkAvailability(t, f, q21.ID)
	available := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path+"/available-topics", "", http.StatusOK))
	if len(available) != 9 {
		t.Fatal("all nine topics, including parents and completed leaves, should be available")
	}
	for _, topic := range available {
		if !topic.Available {
			t.Fatal("available list includes a blocked topic")
		}
	}
	// Creating a new incomplete descendant of a previously satisfied prerequisite blocks its dependents again.
	p3 := createHierarchyTopic(t, f, roadmap.ID, "P3", &p.ID)
	checkAvailability(t, f, q21.ID, p.ID)
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+p3.ID.String(), "", http.StatusNoContent)
	checkAvailability(t, f, q21.ID)
	updateStatus(t, f, p2.ID, "in_progress")
	updateStatus(t, f, q1.ID, "not_started")
	updateStatus(t, f, a.ID, "not_started")
	checkAvailability(t, f, q21.ID, a.ID, p.ID, q1.ID)
	available = decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path+"/available-topics", "", http.StatusOK))
	for _, topic := range available {
		if topic.ID == q21.ID {
			t.Fatal("status reversal left blocked descendant in available list")
		}
	}
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, p.ID, q.ID), "", http.StatusNoContent)
	checkAvailability(t, f, q21.ID, a.ID, q1.ID)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, q.ID), "", http.StatusNoContent)
	checkAvailability(t, f, q21.ID, q1.ID)
	updateStatus(t, f, q1.ID, "skipped")
	checkAvailability(t, f, q21.ID)
}

func TestLearningProgressOwnership(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Private progress"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Private topic", nil)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	missing := uuid.New().String()
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodPatch, "/topics/" + topic.ID.String() + "/status", `{"status":"completed"}`},
		{http.MethodGet, "/topics/" + topic.ID.String() + "/progress", ""},
		{http.MethodGet, "/topics/" + topic.ID.String() + "/availability", ""},
		{http.MethodGet, "/roadmaps/" + roadmap.ID.String() + "/progress", ""},
		{http.MethodGet, "/roadmaps/" + roadmap.ID.String() + "/available-topics", ""},
	} {
		f.request(t, f.otherToken, tc.method, tc.path, tc.body, http.StatusNotFound)
		f.request(t, "", tc.method, tc.path, tc.body, http.StatusUnauthorized)
		missingPath := strings.Replace(strings.Replace(tc.path, topic.ID.String(), missing, 1), roadmap.ID.String(), missing, 1)
		f.request(t, f.ownerToken, tc.method, missingPath, tc.body, http.StatusNotFound)
	}
	request := httptest.NewRequest(http.MethodPatch, "/api/v1/topics/"+topic.ID.String()+"/status", strings.NewReader(`{"status":"completed"}`))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: "access_token", Value: f.ownerToken})
	response, err := f.app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusForbidden {
		t.Fatal("status mutation must require trusted Origin")
	}
	if after := hierarchyTopic(t, f, topic.ID); after.Status == nil || *after.Status != "not_started" || !after.UpdatedAt.Equal(topic.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("unauthorized status update changed private learning data")
	}
}

func TestConcurrentStatusUpdateAndFirstChildCreation(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Status race"}`, http.StatusCreated))
	parent := createHierarchyTopic(t, f, roadmap.ID, "Parent", nil)
	service := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	start := make(chan struct{})
	statusResult, childResult := make(chan error, 1), make(chan error, 1)
	go func() {
		<-start
		_, err := service.UpdateLearningStatus(ctx, f.ownerID, parent.ID, roadmapdomain.Completed)
		statusResult <- err
	}()
	go func() {
		<-start
		_, err := service.CreateTopic(ctx, f.ownerID, roadmap.ID, "Child", nil, &parent.ID)
		childResult <- err
	}()
	close(start)
	statusErr, childErr := <-statusResult, <-childResult
	if childErr != nil || (statusErr != nil && !errors.Is(statusErr, roadmapapp.ErrTopicNotLeaf)) {
		t.Fatalf("concurrent status and child creation = %v, %v", statusErr, childErr)
	}
	if result := hierarchyTopic(t, f, parent.ID); result.Status != nil || result.Progress != 0 {
		t.Fatal("concurrent first-child creation must leave a derived parent with null status")
	}
	checkProgress(t, f, "/roadmaps/"+roadmap.ID.String(), 1, 0)
}

func TestLearningStatusMutationRollback(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Status rollback"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Leaf", nil)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// The next activity update will overflow PostgreSQL's timestamp range after
	// the status mutation. This exercises rollback without a schema change.
	var timestamp string
	if err := f.pool.QueryRow(ctx, `UPDATE roadmaps SET updated_at = '294276-12-31 23:59:59.999999+00'::timestamptz WHERE id = $1 RETURNING updated_at::text`, roadmap.ID).Scan(&timestamp); err != nil {
		t.Fatal(err)
	}
	service := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	_, err := service.UpdateLearningStatus(ctx, f.ownerID, topic.ID, roadmapdomain.Completed)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "22008" {
		t.Fatalf("expected timestamp overflow, got %v", err)
	}
	var after string
	if err := f.pool.QueryRow(ctx, `SELECT updated_at::text FROM roadmaps WHERE id = $1`, roadmap.ID).Scan(&after); err != nil || after != timestamp {
		t.Fatal("failed status mutation changed roadmap activity")
	}
	if result := hierarchyTopic(t, f, topic.ID); result.Status == nil || *result.Status != "not_started" || result.Progress != 0 || !result.UpdatedAt.Equal(topic.UpdatedAt) {
		t.Fatal("failed status mutation did not roll back stored status and derived progress")
	}
	if _, err := f.pool.Exec(ctx, `UPDATE roadmaps SET updated_at = $1 WHERE id = $2`, before.UpdatedAt, roadmap.ID); err != nil {
		t.Fatal(err)
	}
	updateStatus(t, f, topic.ID, "completed")
	checkProgress(t, f, "/roadmaps/"+roadmap.ID.String(), 1, 1)
}
