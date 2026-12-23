package postgres

import (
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
	roadmapdomain "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5/pgconn"
)

type dependencyJSON struct {
	PrerequisiteID uuid.UUID `json:"prerequisite_id"`
	DependentID    uuid.UUID `json:"dependent_id"`
	CreatedAt      time.Time `json:"created_at"`
}

func dependencyBody(t *testing.T, prerequisite, dependent uuid.UUID) string {
	t.Helper()
	body, err := json.Marshal(map[string]uuid.UUID{"prerequisite_id": prerequisite, "dependent_id": dependent})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func dependencyPath(roadmapID uuid.UUID) string {
	return "/roadmaps/" + roadmapID.String() + "/dependencies"
}

func dependencyEdgePath(roadmapID, prerequisite, dependent uuid.UUID) string {
	return dependencyPath(roadmapID) + "/" + prerequisite.String() + "/" + dependent.String()
}

func createDependency(t *testing.T, f crudFixture, roadmapID, prerequisite, dependent uuid.UUID) dependencyJSON {
	t.Helper()
	data := f.request(t, f.ownerToken, http.MethodPost, dependencyPath(roadmapID), dependencyBody(t, prerequisite, dependent), http.StatusCreated)
	edge := decodeResource[dependencyJSON](t, data, "prerequisite_id", "dependent_id", "created_at")
	if edge.PrerequisiteID != prerequisite || edge.DependentID != dependent || edge.CreatedAt.IsZero() {
		t.Fatal("created dependency does not match the requested edge")
	}
	return edge
}

func listTestDependencies(t *testing.T, f crudFixture, roadmapID uuid.UUID) []dependencyJSON {
	t.Helper()
	data := f.request(t, f.ownerToken, http.MethodGet, dependencyPath(roadmapID), "", http.StatusOK)
	return decodeResource[[]dependencyJSON](t, data)
}

func TestDependencyCRUDAndActivity(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Dependencies"}`, http.StatusCreated))
	path := dependencyPath(roadmap.ID)
	if string(f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) != "[]" {
		t.Fatal("empty dependencies must be an array")
	}
	a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
	c := createHierarchyTopic(t, f, roadmap.ID, "C", nil)
	childA := createHierarchyTopic(t, f, roadmap.ID, "Child A", &a.ID)
	childB := createHierarchyTopic(t, f, roadmap.ID, "Child B", &a.ID)
	parentBefore := hierarchyTopic(t, f, a.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	first := createDependency(t, f, roadmap.ID, a.ID, c.ID)
	after := hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) || after.UpdatedAt.Before(first.CreatedAt) {
		t.Fatal("dependency creation must advance roadmap activity")
	}
	second := createDependency(t, f, roadmap.ID, b.ID, c.ID)
	nested := createDependency(t, f, roadmap.ID, childA.ID, childB.ID)
	list := listTestDependencies(t, f, roadmap.ID)
	if len(list) != 3 || list[0] != first || list[1] != second || list[2] != nested {
		t.Fatal("dependency list must return all top-level and nested edges with original timestamps")
	}
	if parent := hierarchyTopic(t, f, a.ID); parent.Status != nil || !parent.UpdatedAt.Equal(parentBefore.UpdatedAt) || !hierarchyTopic(t, f, c.ID).UpdatedAt.Equal(c.UpdatedAt) || !hierarchyTopic(t, f, childA.ID).UpdatedAt.Equal(childA.UpdatedAt) {
		t.Fatal("dependency creation must preserve topic status and timestamps")
	}
	before = hierarchyRoadmap(t, f, roadmap.ID)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, c.ID, a.ID), "", http.StatusNotFound)
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("missing reversed dependency must not record activity")
	}
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, c.ID), "", http.StatusNoContent)
	after = hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) || !hierarchyTopic(t, f, a.ID).UpdatedAt.Equal(parentBefore.UpdatedAt) {
		t.Fatal("deletion must advance roadmap activity only")
	}
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, c.ID), "", http.StatusNotFound)
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(after.UpdatedAt) {
		t.Fatal("missing dependency deletion changed roadmap activity")
	}
	list = listTestDependencies(t, f, roadmap.ID)
	if len(list) != 2 || list[0] != second || list[1] != nested {
		t.Fatal("deletion must remove exactly the requested directed edge")
	}
	// The existing topic deletion cascade also removes edges touching descendants.
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+a.ID.String(), "", http.StatusNoContent)
	list = listTestDependencies(t, f, roadmap.ID)
	if len(list) != 1 || list[0] != second {
		t.Fatal("deleting the parent must cascade its descendant dependency")
	}
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+c.ID.String(), "", http.StatusNoContent)
	if len(listTestDependencies(t, f, roadmap.ID)) != 0 {
		t.Fatal("deleting a dependent topic must remove its edge")
	}
}

