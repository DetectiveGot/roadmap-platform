package diagnostics

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestErrorSummaryRedactsMessages(t *testing.T) {
	const marker = "synthetic-sensitive-test-data"
	err := fmt.Errorf("%s: %w", marker, &pgconn.PgError{Code: "22008", Message: marker, Detail: marker, Hint: marker})
	summary := ErrorSummary(err)
	if strings.Contains(summary, marker) || !strings.Contains(summary, "sqlstate=22008") || !strings.Contains(summary, "cause_type=*pgconn.PgError") {
		t.Fatal("expected safe PostgreSQL error diagnostics")
	}
	if summary := ErrorSummary(&pgconn.PgError{Code: marker, Message: marker}); strings.Contains(summary, marker) || strings.Contains(summary, "sqlstate=") {
		t.Fatal("invalid SQLSTATE was logged")
	}
	if summary := ErrorSummary(fmt.Errorf("%s: %w", marker, context.DeadlineExceeded)); strings.Contains(summary, marker) || !strings.Contains(summary, "deadline_exceeded=true") {
		t.Fatal("expected safe timeout diagnostic")
	}
}
