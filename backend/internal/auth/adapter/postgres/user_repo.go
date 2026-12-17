package postgres

import (
	"context"
	"errors"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type UserRepository struct {
	pool *pgxpool.Pool
}

var _ application.UserRepository = (*UserRepository)(nil)

func NewUserRepository(pool *pgxpool.Pool) *UserRepository {
	return &UserRepository{
		pool: pool,
	}
}

func scanUser(row pgx.Row) (domain.User, error) {
	var user domain.User

	err := row.Scan(
		&user.ID,
		&user.GoogleSub,
		&user.Email,
		&user.Name,
		&user.CreatedAt,
		&user.UpdatedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, application.ErrUserNotFound
	}
	if err != nil {
		return domain.User{}, err
	}
	return user, nil
}

func (r *UserRepository) FindByGoogleSub(
	ctx context.Context,
	googleSub string,
) (domain.User, error) {
	query := "SELECT id, google_sub, email, name, created_at, updated_at FROM users WHERE google_sub=$1"
	return scanUser(r.pool.QueryRow(ctx, query, googleSub))
}

func (r *UserRepository) FindByID(
	ctx context.Context,
	userID uuid.UUID,
) (domain.User, error) {
	query := "SELECT id, google_sub, email, name, created_at, updated_at FROM users WHERE id=$1"
	return scanUser(r.pool.QueryRow(ctx, query, userID))
}

func (r *UserRepository) Create(
	ctx context.Context,
	user domain.User,
) (domain.User, error) {
	query := `
		INSERT INTO users(google_sub, email, name)
		VALUES ($1, $2, $3)
		ON CONFLICT(google_sub) DO NOTHING
		RETURNING id, google_sub, email, name, created_at, updated_at
	`
	createdUser, err := scanUser(r.pool.QueryRow(
		ctx,
		query,
		user.GoogleSub,
		user.Email,
		user.Name,
	))

	if errors.Is(err, application.ErrUserNotFound) {
		return domain.User{}, application.ErrUserAlreadyExists
	}

	return createdUser, err
}
