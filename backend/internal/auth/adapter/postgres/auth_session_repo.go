package postgres

import (
	"context"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AuthSessionRepository struct {
	pool *pgxpool.Pool
}

func (r *AuthSessionRepository) CreateWithRefreshToken(
	ctx context.Context,
	userID uuid.UUID,
	tokenHash string,
	expiresAt time.Time,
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
	if err = tx.Commit(ctx); err != nil {
		return domain.AuthSession{}, err
	}
	return createdSession, nil
}