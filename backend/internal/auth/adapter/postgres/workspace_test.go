package postgres

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"uuid"

	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	roadmapdomain "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type noteJSON struct {
	TopicID   uuid.UUID `json:"topic_id"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type resourceJSON struct {
	ID        uuid.UUID `json:"id"`
	TopicID   uuid.UUID `json:"topic_id"`
	Title     string    `json:"title"`
	URL       string    `json:"url"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func notePath(id uuid.UUID) string      { return "/topics/" + id.String() + "/note" }
func resourcesPath(id uuid.UUID) string { return "/topics/" + id.String() + "/resources" }
func resourcePath(id uuid.UUID) string  { return "/resources/" + id.String() }

func workspaceBody(t *testing.T, fields map[string]string) string {
	t.Helper()
	data, err := json.Marshal(fields)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func readNote(t *testing.T, data []byte) noteJSON {
	t.Helper()
	return decodeResource[noteJSON](t, data, "topic_id", "content", "created_at", "updated_at")
}

func readLearningResource(t *testing.T, data []byte) resourceJSON {
	t.Helper()
	return decodeResource[resourceJSON](t, data, "id", "topic_id", "title", "url", "created_at", "updated_at")
}

func createTestResource(t *testing.T, f crudFixture, topicID uuid.UUID, title, url string) resourceJSON {
	t.Helper()
	return readLearningResource(t, f.request(t, f.ownerToken, http.MethodPost, resourcesPath(topicID), workspaceBody(t, map[string]string{"title": title, "url": url}), http.StatusCreated))
}

func TestWorkspaceNoteCRUDAndActivity(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Notes"}`, http.StatusCreated))
	parent := createHierarchyTopic(t, f, roadmap.ID, "Parent", nil)
	child := createHierarchyTopic(t, f, roadmap.ID, "Child", &parent.ID)
	parent = hierarchyTopic(t, f, parent.ID)
	path := notePath(parent.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodDelete, path, "", http.StatusNotFound)
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("missing note operations changed activity")
	}
	empty := readNote(t, f.request(t, f.ownerToken, http.MethodPut, path, `{"content":""}`, http.StatusCreated))
	if empty.TopicID != parent.ID || empty.Content != "" || empty.CreatedAt.IsZero() || !empty.CreatedAt.Equal(empty.UpdatedAt) {
		t.Fatal("empty note should be created with correct fields")
	}
	after := hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) || after.UpdatedAt.Before(empty.UpdatedAt) {
		t.Fatal("note creation must record roadmap activity")
	}
	content := "  # Notes\r\n\r\n| a | b |\n|---|---|\n| $x$ | $$\\frac{1}{2}$$ |\n\n```go\nfmt.Println(\"hello\")\n```\n\tสวัสดี  \n"
	body := workspaceBody(t, map[string]string{"content": content})
	replaced := readNote(t, f.request(t, f.ownerToken, http.MethodPut, path, body, http.StatusOK))
	if replaced.Content != content || !replaced.CreatedAt.Equal(empty.CreatedAt) || !replaced.UpdatedAt.After(empty.UpdatedAt) {
		t.Fatal("note replacement changed Markdown or creation time")
	}
	if got := readNote(t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)); got.Content != content || !got.UpdatedAt.Equal(replaced.UpdatedAt) {
		t.Fatal("saved source did not round-trip")
	}
	before = hierarchyRoadmap(t, f, roadmap.ID)
	if !before.UpdatedAt.After(after.UpdatedAt) || before.UpdatedAt.Before(replaced.UpdatedAt) {
		t.Fatal("note replacement must record activity")
	}
	unchanged := readNote(t, f.request(t, f.ownerToken, http.MethodPut, path, body, http.StatusOK))
	if !unchanged.UpdatedAt.Equal(replaced.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("identical autosave must be a no-op")
	}
	if topic := hierarchyTopic(t, f, parent.ID); topic.Status != nil || !topic.UpdatedAt.Equal(parent.UpdatedAt) {
		t.Fatal("parent note changed topic metadata or status")
	}
	childNote := readNote(t, f.request(t, f.ownerToken, http.MethodPut, notePath(child.ID), `{"content":"Independent"}`, http.StatusCreated))
	before = hierarchyRoadmap(t, f, roadmap.ID)
	f.request(t, f.ownerToken, http.MethodDelete, path, "", http.StatusNoContent)
	after = hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) {
		t.Fatal("deleting note must record activity")
	}
	f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodDelete, path, "", http.StatusNotFound)
	if got := readNote(t, f.request(t, f.ownerToken, http.MethodGet, notePath(child.ID), "", http.StatusOK)); got.Content != childNote.Content || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(after.UpdatedAt) {
		t.Fatal("deletion must preserve independent notes and failed deletion preserves activity")
	}
}

