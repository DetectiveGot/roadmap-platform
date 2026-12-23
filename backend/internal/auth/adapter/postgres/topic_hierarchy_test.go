package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"testing"
	"time"
	"uuid"

	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	roadmapdomain "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

func hierarchyTopicBody(t *testing.T, title string, parentID *uuid.UUID) string {
	t.Helper()
	body, err := json.Marshal(struct {
		Title    string     `json:"title"`
		ParentID *uuid.UUID `json:"parent_id,omitempty"`
	}{Title: title, ParentID: parentID})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func createHierarchyTopic(t *testing.T, f crudFixture, roadmapID uuid.UUID, title string, parentID *uuid.UUID) topicJSON {
	t.Helper()
	topic := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps/"+roadmapID.String()+"/topics", hierarchyTopicBody(t, title, parentID), http.StatusCreated))
	if topic.RoadmapID != roadmapID || topic.Title != title || topic.Status == nil || *topic.Status != "not_started" || !topic.UpdatedAt.Equal(topic.CreatedAt) {
		t.Fatal("new topics must be leaves with not_started status in the requested roadmap")
	}
	if (parentID == nil && topic.ParentID != nil) || (parentID != nil && (topic.ParentID == nil || *topic.ParentID != *parentID)) {
		t.Fatal("created topic has incorrect parent")
	}
	return topic
}

func hierarchyTopic(t *testing.T, f crudFixture, id uuid.UUID) topicJSON {
	t.Helper()
	return readTopic(t, f.request(t, f.ownerToken, http.MethodGet, "/topics/"+id.String(), "", http.StatusOK))
}

func hierarchyRoadmap(t *testing.T, f crudFixture, id uuid.UUID) roadmapJSON {
	t.Helper()
	return readRoadmap(t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+id.String(), "", http.StatusOK))
}

func requireLeafRestored(t *testing.T, topic topicJSON, before time.Time) {
	t.Helper()
	if topic.Status == nil || *topic.Status != "not_started" || !topic.UpdatedAt.After(before) {
		t.Fatal("deleting the final child must restore Not Started and advance the parent's timestamp")
	}
}

