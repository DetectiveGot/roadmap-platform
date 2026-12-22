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
	if err != nil {
		return domain.AuthSession{}, err
	}
	return authSession, nil
}