func TestWorkspaceResourceCRUDAndActivity(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Resources"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Topic", nil)
	path := resourcesPath(topic.ID)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	if string(f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) != "[]" {
		t.Fatal("empty resource list must be an array")
	}
	first := createTestResource(t, f, topic.ID, "  Reference  ", "https://example.com/path?q=%23#part")
	if first.ID == (uuid.UUID{}) || first.TopicID != topic.ID || first.Title != "Reference" || first.URL != "https://example.com/path?q=%23#part" || first.CreatedAt.IsZero() || !first.UpdatedAt.Equal(first.CreatedAt) {
		t.Fatal("incorrect resource create response")
	}
	after := hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) || after.UpdatedAt.Before(first.UpdatedAt) {
		t.Fatal("creation must advance activity")
	}
	second := createTestResource(t, f, topic.ID, "Second", "http://example.org")
	list := decodeResource[[]resourceJSON](t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if len(list) != 2 || list[0].ID != first.ID || list[1].ID != second.ID {
		t.Fatal("list must retain creation order")
	}
	before = hierarchyRoadmap(t, f, roadmap.ID)
	updated := readLearningResource(t, f.request(t, f.ownerToken, http.MethodPatch, resourcePath(first.ID), `{"title":"Changed"}`, http.StatusOK))
	if updated.Title != "Changed" || updated.URL != first.URL || !updated.CreatedAt.Equal(first.CreatedAt) || !updated.UpdatedAt.After(first.UpdatedAt) {
		t.Fatal("title patch must preserve URL and creation time")
	}
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.After(before.UpdatedAt) {
		t.Fatal("patch must record activity")
	}
	urlPatched := readLearningResource(t, f.request(t, f.ownerToken, http.MethodPatch, resourcePath(first.ID), `{"url":"http://example.net/#frag"}`, http.StatusOK))
	if urlPatched.Title != updated.Title || urlPatched.URL != "http://example.net/#frag" || !urlPatched.UpdatedAt.After(updated.UpdatedAt) {
		t.Fatal("URL patch must preserve title")
	}
	before = hierarchyRoadmap(t, f, roadmap.ID)
	same := readLearningResource(t, f.request(t, f.ownerToken, http.MethodPatch, resourcePath(first.ID), `{"title":" Changed ","url":"http://example.net/#frag"}`, http.StatusOK))
	if !same.UpdatedAt.Equal(urlPatched.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("no-op patch changed timestamps")
	}
	if got := readLearningResource(t, f.request(t, f.ownerToken, http.MethodGet, resourcePath(first.ID), "", http.StatusOK)); got.Title != same.Title || got.URL != same.URL || !got.UpdatedAt.Equal(same.UpdatedAt) {
		t.Fatal("resource GET differs from patch response")
	}
	f.request(t, f.ownerToken, http.MethodDelete, resourcePath(first.ID), "", http.StatusNoContent)
	after = hierarchyRoadmap(t, f, roadmap.ID)
	if !after.UpdatedAt.After(before.UpdatedAt) {
		t.Fatal("resource delete must record activity")
	}
	f.request(t, f.ownerToken, http.MethodDelete, resourcePath(first.ID), "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodGet, resourcePath(first.ID), "", http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodPatch, resourcePath(first.ID), `{"title":"missing"}`, http.StatusNotFound)
	list = decodeResource[[]resourceJSON](t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if len(list) != 1 || list[0].ID != second.ID || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(after.UpdatedAt) || !hierarchyTopic(t, f, topic.ID).UpdatedAt.Equal(topic.UpdatedAt) {
		t.Fatal("resource mutations must preserve other resources and topic metadata")
	}
}

func TestWorkspaceOwnershipAndValidation(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Private"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Topic", nil)
	note := f.request(t, f.ownerToken, http.MethodPut, notePath(topic.ID), `{"content":"Private"}`, http.StatusCreated)
	resource := createTestResource(t, f, topic.ID, "Private resource", "https://example.com")
	resourceBefore := f.request(t, f.ownerToken, http.MethodGet, resourcePath(resource.ID), "", http.StatusOK)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodGet, notePath(topic.ID), ""}, {http.MethodPut, notePath(topic.ID), `{"content":"Changed"}`}, {http.MethodDelete, notePath(topic.ID), ""},
		{http.MethodGet, resourcesPath(topic.ID), ""}, {http.MethodPost, resourcesPath(topic.ID), `{"title":"X","url":"https://example.org"}`},
		{http.MethodGet, resourcePath(resource.ID), ""}, {http.MethodPatch, resourcePath(resource.ID), `{"title":"Changed"}`}, {http.MethodDelete, resourcePath(resource.ID), ""},
	} {
		f.request(t, f.otherToken, tc.method, tc.path, tc.body, http.StatusNotFound)
		f.request(t, "", tc.method, tc.path, tc.body, http.StatusUnauthorized)
		missing := uuid.New().String()
		missingPath := strings.Replace(strings.Replace(tc.path, topic.ID.String(), missing, 1), resource.ID.String(), missing, 1)
		f.request(t, f.ownerToken, tc.method, missingPath, tc.body, http.StatusNotFound)
	}
	for _, body := range []string{`null`, `[]`, `{}`, `{"content":null}`, `{"content":1}`, `{"content":"a\u0000b"}`, `{"Content":"X"}`, `{"content":"X","extra":false}`} {
		f.request(t, f.ownerToken, http.MethodPut, notePath(topic.ID), body, http.StatusBadRequest)
	}
	for _, body := range []string{`{}`, `{"title":"A"}`, `{"url":"https://example.com"}`, `{"title":" ","url":"https://example.com"}`, `{"title":"A","url":"ftp://example.com"}`, `{"title":"A","url":"https:///test"}`, `{"title":"A","url":"https://example.com/a b"}`, `{"title":"A","url":null}`, `{"title":"A","url":"https://example.com","topic_id":"ignore"}`} {
		f.request(t, f.ownerToken, http.MethodPost, resourcesPath(topic.ID), body, http.StatusBadRequest)
	}
	for _, body := range []string{`{}`, `{"title":null}`, `{"url":null}`, `{"url":"javascript:alert(1)"}`, `{"title":"  "}`, `{"title":false}`, `{"topic_id":"ignore"}`, `{"title":"A","url":"relative"}`} {
		f.request(t, f.ownerToken, http.MethodPatch, resourcePath(resource.ID), body, http.StatusBadRequest)
	}
	for _, link := range []string{"https://example.com:", "http://example.com:0", "https://[::1]:65536/path"} {
		f.request(t, f.ownerToken, http.MethodPost, resourcesPath(topic.ID), workspaceBody(t, map[string]string{"title": "Invalid port", "url": link}), http.StatusBadRequest)
		f.request(t, f.ownerToken, http.MethodPatch, resourcePath(resource.ID), workspaceBody(t, map[string]string{"url": link}), http.StatusBadRequest)
	}
	f.request(t, f.ownerToken, http.MethodGet, "/topics/invalid/note", "", http.StatusBadRequest)
	f.request(t, f.ownerToken, http.MethodGet, "/resources/invalid", "", http.StatusBadRequest)
	request := httptest.NewRequest(http.MethodPut, "/api/v1"+notePath(topic.ID), strings.NewReader(`{"content":"Changed"}`))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: "access_token", Value: f.ownerToken})
	response, err := f.app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusForbidden {
		t.Fatal("note PUT must require trusted Origin")
	}
	if !bytes.Equal(note, f.request(t, f.ownerToken, http.MethodGet, notePath(topic.ID), "", http.StatusOK)) || !bytes.Equal(resourceBefore, f.request(t, f.ownerToken, http.MethodGet, resourcePath(resource.ID), "", http.StatusOK)) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("invalid or unauthorized request altered workspace data or activity")
	}
}

