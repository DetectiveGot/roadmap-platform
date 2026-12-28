package main

import (
	"errors"
	"strings"
	"testing"
)

func TestStartupFailureDoesNotExposeCredentials(t *testing.T) {
	const marker = "synthetic-test-credential-marker"
	t.Setenv("APP_ENV", "development")
	t.Setenv("FRONTEND_ORIGIN", "http://localhost:3000")
	t.Setenv("GOOGLE_REDIRECT_URL", "http://localhost:8081/api/v1/auth/google/callback")
	t.Setenv("COOKIE_SAMESITE", "Lax")
	// A malformed connection string can defeat best-effort driver redaction.
	// No database connection or Google request is needed to exercise this path.
	t.Setenv("DATABASE_URL", "host=localhost password = '"+marker+"' malformed")
	err := run()
	if err == nil || !strings.Contains(err.Error(), "failed to connect to database") || !strings.Contains(err.Error(), "error_type=") {
		t.Fatal("expected a safe, diagnosable database startup failure")
	}
	if strings.Contains(err.Error(), marker) || strings.Contains(err.Error(), "password =") {
		t.Fatal("startup failure exposed connection credentials")
	}
	for _, stage := range []string{"Google provider initialization", "JWT initialization", "listen"} {
		message := startupFailure(stage, errors.New(marker)).Error()
		if !strings.Contains(message, stage) || strings.Contains(message, marker) {
			t.Fatal("startup failure did not preserve safe stage or leaked raw error")
		}
	}
}