func TestDependencyValidationAndOwnership(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Target"}`, http.StatusCreated))
	other := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Other"}`, http.StatusCreated))
	foreign := readRoadmap(t, f.request(t, f.otherToken, http.MethodPost, "/roadmaps", `{"title":"Private"}`, http.StatusCreated))
	a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
	childA := createHierarchyTopic(t, f, roadmap.ID, "Child A", &a.ID)
	childB := createHierarchyTopic(t, f, roadmap.ID, "Child B", &b.ID)
	otherA := createHierarchyTopic(t, f, other.ID, "Other A", nil)
	otherB := createHierarchyTopic(t, f, other.ID, "Other B", nil)
	foreignTopicPath := "/roadmaps/" + foreign.ID.String() + "/topics"
	foreignA := readTopic(t, f.request(t, f.otherToken, http.MethodPost, foreignTopicPath, `{"title":"Private A"}`, http.StatusCreated))
	foreignB := readTopic(t, f.request(t, f.otherToken, http.MethodPost, foreignTopicPath, `{"title":"Private B"}`, http.StatusCreated))
	foreignEdge := dependencyBody(t, foreignA.ID, foreignB.ID)
	f.request(t, f.otherToken, http.MethodPost, dependencyPath(foreign.ID), foreignEdge, http.StatusCreated)
	createDependency(t, f, other.ID, otherA.ID, otherB.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	otherBefore := hierarchyRoadmap(t, f, other.ID)
	foreignBefore := readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK))
	path := dependencyPath(roadmap.ID)
	missing := uuid.New()
	validBody := dependencyBody(t, a.ID, b.ID)
	for _, body := range []string{
		`{}`, `null`, `[]`, `{"prerequisite_id":null,"dependent_id":"` + b.ID.String() + `"}`,
		`{"prerequisite_id":"` + a.ID.String() + `"}`, `{"prerequisite_id":false,"dependent_id":"` + b.ID.String() + `"}`,
		`{"prerequisite_id":"invalid","dependent_id":"` + b.ID.String() + `"}`,
		`{"prerequisite_id":"` + a.ID.String() + `","dependent_id":"invalid"}`,
		strings.TrimSuffix(validBody, "}") + `,"created_at":"2026-12-23T00:00:00Z"}`,
	} {
		f.request(t, f.ownerToken, http.MethodPost, path, body, http.StatusBadRequest)
	}
	f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/invalid/dependencies", "", http.StatusBadRequest)
	f.request(t, f.ownerToken, http.MethodPost, "/roadmaps/invalid/dependencies", validBody, http.StatusBadRequest)
	f.request(t, f.ownerToken, http.MethodDelete, path+"/invalid/"+b.ID.String(), "", http.StatusBadRequest)
	for _, tc := range []struct {
		p, d   uuid.UUID
		status int
		code   string
	}{
		{missing, b.ID, 404, "NOT_FOUND"},
		{a.ID, missing, 404, "NOT_FOUND"},
		{foreignA.ID, b.ID, 404, "NOT_FOUND"},
		{a.ID, foreignA.ID, 404, "NOT_FOUND"},
		{a.ID, a.ID, 409, "SELF_DEPENDENCY"},
		{a.ID, otherA.ID, 409, "ROADMAP_MISMATCH"},
		{otherA.ID, otherB.ID, 409, "ROADMAP_MISMATCH"},
		{a.ID, childA.ID, 409, "DEPENDENCY_NOT_SIBLINGS"},
		{childA.ID, a.ID, 409, "DEPENDENCY_NOT_SIBLINGS"},
		{childA.ID, childB.ID, 409, "DEPENDENCY_NOT_SIBLINGS"},
	} {
		f.request(t, f.ownerToken, http.MethodPost, path, dependencyBody(t, tc.p, tc.d), tc.status, tc.code)
	}
	for _, id := range []uuid.UUID{foreign.ID, missing} {
		f.request(t, f.ownerToken, http.MethodGet, dependencyPath(id), "", http.StatusNotFound)
		f.request(t, f.ownerToken, http.MethodPost, dependencyPath(id), validBody, http.StatusNotFound)
		f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(id, foreignA.ID, foreignB.ID), "", http.StatusNotFound)
	}
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, foreignA.ID, foreignB.ID), "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, otherA.ID, otherB.ID), "", http.StatusNotFound)
	f.request(t, f.otherToken, http.MethodGet, path, "", http.StatusNotFound)
	f.request(t, "", http.MethodGet, path, "", http.StatusUnauthorized)
	f.request(t, "", http.MethodPost, path, validBody, http.StatusUnauthorized)
	f.request(t, "", http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, b.ID), "", http.StatusUnauthorized)
	request := httptest.NewRequest(http.MethodPost, "/api/v1"+path, strings.NewReader(validBody))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: "access_token", Value: f.ownerToken})
	response, err := f.app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusForbidden {
		t.Fatal("dependency creation must require a trusted Origin")
	}
	if len(listTestDependencies(t, f, roadmap.ID)) != 0 || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) || !hierarchyRoadmap(t, f, other.ID).UpdatedAt.Equal(otherBefore.UpdatedAt) || len(listTestDependencies(t, f, other.ID)) != 1 {
		t.Fatal("rejected operations modified an owned roadmap or dependency")
	}
	foreignAfter := readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK))
	foreignEdges := decodeResource[[]dependencyJSON](t, f.request(t, f.otherToken, http.MethodGet, dependencyPath(foreign.ID), "", http.StatusOK))
	if !foreignAfter.UpdatedAt.Equal(foreignBefore.UpdatedAt) || len(foreignEdges) != 1 || foreignEdges[0].PrerequisiteID != foreignA.ID || foreignEdges[0].DependentID != foreignB.ID {
		t.Fatal("cross-user operations modified private dependencies")
	}
}