func TestNestedTopicCreationAndDepth(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Hierarchy"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String() + "/topics"
	root := readTopic(t, f.request(t, f.ownerToken, http.MethodPost, path, `{"title":"Root","description":"Keep description"}`, http.StatusCreated))
	// Seed a previously learned leaf, as the status-edit endpoint is a later feature.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if _, err := f.pool.Exec(ctx, "UPDATE topics SET status='completed' WHERE id=$1", root.ID); err != nil {
		t.Fatal(err)
	}
	before := hierarchyRoadmap(t, f, roadmap.ID)
	child := createHierarchyTopic(t, f, roadmap.ID, "Child", &root.ID)
	converted := hierarchyTopic(t, f, root.ID)
	activity := hierarchyRoadmap(t, f, roadmap.ID)
	if converted.Status != nil || !converted.UpdatedAt.After(root.UpdatedAt) || !converted.CreatedAt.Equal(root.CreatedAt) || converted.Title != root.Title || converted.Description == nil || *converted.Description != "Keep description" {
		t.Fatal("first child must clear only the parent's learning status and record the transition")
	}
	if !activity.UpdatedAt.After(before.UpdatedAt) || activity.UpdatedAt.Before(converted.UpdatedAt) || activity.UpdatedAt.Before(child.UpdatedAt) {
		t.Fatal("nested creation must advance roadmap activity atomically")
	}
	sibling := createHierarchyTopic(t, f, roadmap.ID, "Sibling", &root.ID)
	if rootAfter := hierarchyTopic(t, f, root.ID); rootAfter.Status != nil || !rootAfter.UpdatedAt.Equal(converted.UpdatedAt) {
		t.Fatal("adding another child must preserve an already-derived parent's timestamp")
	}
	if !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.After(activity.UpdatedAt) {
		t.Fatal("adding a sibling must record roadmap activity")
	}
	grandchild := createHierarchyTopic(t, f, roadmap.ID, "Grandchild", &child.ID)
	nestedParent := hierarchyTopic(t, f, child.ID)
	if nestedParent.Status != nil || !nestedParent.UpdatedAt.After(child.UpdatedAt) {
		t.Fatal("second-level topic must become a derived parent")
	}
	if !hierarchyTopic(t, f, root.ID).UpdatedAt.Equal(converted.UpdatedAt) {
		t.Fatal("grandchild creation must not modify the unchanged root record")
	}
	activity = hierarchyRoadmap(t, f, roadmap.ID)
	f.request(t, f.ownerToken, http.MethodPost, path, hierarchyTopicBody(t, "Fourth level", &grandchild.ID), http.StatusConflict, "HIERARCHY_DEPTH_EXCEEDED")
	if rejectedParent := hierarchyTopic(t, f, grandchild.ID); rejectedParent.Status == nil || *rejectedParent.Status != "not_started" || !rejectedParent.UpdatedAt.Equal(grandchild.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(activity.UpdatedAt) {
		t.Fatal("rejected fourth level changed a leaf or roadmap activity")
	}
	list := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK))
	if len(list) != 4 || list[0].ID != root.ID || list[1].ID != child.ID || list[2].ID != sibling.ID || list[3].ID != grandchild.ID {
		t.Fatal("flat hierarchy must retain creation order and exclude rejected child")
	}

	rootPath := "/topics/" + root.ID.String()
	f.request(t, f.ownerToken, http.MethodPatch, rootPath, `{"status":"completed"}`, http.StatusBadRequest)
	f.request(t, f.ownerToken, http.MethodPatch, rootPath, `{"parent_id":null}`, http.StatusBadRequest)
	if hierarchyTopic(t, f, root.ID).Status != nil || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(activity.UpdatedAt) {
		t.Fatal("generic metadata PATCH must reject hierarchy and status changes")
	}

	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+grandchild.ID.String(), "", http.StatusNoContent)
	requireLeafRestored(t, hierarchyTopic(t, f, child.ID), nestedParent.UpdatedAt)
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+child.ID.String(), "", http.StatusNoContent)
	if rootAfter := hierarchyTopic(t, f, root.ID); rootAfter.Status != nil || !rootAfter.UpdatedAt.Equal(converted.UpdatedAt) {
		t.Fatal("deleting one of several children must preserve the parent's derived status and timestamp")
	}
	activity = hierarchyRoadmap(t, f, roadmap.ID)
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+sibling.ID.String(), "", http.StatusNoContent)
	restored := hierarchyTopic(t, f, root.ID)
	requireLeafRestored(t, restored, converted.UpdatedAt)
	if after := hierarchyRoadmap(t, f, roadmap.ID); !after.UpdatedAt.After(activity.UpdatedAt) || after.UpdatedAt.Before(restored.UpdatedAt) {
		t.Fatal("last-child deletion must record roadmap activity")
	}
}

func TestNestedCreationClearsAllLeafStatuses(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Status transitions"}`, http.StatusCreated))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	for _, status := range []roadmapdomain.LearningStatus{roadmapdomain.NotStarted, roadmapdomain.InProgress, roadmapdomain.Completed, roadmapdomain.AlreadyKnown, roadmapdomain.Skipped} {
		t.Run(string(status), func(t *testing.T) {
			parent := createHierarchyTopic(t, f, roadmap.ID, string(status), nil)
			if _, err := f.pool.Exec(ctx, "UPDATE topics SET status=$1 WHERE id=$2", string(status), parent.ID); err != nil {
				t.Fatal(err)
			}
			child := createHierarchyTopic(t, f, roadmap.ID, "Child", &parent.ID)
			converted := hierarchyTopic(t, f, parent.ID)
			if converted.Status != nil || !converted.UpdatedAt.After(parent.UpdatedAt) {
				t.Fatal("every original leaf status must be cleared when it becomes a parent")
			}
			f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+child.ID.String(), "", http.StatusNoContent)
			requireLeafRestored(t, hierarchyTopic(t, f, parent.ID), converted.UpdatedAt)
		})
	}
}

