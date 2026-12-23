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

type DependencyRepository struct {
	pool *pgxpool.Pool
}

func NewDependencyRepository(pool *pgxpool.Pool) *DependencyRepository {
	return &DependencyRepository{pool: pool}
}

// Both endpoints must belong to the requested roadmap. The caller must check
// its ownership in the same transaction before using this query.
func listDependencies(ctx context.Context, tx pgx.Tx, roadmapID uuid.UUID) ([]domain.Dependency, error) {
	rows, err := tx.Query(ctx, `
		SELECT d.prerequisite_id, d.dependent_id, d.created_at
		FROM dependencies d
		JOIN topics p ON p.id = d.prerequisite_id
		JOIN topics t ON t.id = d.dependent_id
		WHERE p.roadmap_id = $1 AND t.roadmap_id = $1
		ORDER BY d.created_at, d.prerequisite_id, d.dependent_id
	`, roadmapID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	dependencies := make([]domain.Dependency, 0)
	for rows.Next() {
		var dependency domain.Dependency
		if err := rows.Scan(&dependency.PrerequisiteID, &dependency.DependentID, &dependency.CreatedAt); err != nil {
			return nil, err
		}
		dependencies = append(dependencies, dependency)
	}
	return dependencies, rows.Err()
}

func (r *DependencyRepository) GetDependencies(ctx context.Context, userID, roadmapID uuid.UUID) ([]domain.Dependency, error) {
	// Ownership and edges must be read from the same snapshot.
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	var exists bool
	err = tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM roadmaps WHERE id = $1 AND user_id = $2)`, roadmapID, userID).Scan(&exists)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, application.ErrRoadmapNotFound
	}
	dependencies, err := listDependencies(ctx, tx, roadmapID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return dependencies, nil
}

func (r *DependencyRepository) CreateDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) (domain.Dependency, error) {
	// READ COMMITTED ensures that validation sees commits made by mutations
	// that held the roadmap lock before this one.
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return domain.Dependency{}, err
	}
	defer tx.Rollback(ctx)
	if _, err := lockOwnedRoadmap(ctx, tx, roadmapID, userID); err != nil {
		return domain.Dependency{}, err
	}
	prerequisite, err := scanTopic(tx.QueryRow(ctx, ownedTopicQuery, prerequisiteID, userID))
	if err != nil {
		return domain.Dependency{}, err
	}
	dependent, err := scanTopic(tx.QueryRow(ctx, ownedTopicQuery, dependentID, userID))
	if err != nil {
		return domain.Dependency{}, err
	}
	if err := application.ValidateDependencyTopics(roadmapID, prerequisite, dependent); err != nil {
		return domain.Dependency{}, err
	}
	dependencies, err := listDependencies(ctx, tx, roadmapID)
	if err != nil {
		return domain.Dependency{}, err
	}
	if err := application.ValidateDependencyGraph(dependencies, prerequisiteID, dependentID); err != nil {
		return domain.Dependency{}, err
	}
	var dependency domain.Dependency
	err = tx.QueryRow(ctx, `
		INSERT INTO dependencies (prerequisite_id, dependent_id, created_at)
		VALUES ($1, $2, statement_timestamp())
		ON CONFLICT (prerequisite_id, dependent_id) DO NOTHING
		RETURNING prerequisite_id, dependent_id, created_at
	`, prerequisiteID, dependentID).Scan(&dependency.PrerequisiteID, &dependency.DependentID, &dependency.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Dependency{}, application.ErrDependencyAlreadyExists
	}
	if err != nil {
		return domain.Dependency{}, err
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, dependency.CreatedAt); err != nil {
		return domain.Dependency{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Dependency{}, err
	}
	return dependency, nil
}

func (r *DependencyRepository) DeleteDependency(ctx context.Context, userID, roadmapID, prerequisiteID, dependentID uuid.UUID) error {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := lockOwnedRoadmap(ctx, tx, roadmapID, userID); err != nil {
		return err
	}
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		DELETE FROM dependencies d USING topics p, topics t
		WHERE d.prerequisite_id = $2 AND d.dependent_id = $3
		  AND p.id = d.prerequisite_id AND t.id = d.dependent_id
		  AND p.roadmap_id = $1 AND t.roadmap_id = $1
		RETURNING d.created_at
	`, roadmapID, prerequisiteID, dependentID).Scan(&createdAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return application.ErrDependencyNotFound
	}
	if err != nil {
		return err
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, createdAt); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
