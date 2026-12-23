package postgres

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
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
	roadmapdomain "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/gofiber/fiber/v3"
)

func TestAuthSessionRepository_MissingSession(t *testing.T) {
	repo := NewAuthSessionRepository(setupTestDB(t))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	missingID := uuid.New()

	if _, err := repo.GetAuthSession(ctx, missingID); !errors.Is(err, application.ErrAuthSessionNotFound) {
		t.Errorf("GetAuthSession error = %v, want ErrAuthSessionNotFound", err)
	}
	if _, err := repo.RevokeSession(ctx, missingID); !errors.Is(err, application.ErrAuthSessionNotFound) {
		t.Errorf("RevokeSession error = %v, want ErrAuthSessionNotFound", err)
	}
}

func TestAuthenticatedLearningRoutes(t *testing.T) {
	pool := setupTestDB(t)
	userRepo := NewUserRepository(pool)
	user := createTestUser(t, userRepo)
	otherUser := createTestUser(t, userRepo)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	manager, err := token.NewAccessTokenManager(base64.StdEncoding.EncodeToString(key))
	if err != nil {
		t.Fatal(err)
	}
	sessionService := application.NewSessionService(NewAuthSessionRepository(pool), manager, token.NewRefreshTokenManager())
	credentials, err := sessionService.Create(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}

	roadmaps := roadmappostgres.NewRoadmapRepository(pool)
	topics := roadmappostgres.NewTopicRepository(pool)
	roadmap, err := roadmaps.CreateRoadmap(ctx, roadmapdomain.Roadmap{UserID: user.ID, Title: "Owned roadmap"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := roadmaps.CreateRoadmap(ctx, roadmapdomain.Roadmap{UserID: otherUser.ID, Title: "Other user's roadmap"}); err != nil {
		t.Fatal(err)
	}
	topic, err := topics.CreateTopic(ctx, user.ID, roadmapdomain.Topic{RoadmapID: roadmap.ID, Title: "Owned topic"})
	if err != nil {
		t.Fatal(err)
	}

	app := fiber.New()
	const frontendOrigin = "http://localhost:3000"
	authHandler := authhttp.NewHandler(nil, sessionService, application.NewService(userRepo), authhttp.Config{
		FrontendURL: frontendOrigin, FrontendOrigin: frontendOrigin, CookieSameSite: "Lax",
	})
	app.Use(authHandler.CORS())
	api := app.Group("/api/v1", authHandler.CSRFProtection)
	authhttp.RouteHandler(api, authHandler)
	roadmaphttp.RouteHandler(api,
		roadmaphttp.NewHandler(roadmapapp.NewRoadmapService(roadmaps)),
		roadmaphttp.NewTopicHandler(roadmapapp.NewTopicService(topics)),
		roadmaphttp.NewDependencyHandler(roadmapapp.NewDependencyService(roadmappostgres.NewDependencyRepository(pool))),
		roadmaphttp.NewWorkspaceHandler(roadmapapp.NewWorkspaceService(roadmappostgres.NewWorkspaceRepository(pool))),
		authHandler.AuthMiddleware,
	)

	request := func(t *testing.T, method, path, body, accessToken string, wantStatus int) []byte {
		t.Helper()
		req := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(body))
		req.Header.Set("Origin", frontendOrigin)
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		if accessToken != "" {
			req.AddCookie(&http.Cookie{Name: "access_token", Value: accessToken})
		}
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != wantStatus {
			t.Fatalf("%s %s returned %d, want %d", method, path, resp.StatusCode, wantStatus)
		}
		data, err := io.ReadAll(resp.Body)
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	for _, origin := range []string{"", "https://attacker.example.test"} {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/roadmaps", strings.NewReader(`{"title":"Rejected roadmap"}`))
		req.Header.Set("Content-Type", "application/json")
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		req.AddCookie(&http.Cookie{Name: "access_token", Value: credentials.AccessToken})
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatal("learning mutations must reject missing or untrusted origins")
		}
	}

	data := request(t, http.MethodGet, "/roadmaps", "", credentials.AccessToken, http.StatusOK)
	var list []struct {
		ID uuid.UUID `json:"id"`
	}
	if err := json.Unmarshal(data, &list); err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].ID != roadmap.ID {
		t.Fatal("authenticated roadmap listing must contain only the owner's roadmap")
	}

	roadmapPath := "/roadmaps/" + roadmap.ID.String()
	topicsPath := roadmapPath + "/topics"
	topicPath := "/topics/" + topic.ID.String()
	requests := []struct {
		method, path, body string
		status             int
	}{
		{http.MethodPost, "/roadmaps", `{"title":"New roadmap"}`, http.StatusCreated},
		{http.MethodGet, roadmapPath, "", http.StatusOK},
		{http.MethodPatch, roadmapPath, `{"title":"Updated roadmap"}`, http.StatusOK},
		{http.MethodGet, topicsPath, "", http.StatusOK},
		{http.MethodPost, topicsPath, `{"title":"New topic"}`, http.StatusCreated},
		{http.MethodGet, topicPath, "", http.StatusOK},
		{http.MethodPatch, topicPath, `{"title":"Updated topic"}`, http.StatusOK},
		{http.MethodDelete, topicPath, "", http.StatusNoContent},
		{http.MethodDelete, roadmapPath, "", http.StatusNoContent},
	}
	for _, req := range requests {
		request(t, req.method, req.path, req.body, credentials.AccessToken, req.status)
	}

	missingSessionToken, err := manager.Issue(user.ID.String(), uuid.New().String(), time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	request(t, http.MethodGet, "/roadmaps", "", missingSessionToken, http.StatusUnauthorized)
	request(t, http.MethodGet, "/roadmaps", "", "", http.StatusUnauthorized)
	request(t, http.MethodPost, "/auth/logout", "", credentials.AccessToken, http.StatusNoContent)
	request(t, http.MethodGet, "/roadmaps", "", credentials.AccessToken, http.StatusUnauthorized)
	request(t, http.MethodPost, "/auth/logout", "", credentials.AccessToken, http.StatusUnauthorized)
}