func TestConcurrentWorkspaceWrites(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Concurrent"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Topic", nil)
	service := roadmapapp.NewWorkspaceService(roadmappostgres.NewWorkspaceRepository(f.pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	type result struct {
		note    roadmapdomain.Note
		created bool
		err     error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	for i := 0; i < 2; i++ {
		go func() {
			<-start
			n, created, err := service.PutNote(ctx, f.ownerID, topic.ID, "Same autosave")
			results <- result{n, created, err}
		}()
	}
	close(start)
	a, b := <-results, <-results
	if a.err != nil || b.err != nil || a.created == b.created || a.note.Content != "Same autosave" || b.note.Content != a.note.Content || !a.note.UpdatedAt.Equal(b.note.UpdatedAt) || !a.note.CreatedAt.Equal(b.note.CreatedAt) {
		t.Fatal("concurrent first writes must create one note and return one unchanged replacement")
	}
	resource := createTestResource(t, f, topic.ID, "Original", "https://example.org")
	title, url := "Changed", "http://example.net/#ref"
	start = make(chan struct{})
	errs := make(chan error, 2)
	for _, patch := range []roadmapapp.ResourcePatch{{Title: &title}, {URL: &url}} {
		go func(p roadmapapp.ResourcePatch) {
			<-start
			_, err := service.UpdateResource(ctx, f.ownerID, resource.ID, p)
			errs <- err
		}(patch)
	}
	close(start)
	if first, second := <-errs, <-errs; first != nil || second != nil {
		t.Fatalf("concurrent resource patches failed: %v %v", first, second)
	}
	updated := readLearningResource(t, f.request(t, f.ownerToken, http.MethodGet, resourcePath(resource.ID), "", http.StatusOK))
	if updated.Title != title || updated.URL != url || !updated.CreatedAt.Equal(resource.CreatedAt) || !updated.UpdatedAt.After(resource.UpdatedAt) {
		t.Fatal("concurrent disjoint patches must preserve both changes")
	}
	var count int
	if err := f.pool.QueryRow(ctx, `SELECT count(*) FROM notes WHERE topic_id=$1`, topic.ID).Scan(&count); err != nil || count != 1 {
		t.Fatal("expected exactly one note")
	}
}

func TestWorkspaceMutationRollback(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Rollback"}`, http.StatusCreated))
	topic := createHierarchyTopic(t, f, roadmap.ID, "Topic", nil)
	other := createHierarchyTopic(t, f, roadmap.ID, "Other", nil)
	note := f.request(t, f.ownerToken, http.MethodPut, notePath(topic.ID), `{"content":"Original"}`, http.StatusCreated)
	resource := createTestResource(t, f, topic.ID, "Original", "https://example.org")
	resources := f.request(t, f.ownerToken, http.MethodGet, resourcesPath(topic.ID), "", http.StatusOK)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// Force the activity update to fail after a workspace mutation without
	// changing the schema, using the maximum finite PostgreSQL timestamp.
	var timestamp string
	if err := f.pool.QueryRow(ctx, `UPDATE roadmaps SET updated_at='294276-12-31 23:59:59.999999+00'::timestamptz WHERE id=$1 RETURNING updated_at::text`, roadmap.ID).Scan(&timestamp); err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&logs)
	t.Cleanup(func() { log.SetOutput(previous) })
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodPut, notePath(other.ID), `{"content":"New"}`}, {http.MethodPut, notePath(topic.ID), `{"content":"Replacement"}`}, {http.MethodDelete, notePath(topic.ID), ""},
		{http.MethodPost, resourcesPath(topic.ID), `{"title":"New","url":"https://example.net"}`}, {http.MethodPatch, resourcePath(resource.ID), `{"title":"Changed"}`}, {http.MethodDelete, resourcePath(resource.ID), ""},
	} {
		f.request(t, f.ownerToken, tc.method, tc.path, tc.body, http.StatusInternalServerError)
	}
	if !strings.Contains(logs.String(), `method="PUT" route="/api/v1/topics/:topic_id/note"`) ||
		!strings.Contains(logs.String(), "sqlstate=22008") || strings.Contains(logs.String(), "timestamp out of range") ||
		strings.Contains(logs.String(), topic.ID.String()) || strings.Contains(logs.String(), f.ownerToken) {
		t.Error("expected safe diagnostics for the unexpected workspace error")
	}
	var after string
	if err := f.pool.QueryRow(ctx, `SELECT updated_at::text FROM roadmaps WHERE id=$1`, roadmap.ID).Scan(&after); err != nil || after != timestamp {
		t.Fatal("failed mutations changed activity timestamp")
	}
	if !bytes.Equal(note, f.request(t, f.ownerToken, http.MethodGet, notePath(topic.ID), "", http.StatusOK)) || !bytes.Equal(resources, f.request(t, f.ownerToken, http.MethodGet, resourcesPath(topic.ID), "", http.StatusOK)) {
		t.Fatal("failed workspace mutations must roll back all data")
	}
	f.request(t, f.ownerToken, http.MethodGet, notePath(other.ID), "", http.StatusNotFound)
	if _, err := f.pool.Exec(ctx, `UPDATE roadmaps SET updated_at=$1 WHERE id=$2`, before.UpdatedAt, roadmap.ID); err != nil {
		t.Fatal(err)
	}
	f.request(t, f.ownerToken, http.MethodPut, notePath(topic.ID), `{"content":"Retry"}`, http.StatusOK)
	f.request(t, f.ownerToken, http.MethodPatch, resourcePath(resource.ID), `{"title":"Retry"}`, http.StatusOK)
}