func TestDependencyCyclesAndDuplicates(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"DAG"}`, http.StatusCreated))
	a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
	c := createHierarchyTopic(t, f, roadmap.ID, "C", nil)
	createDependency(t, f, roadmap.ID, a.ID, b.ID)
	createDependency(t, f, roadmap.ID, b.ID, c.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	path := dependencyPath(roadmap.ID)
	f.request(t, f.ownerToken, http.MethodPost, path, dependencyBody(t, a.ID, b.ID), http.StatusConflict, "DEPENDENCY_ALREADY_EXISTS")
	f.request(t, f.ownerToken, http.MethodPost, path, dependencyBody(t, b.ID, a.ID), http.StatusConflict, "DEPENDENCY_CYCLE")
	f.request(t, f.ownerToken, http.MethodPost, path, dependencyBody(t, c.ID, a.ID), http.StatusConflict, "DEPENDENCY_CYCLE")
	if len(listTestDependencies(t, f, roadmap.ID)) != 2 || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("rejected cycle or duplicate changed graph or activity")
	}
	// A transitive edge is legal, and deleting paths can make a previously
	// conflicting reverse edge legal again.
	createDependency(t, f, roadmap.ID, a.ID, c.ID)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, c.ID), "", http.StatusNoContent)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, b.ID, c.ID), "", http.StatusNoContent)
	createDependency(t, f, roadmap.ID, c.ID, a.ID)
	if len(listTestDependencies(t, f, roadmap.ID)) != 2 {
		t.Fatal("dependency deletion did not enable a valid new edge")
	}
}

func TestConcurrentDependencyCreation(t *testing.T) {
	for _, scenario := range []string{"direct cycle", "indirect cycle", "duplicate"} {
		t.Run(scenario, func(t *testing.T) {
			f := newCRUDFixture(t)
			roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Concurrent"}`, http.StatusCreated))
			a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
			b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
			c := createHierarchyTopic(t, f, roadmap.ID, "C", nil)
			edges := [][2]uuid.UUID{{a.ID, b.ID}, {b.ID, a.ID}}
			wantErr, count := roadmapapp.ErrDependencyCycle, 1
			switch scenario {
			case "indirect cycle":
				createDependency(t, f, roadmap.ID, a.ID, b.ID)
				edges = [][2]uuid.UUID{{b.ID, c.ID}, {c.ID, a.ID}}
				count = 2
			case "duplicate":
				edges[1] = edges[0]
				wantErr = roadmapapp.ErrDependencyAlreadyExists
			}
			before := hierarchyRoadmap(t, f, roadmap.ID)
			service := roadmapapp.NewDependencyService(roadmappostgres.NewDependencyRepository(f.pool))
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			start := make(chan struct{})
			results := make(chan error, 2)
			for _, edge := range edges {
				go func(edge [2]uuid.UUID) {
					<-start
					_, err := service.CreateDependency(ctx, f.ownerID, roadmap.ID, edge[0], edge[1])
					results <- err
				}(edge)
			}
			close(start)
			first, second := <-results, <-results
			if !((first == nil && errors.Is(second, wantErr)) || (second == nil && errors.Is(first, wantErr))) {
				t.Fatalf("concurrent mutations = %v, %v; want one success and one %v", first, second, wantErr)
			}
			list, err := service.GetDependencies(ctx, f.ownerID, roadmap.ID)
			if err != nil || len(list) != count {
				t.Fatal("concurrent operations produced an incorrect number of edges")
			}
			for _, edge := range list {
				if roadmapdomain.DependencyReachable(list, edge.DependentID, edge.PrerequisiteID) {
					t.Fatal("concurrent operations introduced a directed cycle")
				}
			}
			if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.After(before.UpdatedAt) {
				t.Fatal("successful concurrent mutation did not record activity")
			}
		})
	}
}