func TestNestedCreationRejectsInvalidParents(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Target"}`, http.StatusCreated))
	other := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Different roadmap"}`, http.StatusCreated))
	foreign := readRoadmap(t, f.request(t, f.otherToken, http.MethodPost, "/roadmaps", `{"title":"Other owner's roadmap"}`, http.StatusCreated))
	otherParent := createHierarchyTopic(t, f, other.ID, "Different parent", nil)
	foreignPath := "/roadmaps/" + foreign.ID.String() + "/topics"
	foreignParent := readTopic(t, f.request(t, f.otherToken, http.MethodPost, foreignPath, `{"title":"Private parent"}`, http.StatusCreated))
	path := "/roadmaps/" + roadmap.ID.String() + "/topics"
	missing := uuid.New()
	otherBefore := hierarchyRoadmap(t, f, other.ID)
	foreignBefore := readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK))
	f.request(t, f.ownerToken, http.MethodPost, path, hierarchyTopicBody(t, "Missing", &missing), http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodPost, path, hierarchyTopicBody(t, "Unowned", &foreignParent.ID), http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodPost, path, hierarchyTopicBody(t, "Wrong roadmap", &otherParent.ID), http.StatusConflict, "ROADMAP_MISMATCH")
	f.request(t, f.ownerToken, http.MethodPost, path, `{"title":"Malformed","parent_id":"not-a-uuid"}`, http.StatusBadRequest)
	f.request(t, f.ownerToken, http.MethodPost, foreignPath, hierarchyTopicBody(t, "Unowned roadmap", &foreignParent.ID), http.StatusNotFound)
	f.request(t, f.ownerToken, http.MethodPost, "/roadmaps/"+missing.String()+"/topics", hierarchyTopicBody(t, "Missing roadmap", &otherParent.ID), http.StatusNotFound)
	if string(f.request(t, f.ownerToken, http.MethodGet, path, "", http.StatusOK)) != "[]" || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(roadmap.UpdatedAt) || !hierarchyRoadmap(t, f, other.ID).UpdatedAt.Equal(otherBefore.UpdatedAt) {
		t.Fatal("rejected parents must not create topics or record activity")
	}
	if parent := hierarchyTopic(t, f, otherParent.ID); parent.Status == nil || *parent.Status != "not_started" || !parent.UpdatedAt.Equal(otherParent.UpdatedAt) {
		t.Fatal("wrong-roadmap parent was modified")
	}
	foreignAfter := readRoadmap(t, f.request(t, f.otherToken, http.MethodGet, "/roadmaps/"+foreign.ID.String(), "", http.StatusOK))
	privateAfter := readTopic(t, f.request(t, f.otherToken, http.MethodGet, "/topics/"+foreignParent.ID.String(), "", http.StatusOK))
	if !foreignAfter.UpdatedAt.Equal(foreignBefore.UpdatedAt) || privateAfter.Status == nil || *privateAfter.Status != "not_started" || !privateAfter.UpdatedAt.Equal(foreignParent.UpdatedAt) {
		t.Fatal("attempted cross-user creation changed another user's data")
	}
}

func TestNestedCreationRollsBackParentTransition(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Rollback"}`, http.StatusCreated))
	parent := createHierarchyTopic(t, f, roadmap.ID, "Parent", nil)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if _, err := f.pool.Exec(ctx, "UPDATE topics SET status='already_known' WHERE id=$1", parent.ID); err != nil {
		t.Fatal(err)
	}
	before := hierarchyRoadmap(t, f, roadmap.ID)
	// Bypass HTTP validation to force a PostgreSQL text-encoding error on the
	// insertion, after the parent transition executes within the transaction.
	repo := roadmappostgres.NewTopicRepository(f.pool)
	if _, err := repo.CreateTopic(ctx, f.ownerID, roadmapdomain.Topic{RoadmapID: roadmap.ID, ParentID: &parent.ID, Title: "invalid\x00title"}); err == nil {
		t.Fatal("expected the child insertion to fail")
	}
	after := hierarchyTopic(t, f, parent.ID)
	if after.Status == nil || *after.Status != "already_known" || !after.UpdatedAt.Equal(parent.UpdatedAt) || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatal("failed child insertion must roll back the parent transition and activity")
	}
	list := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+roadmap.ID.String()+"/topics", "", http.StatusOK))
	if len(list) != 1 || list[0].ID != parent.ID {
		t.Fatal("failed child insertion left a topic behind")
	}
	createHierarchyTopic(t, f, roadmap.ID, "Successful retry", &parent.ID)
	if hierarchyTopic(t, f, parent.ID).Status != nil {
		t.Fatal("successful retry must convert parent to derived status")
	}
}

