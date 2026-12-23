package postgres

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type RoadmapRepository struct {
	pool *pgxpool.Pool
}

func NewRoadmapRepository(pool *pgxpool.Pool) *RoadmapRepository {
	return &RoadmapRepository{
		pool: pool,
	}
}

func scanRoadmap(row pgx.Row) (domain.Roadmap, error) {
	var roadmap domain.Roadmap
	err := row.Scan(&roadmap.ID, &roadmap.UserID, &roadmap.Title, &roadmap.Description, &roadmap.CreatedAt, &roadmap.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Roadmap{}, application.ErrRoadmapNotFound
	}
	if err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}

func lockOwnedRoadmap(ctx context.Context, tx pgx.Tx, roadmapID, userID uuid.UUID) (domain.Roadmap, error) {
	return scanRoadmap(tx.QueryRow(ctx, `
		SELECT id, user_id, title, description, created_at, updated_at
		FROM roadmaps
		WHERE id = $1 AND user_id = $2
		FOR UPDATE
	`, roadmapID, userID))
}

// Record activity after the roadmap row has been locked. The timestamp also
// covers any modified topic and advances at PostgreSQL's microsecond precision.
func touchRoadmap(ctx context.Context, tx pgx.Tx, roadmapID, userID uuid.UUID, activityAt time.Time) error {
	result, err := tx.Exec(ctx, `
		UPDATE roadmaps
		SET updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp(), $3)
		WHERE id = $1 AND user_id = $2
	`, roadmapID, userID, activityAt)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return application.ErrRoadmapNotFound
	}
	return nil
}

func (r *RoadmapRepository) GetRoadmaps(
	ctx context.Context,
	userID uuid.UUID,
) ([]domain.Roadmap, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	query := `
		SELECT id, user_id, title, description, created_at, updated_at
		FROM roadmaps
		WHERE user_id = $1
		ORDER BY updated_at DESC, id
	`
	rows, err := tx.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	roadmaps := make([]domain.Roadmap, 0)
	for rows.Next() {
		roadmap, err := scanRoadmap(rows)
		if err != nil {
			return nil, err
		}
		roadmaps = append(roadmaps, roadmap)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	// Fetch all owned topics once, avoiding one database query per roadmap.
	topics, err := listUserTopics(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	byRoadmap := make(map[uuid.UUID][]domain.Topic)
	for _, topic := range topics {
		byRoadmap[topic.RoadmapID] = append(byRoadmap[topic.RoadmapID], topic)
	}
	for i := range roadmaps {
		roadmaps[i].Progress, _ = domain.CalculateProgress(byRoadmap[roadmaps[i].ID])
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return roadmaps, nil
}

func (r *RoadmapRepository) GetRoadmap(
	ctx context.Context,
	roadmapID uuid.UUID,
	userID uuid.UUID,
) (domain.Roadmap, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return domain.Roadmap{}, err
	}
	defer tx.Rollback(ctx)
	query := `
		SELECT id, user_id, title, description, created_at, updated_at
		FROM roadmaps
		WHERE id = $1 AND user_id = $2
	`
	roadmap, err := scanRoadmap(tx.QueryRow(ctx, query, roadmapID, userID))
	if err != nil {
		return domain.Roadmap{}, err
	}
	roadmap.Progress, err = roadmapProgress(ctx, tx, roadmapID)
	if err != nil {
		return domain.Roadmap{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}

func (r *RoadmapRepository) CreateRoadmap(
	ctx context.Context,
	roadmap domain.Roadmap,
) (domain.Roadmap, error) {
	query := `
		INSERT INTO roadmaps (user_id, title, description) 
		VALUES ($1, $2, $3)
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	return scanRoadmap(r.pool.QueryRow(ctx, query, roadmap.UserID, roadmap.Title, roadmap.Description))
}

func (r *RoadmapRepository) UpdateRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
	patch application.MetadataPatch,
) (domain.Roadmap, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Roadmap{}, err
	}
	defer tx.Rollback(ctx)
	roadmap, err := lockOwnedRoadmap(ctx, tx, roadmapID, userID)
	if err != nil {
		return domain.Roadmap{}, err
	}
	title, description, changed := patch.Apply(roadmap.Title, roadmap.Description)
	if changed {
		roadmap, err = scanRoadmap(tx.QueryRow(ctx, `
			UPDATE roadmaps
			SET title = $1, description = $2,
				updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE id = $3 AND user_id = $4
			RETURNING id, user_id, title, description, created_at, updated_at
		`, title, description, roadmapID, userID))
		if err != nil {
			return domain.Roadmap{}, err
		}
	}
	roadmap.Progress, err = roadmapProgress(ctx, tx, roadmapID)
	if err != nil {
		return domain.Roadmap{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}

func (r *RoadmapRepository) DeleteRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
) (domain.Roadmap, error) {
	query := `
		DELETE FROM roadmaps
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	return scanRoadmap(r.pool.QueryRow(ctx, query, roadmapID, userID))
}
