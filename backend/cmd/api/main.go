package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/google"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/http"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/memory"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/postgres"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/adapter/token"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/config"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/database"
	"github.com/gofiber/fiber/v3"
)

func run() error {
	cfg := config.Load()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	cancel()
	if err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}
	defer pool.Close()
	userRepo := postgres.NewUserRepository(pool)
	sessionRepo := postgres.NewAuthSessionRepository(pool)
	
	accessTokenManager, err := token.NewAccessTokenManager(cfg.JWTSecret)
	if err != nil {
		return fmt.Errorf("failed to initialize access token manager: %w", err)
	}
	refreshTokenManager := token.NewRefreshTokenManager()
	sessionService := application.NewSessionService(
		sessionRepo,
		accessTokenManager,
		refreshTokenManager,
	)

	userService := application.NewService(userRepo)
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
	googleLoginService := application.NewGoogleLoginService(
		userService,
		googleProvider,
		oauthStore,
	)
	app := fiber.New()
	authHandler := http.NewHandler(
		googleLoginService,
		sessionService,
	)
	api := app.Group("api/v1")
	http.RouteHandler(api, authHandler)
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