func TestWorkspaceMoveAndCascadeDeletion(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Move workspace"}`, http.StatusCreated))
	moved := createHierarchyTopic(t, f, roadmap.ID, "Move", nil)
	child := createHierarchyTopic(t, f, roadmap.ID, "Child", &moved.ID)
	destination := createHierarchyTopic(t, f, roadmap.ID, "Destination", nil)
	ids := []uuid.UUID{moved.ID, child.ID, destination.ID}
	notes := make(map[uuid.UUID][]byte)
	resources := make(map[uuid.UUID]resourceJSON)
	for _, id := range ids {
		notes[id] = f.request(t, f.ownerToken, http.MethodPut, notePath(id), `{"content":"Independent"}`, http.StatusCreated)
		resources[id] = createTestResource(t, f, id, "Reference", "https://example.com")
	}
	moveTestTopic(t, f, moved.ID, &destination.ID)
	for _, id := range ids {
		if !bytes.Equal(notes[id], f.request(t, f.ownerToken, http.MethodGet, notePath(id), "", http.StatusOK)) {
			t.Fatal("move changed stored note")
		}
		got := readLearningResource(t, f.request(t, f.ownerToken, http.MethodGet, resourcePath(resources[id].ID), "", http.StatusOK))
		want := resources[id]
		if got.ID != want.ID || got.TopicID != want.TopicID || got.Title != want.Title || got.URL != want.URL || !got.CreatedAt.Equal(want.CreatedAt) || !got.UpdatedAt.Equal(want.UpdatedAt) {
			t.Fatal("move changed stored resource")
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	assertDeleted := func(id uuid.UUID) {
		t.Helper()
		var notes, resources int
		if err := f.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM notes WHERE topic_id=$1),(SELECT count(*) FROM learning_resources WHERE topic_id=$1)`, id).Scan(&notes, &resources); err != nil || notes != 0 || resources != 0 {
			t.Fatal("cascade left orphaned workspace rows")
		}
	}
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+moved.ID.String(), "", http.StatusNoContent)
	for _, id := range ids[:2] {
		assertDeleted(id)
		f.request(t, f.ownerToken, http.MethodGet, notePath(id), "", http.StatusNotFound)
		f.request(t, f.ownerToken, http.MethodGet, resourcePath(resources[id].ID), "", http.StatusNotFound)
	}
	f.request(t, f.ownerToken, http.MethodGet, notePath(destination.ID), "", http.StatusOK)
	f.request(t, f.ownerToken, http.MethodDelete, "/roadmaps/"+roadmap.ID.String(), "", http.StatusNoContent)
	assertDeleted(destination.ID)
	f.request(t, f.ownerToken, http.MethodGet, resourcePath(resources[destination.ID].ID), "", http.StatusNotFound)
}