func TestConcurrentNestedCreationAndDeletion(t *testing.T) {
	f := newCRUDFixture(t)
	roadmap := readRoadmap(t, f.request(t, f.ownerToken, http.MethodPost, "/roadmaps", `{"title":"Concurrent hierarchy"}`, http.StatusCreated))
	parent := createHierarchyTopic(t, f, roadmap.ID, "Parent", nil)
	service := roadmapapp.NewTopicService(roadmappostgres.NewTopicRepository(f.pool))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	type result struct {
		topic roadmapdomain.Topic
		err   error
	}
	create := func(title string) result {
		topic, err := service.CreateTopic(ctx, f.ownerID, roadmap.ID, title, nil, &parent.ID)
		return result{topic, err}
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	for _, title := range []string{"First", "Second"} {
		go func(title string) { <-start; results <- create(title) }(title)
	}
	close(start)
	first, second := <-results, <-results
	if first.err != nil || second.err != nil {
		t.Fatalf("concurrent creation failed: %v, %v", first.err, second.err)
	}
	if first.topic.ID == second.topic.ID || first.topic.ParentID == nil || *first.topic.ParentID != parent.ID || second.topic.ParentID == nil || *second.topic.ParentID != parent.ID {
		t.Fatal("both concurrent creates must produce distinct children")
	}
	derived := hierarchyTopic(t, f, parent.ID)
	if derived.Status != nil || !derived.UpdatedAt.After(parent.UpdatedAt) {
		t.Fatal("concurrent creation must leave the parent derived")
	}
	f.request(t, f.ownerToken, http.MethodDelete, "/topics/"+first.topic.ID.String(), "", http.StatusNoContent)
	before := hierarchyRoadmap(t, f, roadmap.ID)
	start = make(chan struct{})
	createdResult := make(chan result, 1)
	deletedResult := make(chan error, 1)
	go func() { <-start; createdResult <- create("Replacement") }()
	go func() { <-start; _, err := service.DeleteTopic(ctx, f.ownerID, second.topic.ID); deletedResult <- err }()
	close(start)
	newChild, deleteErr := <-createdResult, <-deletedResult
	if newChild.err != nil || deleteErr != nil {
		t.Fatalf("concurrent create/delete failed: %v, %v", newChild.err, deleteErr)
	}
	list := decodeResource[[]topicJSON](t, f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+roadmap.ID.String()+"/topics", "", http.StatusOK))
	if len(list) != 2 || list[0].ID != parent.ID || list[1].ID != newChild.topic.ID || list[0].Status != nil || list[1].Status == nil || *list[1].Status != "not_started" || !hierarchyRoadmap(t, f, roadmap.ID).UpdatedAt.After(before.UpdatedAt) {
		t.Fatal("concurrent last child deletion and replacement must leave a valid derived parent and one leaf")
	}

	// Racing a new child against deletion of its parent either creates first and
	// is cascaded, or observes the deleted parent and returns not found.
	start = make(chan struct{})
	go func() { <-start; createdResult <- create("Deleted parent race") }()
	go func() { <-start; _, err := service.DeleteTopic(ctx, f.ownerID, parent.ID); deletedResult <- err }()
	close(start)
	raced, deleteErr := <-createdResult, <-deletedResult
	if deleteErr != nil || (raced.err != nil && !errors.Is(raced.err, roadmapapp.ErrTopicNotFound)) {
		t.Fatalf("parent deletion race failed: %v, %v", raced.err, deleteErr)
	}
	if string(f.request(t, f.ownerToken, http.MethodGet, "/roadmaps/"+roadmap.ID.String()+"/topics", "", http.StatusOK)) != "[]" {
		t.Fatal("parent deletion race must not leave orphan topics")
	}
}
