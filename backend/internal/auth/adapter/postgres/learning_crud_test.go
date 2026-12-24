package postgres

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"uuid"

	authhttp "github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/http"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	roadmaphttp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/http"
	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"
)

type crudFixture struct {
	app                    *fiber.App
	pool                   *pgxpool.Pool
	ownerID                uuid.UUID
	ownerToken, otherToken string
}

const crudOrigin = "http://localhost:3000"

func newCRUDFixture(t *testing.T) crudFixture {
	t.Helper()
	pool := setupTestDB(t)
	users := NewUserRepository(pool)
	owner, other := createTestUser(t, users), createTestUser(t, users)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	sessions := application.NewSessionService(NewAuthSessionRepository(pool), testAccessTokenManager(t), token.NewRefreshTokenManager())
	ownerCredentials, err := sessions.Create(ctx, owner.ID)
	if err != nil {
		t.Fatal(err)
	}
	otherCredentials, err := sessions.Create(ctx, other.ID)
	if err != nil {
		t.Fatal(err)
	}
	handler := authhttp.NewHandler(nil, sessions, application.NewService(users), authhttp.Config{
		FrontendURL: crudOrigin, FrontendOrigin: crudOrigin, CookieSameSite: "Lax",
	})
	app := fiber.New()
	app.Use(handler.CORS())
	api := app.Group("/api/v1", handler.CSRFProtection)
	roadmaphttp.RouteHandler(api,
		roadmaphttp.NewHandler(roadmapapp.NewRoadmapService(roadmappostgres.NewRoadmapRepository(pool))),
		roadmaphttp.NewTopicHandler(roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(pool))),
		roadmaphttp.NewDependencyHandler(roadmapapp.NewDependencyService(roadmappostgres.NewDependencyRepository(pool))),
		roadmaphttp.NewWorkspaceHandler(roadmapapp.NewWorkspaceService(roadmappostgres.NewWorkspaceRepository(pool))),
		handler.AuthMiddleware,
	)
	return crudFixture{app: app, pool: pool, ownerID: owner.ID, ownerToken: ownerCredentials.AccessToken, otherToken: otherCredentials.AccessToken}
}

func (f crudFixture) request(t *testing.T, token, method, path, body string, status int, errorCode ...string) []byte {
	t.Helper()
	req := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(body))
	req.Header.Set("Origin", crudOrigin)
	if method == http.MethodPost || method == http.MethodPatch || method == http.MethodPut {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.AddCookie(&http.Cookie{Name: "access_token", Value: token})
	}
	response, err := f.app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	data, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != status {
		t.Fatalf("%s %s returned %d, want %d: %s", method, path, response.StatusCode, status, data)
	}
	if status == http.StatusNoContent && len(data) != 0 {
		t.Fatal("204 response must be empty")
	}
	if status >= 400 {
		var problem struct{ Code, Message string }
		wantCode := map[int]string{400: "INVALID_REQUEST", 401: "UNAUTHORIZED", 403: "CSRF_REJECTED", 404: "NOT_FOUND", 500: "INTERNAL_ERROR"}[status]
		if len(errorCode) > 0 {
			wantCode = errorCode[0]
		}
		if err := json.Unmarshal(data, &problem); err != nil || problem.Code != wantCode || problem.Message == "" {
			t.Fatalf("expected structured %s error", wantCode)
		}
	}
	return data
}

