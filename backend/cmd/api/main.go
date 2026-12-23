package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/google"
	authhttp "github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/http"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/memory"
	authpostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/postgres"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	authapp "github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/config"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/database"

	roadmaphttp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/http"
	roadmappostgres "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/adapter/postgres"
	roadmapapp "github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"

	"github.com/gofiber/fiber/v3"
)

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	cancel()
	if err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}
	defer pool.Close()
	userRepo := authpostgres.NewUserRepository(pool)
	sessionRepo := authpostgres.NewAuthSessionRepository(pool)

	accessTokenManager, err := token.NewAccessTokenManager(cfg.JWTSecret)
	if err != nil {
		return fmt.Errorf("failed to initialize access token manager: %w", err)
	}
	refreshTokenManager := token.NewRefreshTokenManager()
	sessionService := authapp.NewSessionService(
		sessionRepo,
		accessTokenManager,
		refreshTokenManager,
	)
	roadmapRepo := roadmappostgres.NewRoadmapRepository(pool)
	roadmapService := roadmapapp.NewRoadmapService(roadmapRepo)

	topicRepo := roadmappostgres.NewTopicRepository(pool)
	topicService := roadmapapp.NewTopicService(topicRepo)
	dependencyRepo := roadmappostgres.NewDependencyRepository(pool)
	dependencyService := roadmapapp.NewDependencyService(dependencyRepo)
	workspaceRepo := roadmappostgres.NewWorkspaceRepository(pool)
	workspaceService := roadmapapp.NewWorkspaceService(workspaceRepo)

	userService := authapp.NewService(userRepo)
	providerCtx, cancelProvider := context.WithTimeout(
		context.Background(),
		10*time.Second,
	)
	googleProvider, err := google.NewProvider(
		providerCtx,
		cfg.GoogleClientID,
		cfg.GoogleClientSecret,
		cfg.GoogleRedirectURL,
	)
	cancelProvider()
	if err != nil {
		return fmt.Errorf("failed to initialize Google provider: %w", err)
	}
	oauthStore := memory.NewOAuthSessionStore()
	googleLoginService := authapp.NewGoogleLoginService(
		googleProvider,
		oauthStore,
		sessionService,
		authpostgres.NewLoginTransaction(pool),
	)
	app := fiber.New()
	authHandler := authhttp.NewHandler(
		googleLoginService,
		sessionService,
		userService,
		authhttp.Config{
			FrontendURL: cfg.FrontendURL, FrontendOrigin: cfg.FrontendOrigin,
			SecureCookies: cfg.SecureCookies, CookieSameSite: cfg.CookieSameSite,
		},
	)
	roadmapHandler := roadmaphttp.NewHandler(roadmapService)
	topicHandler := roadmaphttp.NewTopicHandler(topicService)
	dependencyHandler := roadmaphttp.NewDependencyHandler(dependencyService)
	workspaceHandler := roadmaphttp.NewWorkspaceHandler(workspaceService)

	app.Use(authHandler.CORS())
	api := app.Group("/api/v1", authHandler.CSRFProtection)

	authhttp.RouteHandler(api, authHandler)
	roadmaphttp.RouteHandler(
		api,
		roadmapHandler,
		topicHandler,
		dependencyHandler,
		workspaceHandler,
		authHandler.AuthMiddleware,
	)
	app.Get("/health", func(c fiber.Ctx) error {
		return c.Status(fiber.StatusOK).JSON(fiber.Map{
			"status": "ok",
		})
	})
	return app.Listen(":" + cfg.Port)
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
