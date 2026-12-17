package main

import (
	"context"
	"fmt"
	"log"
	"time"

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
	app := fiber.New()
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