type roadmapJSON struct {
	ID          uuid.UUID `json:"id"`
	Title       string    `json:"title"`
	Description *string   `json:"description"`
	Progress    float64   `json:"progress"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type topicJSON struct {
	ID          uuid.UUID  `json:"id"`
	RoadmapID   uuid.UUID  `json:"roadmap_id"`
	ParentID    *uuid.UUID `json:"parent_id"`
	Title       string     `json:"title"`
	Description *string    `json:"description"`
	Status      *string    `json:"status"`
	Progress    float64    `json:"progress"`
	Available   bool       `json:"available"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

func decodeResource[T any](t *testing.T, data []byte, fields ...string) T {
	t.Helper()
	if len(fields) != 0 {
		var object map[string]json.RawMessage
		if err := json.Unmarshal(data, &object); err != nil || len(object) != len(fields) {
			t.Fatal("unexpected response object fields")
		}
		for _, field := range fields {
			if _, ok := object[field]; !ok {
				t.Fatalf("missing response property %s", field)
			}
		}
	}
	var result T
	if err := json.Unmarshal(data, &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func readRoadmap(t *testing.T, data []byte) roadmapJSON {
	t.Helper()
	return decodeResource[roadmapJSON](t, data, "id", "title", "description", "progress", "created_at", "updated_at")
}

func readTopic(t *testing.T, data []byte) topicJSON {
	t.Helper()
	return decodeResource[topicJSON](t, data, "id", "roadmap_id", "parent_id", "title", "description", "status", "progress", "available", "created_at", "updated_at")
}

func TestRoadmapCRUDContract(t *testing.T) {
	f := newCRUDFixture(t)
	if string(f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK)) != "[]" {
		t.Fatal("empty roadmap list must be []")
	}
	f.request(t, f.otherToken, http.MethodPost, "/roadmaps", `{"title":"Other roadmap"}`, http.StatusCreated)
	created := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"  Roadmap A  ","description":"Original"}`, http.StatusCreated))
	if created.ID == uuid.Nil() || created.Title != "Roadmap A" || created.Description == nil || *created.Description != "Original" || created.CreatedAt.IsZero() || !created.CreatedAt.Equal(created.UpdatedAt) {
		t.Fatal("invalid newly created roadmap")
	}
	path := "/roadmaps/" + created.ID.String()
	second := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Roadmap B"}`, http.StatusCreated))
	if second.Description != nil {
		t.Fatal("omitted description must be null")
	}
	list := decodeResource[[]roadmapJSON](t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK))
	if len(list) != 2 || list[0].ID != second.ID || list[1].ID != created.ID {
		t.Fatal("roadmap list must contain the owner's roadmaps ordered by activity")
	}

	edited := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"description":"Edited"}`, http.StatusOK))
	if edited.Title != created.Title || edited.Description == nil || *edited.Description != "Edited" || !edited.UpdatedAt.After(created.UpdatedAt) || !edited.CreatedAt.Equal(created.CreatedAt) {
		t.Fatal("description-only PATCH lost data or activity")
	}
	list = decodeResource[[]roadmapJSON](t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK))
	if len(list) != 2 || list[0].ID != created.ID {
		t.Fatal("roadmap edit must reorder the activity list")
	}
	unchanged := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"title":" Roadmap A ","description":"Edited"}`, http.StatusOK))
	if !unchanged.UpdatedAt.Equal(edited.UpdatedAt) {
		t.Fatal("no-op roadmap update changed activity")
	}
	cleared := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"description":null}`, http.StatusOK))
	if cleared.Description != nil || cleared.Title != created.Title || !cleared.UpdatedAt.After(edited.UpdatedAt) {
		t.Fatal("explicit null did not clear the description")
	}
	nullNoop := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"description":null}`, http.StatusOK))
	if !nullNoop.UpdatedAt.Equal(cleared.UpdatedAt) {
		t.Fatal("clearing an already-null roadmap description is a no-op")
	}
	blank := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"description":""}`, http.StatusOK))
	if blank.Description == nil || *blank.Description != "" || !blank.UpdatedAt.After(cleared.UpdatedAt) {
		t.Fatal("empty description must differ from null")
	}
	renamed := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPatch, path, `{"title":"Renamed"}`, http.StatusOK))
	if renamed.Title != "Renamed" || renamed.Description == nil || *renamed.Description != "" || !renamed.UpdatedAt.After(blank.UpdatedAt) {
		t.Fatal("title-only PATCH lost the description or activity")
	}

	for _, body := range []string{`{}`, `null`, `[]`, `{"title":null}`, `{"title":5}`, `{"title":"  "}`, `{"title":"valid","description":false}`, `{"title":"valid","user_id":"ignored"}`, `{"Title":"wrong case"}`, `{"title":"\u0000"}`, `{"title":"valid"} {}`} {
		f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", body, http.StatusBadRequest)
	}
	for _, body := range []string{`{}`, `null`, `{"title":null}`, `{"title":"  "}`, `{"description":5}`, `{"description":"\u0000"}`, `{"user_id":"ignored"}`, `{"Title":"wrong case"}`, `{"title":"valid","progress":0}`} {
		f.request(t, f.ownerToken, http.MethodPatch, path, body, http.StatusBadRequest)
	}
	current := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if !current.UpdatedAt.Equal(renamed.UpdatedAt) || current.Title != renamed.Title {
		t.Fatal("invalid PATCH changed the persisted roadmap")
	}
	f.request(t, f.ownerToken, http.MethodDelete, path, "", http.StatusNoContent)
	f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodDelete, path, "", http.StatusNotFound)
}

func TestTopicCRUDAndRoadmapActivity(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Roadmap"}`, http.StatusCreated))
	roadmapPath := "/roadmaps/" + roadmap.ID.String()
	path := roadmapPath + "/topics"
	getRoadmap := func() roadmapJSON {
		return readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusOK))
	}
	if string(f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) != "[]" {
		t.Fatal("empty topic list must be []")
	}
	created := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, path, `{"title":" Topic A ","description":"Original"}`, http.StatusCreated))
	if created.ID == uuid.Nil() || created.Title != "Topic A" || created.RoadmapID != roadmap.ID || created.ParentID != nil || created.Status == nil || *created.Status != "not_started" || created.Description == nil || *created.Description != "Original" || !created.UpdatedAt.Equal(created.CreatedAt) {
		t.Fatal("invalid created leaf topic")
	}
	activity := getRoadmap()
	if !activity.UpdatedAt.After(roadmap.UpdatedAt) || activity.UpdatedAt.Before(created.UpdatedAt) {
		t.Fatal("topic creation did not advance roadmap activity")
	}
	second := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, path, `{"title":"Topic B","parent_id":null}`, http.StatusCreated))
	if second.ParentID != nil || second.Description != nil {
		t.Fatal("explicit null parent and omitted description must create a top-level topic")
	}
	activity = getRoadmap()
	list := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if len(list) != 2 || list[0].ID != created.ID || list[1].ID != second.ID {
		t.Fatal("topic list must be a flat creation-ordered array")
	}
	topicPath := "/topics/" + created.ID.String()
	edited := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"description":"Edited"}`, http.StatusOK))
	newActivity := getRoadmap()
	if edited.Title != created.Title || edited.Description == nil || *edited.Description != "Edited" || !edited.UpdatedAt.After(created.UpdatedAt) || !newActivity.UpdatedAt.After(activity.UpdatedAt) || newActivity.UpdatedAt.Before(edited.UpdatedAt) {
		t.Fatal("description-only topic PATCH lost data or activity")
	}
	noop := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"title":" Topic A ","description":"Edited"}`, http.StatusOK))
	if !noop.UpdatedAt.Equal(edited.UpdatedAt) || !getRoadmap().UpdatedAt.Equal(newActivity.UpdatedAt) {
		t.Fatal("no-op topic PATCH changed a timestamp")
	}
	renamed := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"title":"Renamed"}`, http.StatusOK))
	if renamed.Title != "Renamed" || renamed.Description == nil || *renamed.Description != "Edited" || !renamed.UpdatedAt.After(edited.UpdatedAt) || !renamed.CreatedAt.Equal(created.CreatedAt) {
		t.Fatal("title-only topic PATCH lost description or timestamp")
	}
	cleared := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"description":null}`, http.StatusOK))
	activity = getRoadmap()
	if cleared.Description != nil || cleared.Title != renamed.Title || !cleared.UpdatedAt.After(renamed.UpdatedAt) {
		t.Fatal("null did not clear topic description")
	}
	noop = readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"description":null}`, http.StatusOK))
	if !noop.UpdatedAt.Equal(cleared.UpdatedAt) || !getRoadmap().UpdatedAt.Equal(activity.UpdatedAt) {
		t.Fatal("clearing an already-null topic description changed activity")
	}
	blank := readTopic(t, f.request(t, f.ownerToken, http.MethodPatch, topicPath, `{"description":""}`, http.StatusOK))
	if blank.Description == nil || *blank.Description != "" || !blank.UpdatedAt.After(cleared.UpdatedAt) {
		t.Fatal("empty topic description must differ from null")
	}
	activity = getRoadmap()

	for _, body := range []string{`{}`, `{"title":null}`, `{"title":"  "}`, `{"title":"valid","description":false}`, `{"title":"valid","parent_id":"bad-id"}`, `{"title":"valid","status":"completed"}`, `{"title":"valid","roadmap_id":"ignored"}`} {
		f.request(t, f.ownerToken, http.MethodPost, path, body, http.StatusBadRequest)
	}
	for _, body := range []string{`{}`, `{"title":null}`, `{"parent_id":null}`, `{"status":"completed"}`, `{"description":true}`, `{"available":true}`} {
		f.request(t, f.ownerToken, http.MethodPatch, topicPath, body, http.StatusBadRequest)
	}
	if !getRoadmap().UpdatedAt.Equal(activity.UpdatedAt) {
		t.Fatal("rejected topic mutations changed roadmap activity")
	}
	current := readTopic(t, f.request(t, f.ownerToken, http.MethodGet, topicPath, "", http.StatusOK))
	if !current.UpdatedAt.Equal(blank.UpdatedAt) || current.Status == nil || *current.Status != "not_started" {
		t.Fatal("invalid mutation changed the topic")
	}
	f.request(t, f.ownerToken, http.MethodDelete, topicPath, "", http.StatusNoContent)
	deletedActivity := getRoadmap()
	if !deletedActivity.UpdatedAt.After(activity.UpdatedAt) {
		t.Fatal("topic deletion failed to advance roadmap activity")
	}
	f.request(t, f.ownerToken, http.MethodDelete, topicPath, "", http.StatusNotFound)
	if !getRoadmap().UpdatedAt.Equal(deletedActivity.UpdatedAt) {
		t.Fatal("deleting a missing topic changed activity")
	}
}

func TestMalformedUTF8MetadataRejected(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Café"}`, http.StatusCreated))
	roadmapPath := "/roadmaps/" + roadmap.ID.String()
	listPath := roadmapPath + "/topics"
	topic := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, listPath, `{"title":"Topic"}`, http.StatusCreated))
	topicPath := "/topics/" + topic.ID.String()
	roadmapsBefore := f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK)
	topicsBefore := f.request(t, f.ownerToken, http.MethodGet, listPath, "", http.StatusOK)

	for _, endpoint := range []struct{ method, path string }{
		{http.MethodPost, "/roadmaps"},
		{http.MethodPatch, roadmapPath},
		{http.MethodPost, listPath},
		{http.MethodPatch, topicPath},
	} {
		f.request(t, f.ownerToken, endpoint.method, endpoint.path, "{\"title\":\"bad\xff\"}", http.StatusBadRequest)
		f.request(t, f.ownerToken, endpoint.method, endpoint.path, "{\"title\":\"Valid\",\"description\":\"bad\xff\"}", http.StatusBadRequest)
	}
	if !bytes.Equal(roadmapsBefore, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps", "", http.StatusOK)) ||
		!bytes.Equal(topicsBefore, f.request(t, f.ownerToken, http.MethodGet, listPath, "", http.StatusOK)) {
		t.Fatal("malformed metadata changed a resource or its activity timestamp")
	}
}