func TestDependencyMutationRollback(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Rollback"}`, http.StatusCreated))
	a := createHierarchyTopic(t, f, roadmap.ID, "A", nil)
	b := createHierarchyTopic(t, f, roadmap.ID, "B", nil)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	repo := roadmappostgres.NewDependencyRepository(f.pool)
	// Force the activity update's +1 microsecond to overflow PostgreSQL's
	// timestamp range after the edge mutation, without changing the schema.
	forceActivityFailure := func() string {
		t.Helper()
		var timestamp string
		err := f.pool.QueryRow(ctx, `UPDATE roadmaps SET updated_at = '294276-12-31 23:59:59.999999+00'::timestamptz WHERE id = $1 RETURNING updated_at::text`, roadmap.ID).Scan(&timestamp)
		if err != nil {
			t.Fatal(err)
		}
		return timestamp
	}
	assertFailure := func(err error, timestamp string, count int) {
		t.Helper()
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "22008" {
			t.Fatalf("expected PostgreSQL timestamp overflow, got %v", err)
		}
		var after string
		if err := f.pool.QueryRow(ctx, `SELECT updated_at::text FROM roadmaps WHERE id = $1`, roadmap.ID).Scan(&after); err != nil || timestamp != after {
			t.Fatal("failed mutation changed the roadmap timestamp")
		}
		list, err := repo.GetDependencies(ctx, f.ownerID, roadmap.ID)
		if err != nil || len(list) != count {
			t.Fatal("failed mutation did not roll back the edge")
		}
	}
	restoreActivity := func(timestamp time.Time) {
		t.Helper()
		if _, err := f.pool.Exec(ctx, `UPDATE roadmaps SET updated_at = $1 WHERE id = $2`, timestamp, roadmap.ID); err != nil {
			t.Fatal(err)
		}
	}
	before := hierarchyRoadmap(t, f, roadmap.ID)
	timestamp := forceActivityFailure()
	_, err := repo.CreateDependency(ctx, f.ownerID, roadmap.ID, a.ID, b.ID)
	assertFailure(err, timestamp, 0)
	f.request(t, f.ownerToken, http.MethodPost, dependencyPath(roadmap.ID), dependencyBody(t, a.ID, b.ID), http.StatusInternalServerError)
	restoreActivity(before.UpdatedAt)
	createDependency(t, f, roadmap.ID, a.ID, b.ID)
	before = hierarchyRoadmap(t, f, roadmap.ID)
	timestamp = forceActivityFailure()
	err = repo.DeleteDependency(ctx, f.ownerID, roadmap.ID, a.ID, b.ID)
	assertFailure(err, timestamp, 1)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, b.ID), "", http.StatusInternalServerError)
	restoreActivity(before.UpdatedAt)
	f.request(t, f.ownerToken, http.MethodDelete, dependencyEdgePath(roadmap.ID, a.ID, b.ID), "", http.StatusNoContent)
	if len(listTestDependencies(t, f, roadmap.ID)) != 0 {
		t.Fatal("successful deletion retry did not remove the edge")
	}
}
