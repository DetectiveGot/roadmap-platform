package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// OAuthSessionRepository keeps unfinished Google sign-ins in the database, so
// any running copy of the backend can finish a sign-in that another one started.
type OAuthSessionRepository struct {
	pool authDB
}

var _ application.OAuthSessionStore = (*OAuthSessionRepository)(nil)

func NewOAuthSessionRepository(pool *pgxpool.Pool) *OAuthSessionRepository {
	return &OAuthSessionRepository{
		pool: pool,
	}
}

func (r *OAuthSessionRepository) Save(
	ctx context.Context,
	id string,
	session application.OAuthSession,
) error {
	now := time.Now()
	if id == "" ||
		session.State == "" ||
		session.Nonce == "" ||
		session.CodeVerifier == "" ||
		!session.ExpiresAt.After(now) {
		return application.ErrInvalidOAuthSession
	}

	// Remove sign-ins that were never finished, so the table stays small.
	_, err := r.pool.Exec(ctx, `
		DELETE FROM oauth_sessions
		WHERE expires_at <= $1
	`, now)
	if err != nil {
		return err
	}

	result, err := r.pool.Exec(ctx, `
		INSERT INTO oauth_sessions (id, state, nonce, code_verifier, expires_at)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (id) DO NOTHING
	`, id, session.State, session.Nonce, session.CodeVerifier, session.ExpiresAt)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return application.ErrOAuthSessionExists
	}
	return nil
}

// Consume finds and deletes the sign-in in one query, so it can be used only
// once, even when two requests arrive together. A wrong state deletes nothing.
func (r *OAuthSessionRepository) Consume(
	ctx context.Context,
	id string,
	state string,
) (application.OAuthSession, error) {
	var session application.OAuthSession
	err := r.pool.QueryRow(ctx, `
		DELETE FROM oauth_sessions
		WHERE id = $1 AND state = $2 AND expires_at > $3
		RETURNING state, nonce, code_verifier, expires_at
	`, id, state, time.Now()).Scan(
		&session.State,
		&session.Nonce,
		&session.CodeVerifier,
		&session.ExpiresAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return application.OAuthSession{}, application.ErrInvalidOAuthSession
	}
	if err != nil {
		return application.OAuthSession{}, err
	}
	return session, nil
}
