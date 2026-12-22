package postgres

import (
	"context"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// authDB is implemented by both the database pool and a transaction.
type authDB interface {
	Begin(context.Context) (pgx.Tx, error)
	QueryRow(context.Context, string, ...any) pgx.Row
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

type LoginTransaction struct {
	pool *pgxpool.Pool
}

var _ application.LoginTransaction = (*LoginTransaction)(nil)

func NewLoginTransaction(pool *pgxpool.Pool) *LoginTransaction {
	return &LoginTransaction{pool: pool}
}

func (r *LoginTransaction) WithinTransaction(ctx context.Context, login func(application.UserRepository, application.AuthSessionRepository) error) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := login(&UserRepository{pool: tx}, &AuthSessionRepository{pool: tx}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
