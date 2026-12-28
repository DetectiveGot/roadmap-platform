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

func (r * RoadmapRepository) CreateFromList(
	ctx context.Context,
	userID uuid.UUID,
	roadmap domain.Roadmap,
	topics []domain.Topic,
	dependencies []domain.Dependency,
) (domain.Roadmap, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Roadmap{}, err
	}
	defer tx.Rollback(ctx)
	query := `
		INSERT INTO roadmaps (user_id, title, description) 
		VALUES ($1, $2, $3)
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	createdRoadmap, err := scanRoadmap(tx.QueryRow(ctx, query, userID, roadmap.Title, roadmap.Description))
	if err != nil {
		return domain.Roadmap{}, err
	}
	byID := make(map[uuid.UUID]domain.Topic, len(topics))
	for _, topic := range topics {
		if topic.ParentID != nil {
			err := application.ValidateTopicParent(createdRoadmap.ID, *topic.ParentID, func(id uuid.UUID) (domain.Topic, error) {
				return scanTopic(tx.QueryRow(ctx, ownedTopicQuery, id, userID))
			})
			if err != nil {
				return domain.Roadmap{}, err
			}
			if _, err := clearParentStatus(ctx, tx, createdRoadmap.ID, *topic.ParentID); err != nil {
				return domain.Roadmap{}, err
			}
		}

		topic.RoadmapID = createdRoadmap.ID
		byID[topic.ID] = topic

		_, err := scanTopic(tx.QueryRow(ctx, `
			INSERT INTO topics (
				id, roadmap_id, parent_id, title, description, status, created_at, updated_at
			)
			VALUES ($1, $2, $3, $4, $5, 'not_started', statement_timestamp(), statement_timestamp())
			RETURNING id, roadmap_id, parent_id, title,
					description, status, created_at, updated_at
		`, topic.ID, createdRoadmap.ID, topic.ParentID, topic.Title, topic.Description))
		if err != nil {
			return domain.Roadmap{}, err
		}
	}
	memDependencies := make([]domain.Dependency, 0, len(dependencies))
	for _, dependency := range dependencies {
		prerequisite := byID[dependency.PrerequisiteID]
		dependent := byID[dependency.DependentID]
		if err := application.ValidateDependencyTopics(createdRoadmap.ID, prerequisite, dependent); err != nil {
			return domain.Roadmap{}, err
		}
		if err := application.ValidateDependencyGraph(memDependencies, dependency.PrerequisiteID, dependency.DependentID); err != nil {
			return domain.Roadmap{}, err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO dependencies (prerequisite_id, dependent_id, created_at)
			VALUES ($1, $2, statement_timestamp())
			ON CONFLICT (prerequisite_id, dependent_id) DO NOTHING
		`, dependency.PrerequisiteID, dependency.DependentID)
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Roadmap{}, application.ErrDependencyAlreadyExists
		}
		if err != nil {
			return domain.Roadmap{}, err
		}
		memDependencies = append(memDependencies, dependency)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Roadmap{}, err
	}
	return createdRoadmap, nil
}