package httpserver

import (
	"errors"
	"log"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/diagnostics"
	"github.com/gofiber/fiber/v3"
)

func New(frontendOrigin string) *fiber.App {
	return fiber.New(fiber.Config{
		ErrorHandler: func(c fiber.Ctx, err error) error {
			status := fiber.StatusInternalServerError
			var fiberErr *fiber.Error
			if errors.As(err, &fiberErr) && fiberErr != nil {
				status = fiberErr.Code
			}
			if status == fiber.StatusRequestEntityTooLarge {
				// A request refused before routing must still be readable by the
				// trusted frontend, even if the CORS middleware did not run.
				c.Vary(fiber.HeaderOrigin)
				if frontendOrigin != "" && c.Get(fiber.HeaderOrigin) == frontendOrigin {
					c.Set(fiber.HeaderAccessControlAllowOrigin, frontendOrigin)
					c.Set(fiber.HeaderAccessControlAllowCredentials, "true")
				}
				return c.Status(status).JSON(fiber.Map{
					"code":    "PAYLOAD_TOO_LARGE",
					"message": "The request body exceeds the 4 MiB limit.",
				})
			}
			if status >= fiber.StatusInternalServerError {
				LogUnexpectedError(c, err)
				return c.Status(status).JSON(fiber.Map{
					"code":    "INTERNAL_ERROR",
					"message": "An unexpected error occurred.",
				})
			}
			return fiber.DefaultErrorHandler(c, err)
		},
	})
}

func LogUnexpectedError(c fiber.Ctx, err error) {
	method, path := "unmatched", "unmatched"
	// Fiber's fallback route for an error before routing contains the raw
	// request path. Only log templates belonging to registered handlers.
	if route := c.Route(); route != nil && len(route.Handlers) > 0 {
		method, path = route.Method, route.Path
	}
	log.Printf("unexpected API error method=%q route=%q %s", method, path, diagnostics.ErrorSummary(err))
}
