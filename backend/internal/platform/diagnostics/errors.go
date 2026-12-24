package diagnostics

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
)

// ErrorSummary describes an error without using its message. Driver and
// provider errors may contain credentials, query data or personal information.
func ErrorSummary(err error) string {
	cause := err
	for next := errors.Unwrap(cause); next != nil; next = errors.Unwrap(cause) {
		cause = next
	}
	summary := fmt.Sprintf("error_type=%T cause_type=%T", err, cause)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr != nil && validSQLState(pgErr.Code) {
		summary += " sqlstate=" + pgErr.Code
	}
	if errors.Is(err, context.DeadlineExceeded) {
		summary += " deadline_exceeded=true"
	} else if errors.Is(err, context.Canceled) {
		summary += " canceled=true"
	}
	return summary
}

func validSQLState(code string) bool {
	return len(code) == 5 && strings.IndexFunc(code, func(r rune) bool {
		return !(r >= '0' && r <= '9' || r >= 'A' && r <= 'Z')
	}) == -1
}
