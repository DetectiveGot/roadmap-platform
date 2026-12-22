package postgres

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AuthSessionRepository struct {
	pool authDB
}

func NewAuthSessionRepository(
	pool *pgxpool.Pool,
) *AuthSessionRepository {
	return &AuthSessionRepository{
		pool: pool,
	}
}

func (r *AuthSessionRepository) CreateWithRefreshToken(
	ctx context.Context,
	userID uuid.UUID,
	tokenHash string,
	expiresAt time.Time,
	prepare func(domain.AuthSession) error,
) (domain.AuthSession, error) {
	var createdSession domain.AuthSession
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.AuthSession{}, err
	}
	defer tx.Rollback(ctx)
	query := `
		INSERT INTO auth_sessions (user_id, expires_at)
		VALUES ($1, $2)
		RETURNING id, user_id, created_at, expires_at, revoked_at
	`
	err = tx.QueryRow(ctx, query, userID.String(), expiresAt).Scan(
		&createdSession.ID,
		&createdSession.UserID,
		&createdSession.CreatedAt,
		&createdSession.ExpiresAt,
		&createdSession.RevokedAt,
	)
	if err != nil {
		return domain.AuthSession{}, err
	}
	refreshTokenQuery := `
		INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`
	_, err = tx.Exec(ctx, refreshTokenQuery, createdSession.ID, tokenHash, expiresAt)
	if err != nil {
		return domain.AuthSession{}, err
	}
	if err := prepare(createdSession); err != nil {
		return domain.AuthSession{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return domain.AuthSession{}, err
	}
	return createdSession, nil
}

func (r *AuthSessionRepository) RevokeSession(
	ctx context.Context,
	sessionID uuid.UUID,
) (domain.AuthSession, error) {
	query := `
		UPDATE auth_sessions a
		SET revoked_at = COALESCE(a.revoked_at, now())
		WHERE a.id=$1
		RETURNING a.id, a.user_id, a.created_at, a.expires_at, a.revoked_at
	`
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.AuthSession{}, err
	}
	defer tx.Rollback(ctx)
	var authSession domain.AuthSession
	err = tx.QueryRow(ctx, query, sessionID).Scan(
		&authSession.ID,
		&authSession.UserID,
		&authSession.CreatedAt,
		&authSession.ExpiresAt,
		&authSession.RevokedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AuthSession{}, application.ErrAuthSessionNotFound
	}
	if err != nil {
		return domain.AuthSession{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return domain.AuthSession{}, err
	}
	return authSession, nil
}

func (r *AuthSessionRepository) GetAuthSession(
	ctx context.Context,
	sessionID uuid.UUID,
) (domain.AuthSession, error) {
	query := `
		SELECT id, user_id, created_at, expires_at, revoked_at
		FROM auth_sessions
		WHERE id=$1
	`
	var authSession domain.AuthSession
	err := r.pool.QueryRow(ctx, query, sessionID).Scan(
		&authSession.ID,
		&authSession.UserID,
		&authSession.CreatedAt,
		&authSession.ExpiresAt,
		&authSession.RevokedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AuthSession{}, application.ErrAuthSessionNotFound
	}
	if err != nil {
		return domain.AuthSession{}, err
	}
	return authSession, nil
}

func (r *AuthSessionRepository) RotateRefreshToken(
	ctx context.Context,
	oldTokenHash string,
	newTokenHash string,
	prepare func(domain.AuthSession) error,
) (domain.AuthSession, error) {
	return r.withRefreshSession(ctx, oldTokenHash, func(tx pgx.Tx, session domain.AuthSession) error {
		if err := prepare(session); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			UPDATE refresh_tokens
			SET used_at = $2
			WHERE token_hash = $1
		`, oldTokenHash, time.Now())
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
			VALUES ($1, $2, $3)
		`, session.ID, newTokenHash, session.ExpiresAt)
		return err
	})
}

func (r *AuthSessionRepository) RevokeByRefreshToken(ctx context.Context, tokenHash string) error {
	_, err := r.withRefreshSession(ctx, tokenHash, func(tx pgx.Tx, session domain.AuthSession) error {
		_, err := tx.Exec(ctx, `UPDATE auth_sessions SET revoked_at = $2 WHERE id = $1`, session.ID, time.Now())
		return err
	})
	return err
}

// withRefreshSession serializes refresh and logout using the same session-then-token lock order.
func (r *AuthSessionRepository) withRefreshSession(ctx context.Context, tokenHash string, use func(pgx.Tx, domain.AuthSession) error) (domain.AuthSession, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.AuthSession{}, err
	}
	defer tx.Rollback(ctx)

	var sessionID uuid.UUID
	err = tx.QueryRow(ctx, `
        SELECT session_id
        FROM refresh_tokens
        WHERE token_hash = $1
    `, tokenHash).Scan(&sessionID)

	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}
	if err != nil {
		return domain.AuthSession{}, err
	}

	var authSession domain.AuthSession
	err = tx.QueryRow(ctx, `
        SELECT id, user_id, created_at, expires_at, revoked_at
        FROM auth_sessions
        WHERE id = $1
        FOR UPDATE
    `, sessionID).Scan(
		&authSession.ID,
		&authSession.UserID,
		&authSession.CreatedAt,
		&authSession.ExpiresAt,
		&authSession.RevokedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}
	if err != nil {
		return domain.AuthSession{}, err
	}

	var expiresAt time.Time
	var usedAt *time.Time

	err = tx.QueryRow(ctx, `
        SELECT expires_at, used_at
        FROM refresh_tokens
        WHERE token_hash = $1 AND session_id = $2
        FOR UPDATE
    `, tokenHash, sessionID).Scan(
		&expiresAt,
		&usedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}
	if err != nil {
		return domain.AuthSession{}, err
	}

	now := time.Now()

	if authSession.RevokedAt != nil || !authSession.ExpiresAt.After(now) {
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}

	if usedAt != nil {
		_, err = tx.Exec(ctx, `
            UPDATE auth_sessions
            SET revoked_at = $2
            WHERE id = $1
        `, sessionID, now)

		if err != nil {
			return domain.AuthSession{}, err
		}
		if err = tx.Commit(ctx); err != nil {
			return domain.AuthSession{}, err
		}
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}

	if !expiresAt.After(now) {
		return domain.AuthSession{}, application.ErrInvalidRefreshToken
	}
	if err := use(tx, authSession); err != nil {
		return domain.AuthSession{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return domain.AuthSession{}, err
	}

	return authSession, nil
}