func TestLearningCRUDOwnership(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Owner"}`, http.StatusCreated))
	roadmapPath := "/roadmaps/" + roadmap.ID.String()
	topicPath := roadmapPath + "/topics"
	topic := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, topicPath, `{"title":"Private"}`, http.StatusCreated))
	activity := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusOK))
	foreignTopic := "/topics/" + topic.ID.String()
	for _, target := range []struct{ method, path, body string }{
		{http.MethodGet, roadmapPath, ""}, {http.MethodPatch, roadmapPath, `{"title":"Wrong user"}`}, {http.MethodDelete, roadmapPath, ""},
		{http.MethodGet, topicPath, ""}, {http.MethodPost, topicPath, `{"title":"Wrong user"}`},
		{http.MethodGet, foreignTopic, ""}, {http.MethodPatch, foreignTopic, `{"title":"Wrong user"}`}, {http.MethodDelete, foreignTopic, ""},
	} {
		f.request(t, f.otherToken, target.method, target.path, target.body, http.StatusNotFound)
	}
	for _, id := range []string{uuid.New().String(), "malformed-id"} {
		status := http.StatusNotFound
		if id == "malformed-id" {
			status = http.StatusBadRequest
		}
		for _, target := range []struct{ method, path, body string }{
			{http.MethodGet, "/roadmaps/" + id, ""}, {http.MethodPatch, "/roadmaps/" + id, `{"title":"x"}`}, {http.MethodDelete, "/roadmaps/" + id, ""},
			{http.MethodGet, "/roadmaps/" + id + "/topics", ""}, {http.MethodPost, "/roadmaps/" + id + "/topics", `{"title":"x"}`},
			{http.MethodGet, "/topics/" + id, ""}, {http.MethodPatch, "/topics/" + id, `{"title":"x"}`}, {http.MethodDelete, "/topics/" + id, ""},
		} {
			f.request(t, f.ownerToken, target.method, target.path, target.body, status)
		}
	}
	if string(f.request(t, f.otherToken, http.MethodGet, "/roadmaps", "", http.StatusOK)) != "[]" {
		t.Fatal("unowned roadmap leaked in list")
	}
	ownerAfter := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusOK))
	topicAfter := readTopic(t, f.request(t, f.ownerToken, http.MethodGet, foreignTopic, "", http.StatusOK))
	if ownerAfter.Title != roadmap.Title || !ownerAfter.UpdatedAt.Equal(activity.UpdatedAt) || topicAfter.Title != topic.Title || !topicAfter.UpdatedAt.Equal(topic.UpdatedAt) {
		t.Fatal("forbidden mutation modified owner data")
	}
	f.request(t, "", http.MethodGet, roadmapPath, "", http.StatusUnauthorized)
}

func TestLearningCascadeDeletion(t *testing.T) {
	f := newCRUDFixture(t)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Cascade test"}`, http.StatusCreated))
	roadmapPath := "/roadmaps/" + roadmap.ID.String()
	parent := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, roadmapPath+"/topics", `{"title":"Parent fixture"}`, http.StatusCreated))
	peer := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, roadmapPath+"/topics", `{"title":"Peer fixture"}`, http.StatusCreated))
	other := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, roadmapPath+"/topics", `{"title":"Other fixture"}`, http.StatusCreated))
	// Seed an existing hierarchy directly so cascade behavior can be verified
	// without exposing nested-topic or dependency creation through the API.
	var child, descendant uuid.UUID
	if err := f.pool.QueryRow(ctx, `INSERT INTO topics (roadmap_id, parent_id, title) VALUES ($1, $2, 'Child fixture') RETURNING id`, roadmap.ID, parent.ID).Scan(&child); err != nil {
		t.Fatal(err)
	}
	if err := f.pool.QueryRow(ctx, `INSERT INTO topics (roadmap_id, parent_id, title, status) VALUES ($1, $2, 'Descendant fixture', 'not_started') RETURNING id`, roadmap.ID, child).Scan(&descendant); err != nil {
		t.Fatal(err)
	}
	if _, err := f.pool.Exec(ctx, `UPDATE topics SET status=NULL WHERE id=$1`, parent.ID); err != nil {
		t.Fatal(err)
	}
	for _, id := range []uuid.UUID{parent.ID, peer.ID, other.ID, child, descendant} {
		if _, err := f.pool.Exec(ctx, "INSERT INTO notes (topic_id, content) VALUES ($1, 'Fixture note')", id); err != nil {
			t.Fatal(err)
		}
		if _, err := f.pool.Exec(ctx, "INSERT INTO learning_resources (topic_id, title, url) VALUES ($1, 'Fixture resource', 'https://example.test')", id); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := f.pool.Exec(ctx, "INSERT INTO dependencies (prerequisite_id, dependent_id) VALUES ($1,$2), ($2,$3)", parent.ID, peer.ID, other.ID); err != nil {
		t.Fatal(err)
	}
	assertRemoved := func(id uuid.UUID) {
		t.Helper()
		var exists bool
		err := f.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM topics WHERE id=$1)
			OR EXISTS(SELECT 1 FROM notes WHERE topic_id=$1)
			OR EXISTS(SELECT 1 FROM learning_resources WHERE topic_id=$1)
			OR EXISTS(SELECT 1 FROM dependencies WHERE prerequisite_id=$1 OR dependent_id=$1)`, id).Scan(&exists)
		if err != nil {
			t.Fatal(err)
		}
		if exists {
			t.Fatal("deleted topic left descendants or associated learning data")
		}
	}
	activity := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusOK))
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+child.String(), "", http.StatusNoContent)
	assertRemoved(child)
	assertRemoved(descendant)
	restored := readTopic(t, f.request(t, f.ownerToken, http.MethodGet, "/topics/"+parent.ID.String(), "", http.StatusOK))
	if restored.Status == nil || *restored.Status != "not_started" || !restored.UpdatedAt.After(parent.UpdatedAt) {
		t.Fatal("deleting the final child must restore the parent's leaf status")
	}
	if !readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusOK)).UpdatedAt.After(activity.UpdatedAt) {
		t.Fatal("cascade deletion must advance roadmap activity")
	}
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+parent.ID.String(), "", http.StatusNoContent)
	assertRemoved(parent.ID)
	f.request(t, f.ownerToken, http.MethodGet, "/topics/"+peer.ID.String(), "", http.StatusOK)
	f.request(t, f.ownerToken, http.MethodDelete, roadmapPath, "", http.StatusNoContent)
	assertRemoved(peer.ID)
	assertRemoved(other.ID)
	f.request(t, f.ownerToken, http.MethodGet, roadmapPath, "", http.StatusNotFound)
}

func TestConcurrentMetadataPatchesAndMonotonicTimestamps(t *testing.T) {
	f := newCRUDFixture(t)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Before"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String()
	topic := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, path+"/topics", `{"title":"Before"}`, http.StatusCreated))
	// A timestamp ahead of the wall clock models data from an earlier clock or
	// transaction ordering anomaly. Subsequent mutations must still advance it.
	var previousRoadmap, previousTopic time.Time
	if err := f.pool.QueryRow(ctx, "UPDATE roadmaps SET updated_at=clock_timestamp()+interval '1 hour' WHERE id=$1 RETURNING updated_at", roadmap.ID).Scan(&previousRoadmap); err != nil {
		t.Fatal(err)
	}
	if err := f.pool.QueryRow(ctx, "UPDATE topics SET updated_at=clock_timestamp()+interval '2 hours' WHERE id=$1 RETURNING updated_at", topic.ID).Scan(&previousTopic); err != nil {
		t.Fatal(err)
	}
	newTitle, newDescription := "After", "Concurrent description"
	patches := []roadmapapp.MetadataPatch{{Title: &newTitle}, {Description: &newDescription, DescriptionSet: true}}
	runConcurrent := func(update func(roadmapapp.MetadataPatch) error) {
		t.Helper()
		start := make(chan struct{})
		results := make(chan error, len(patches))
		for _, patch := range patches {
			go func(p roadmapapp.MetadataPatch) { <-start; results <- update(p) }(patch)
		}
		close(start)
		for range patches {
			if err := <-results; err != nil {
				t.Error(err)
			}
		}
		if t.Failed() {
			t.FailNow()
		}
	}
	roadmaps := roadmapapp.NewRoadmapService(roadmappostgres.NewRoadmapRepository(f.pool))
	topics := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	runConcurrent(func(p roadmapapp.MetadataPatch) error {
		_, err := roadmaps.UpdateRoadmap(ctx, f.ownerID, roadmap.ID, p)
		return err
	})
	updated := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if updated.Title != newTitle || updated.Description == nil || *updated.Description != newDescription || !updated.UpdatedAt.After(previousRoadmap) {
		t.Fatal("concurrent roadmap PATCH lost data or regressed activity")
	}
	runConcurrent(func(p roadmapapp.MetadataPatch) error {
		_, err := topics.UpdateTopic(ctx, f.ownerID, topic.ID, p)
		return err
	})
	updatedTopic := readTopic(t, f.request(t, f.ownerToken, http.MethodGet, "/topics/"+topic.ID.String(), "", http.StatusOK))
	activity := readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if updatedTopic.Title != newTitle || updatedTopic.Description == nil || *updatedTopic.Description != newDescription || !updatedTopic.UpdatedAt.After(previousTopic) || !activity.UpdatedAt.After(updated.UpdatedAt) || activity.UpdatedAt.Before(updatedTopic.UpdatedAt) {
		t.Fatal("concurrent topic PATCH lost data or regressed activity")
	}
}
