package postgres

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5"
)

func scanResource(row pgx.Row) (domain.LearningResource, error) {
	var resource domain.LearningResource
	err := row.Scan(&resource.ID, &resource.TopicID, &resource.Title, &resource.URL, &resource.CreatedAt, &resource.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.LearningResource{}, application.ErrResourceNotFound
	}
	return resource, err
}

const ownedResourceQuery = `
	SELECT l.id, l.topic_id, l.title, l.url, l.created_at, l.updated_at
	FROM learning_resources l JOIN topics t ON t.id = l.topic_id
	JOIN roadmaps r ON r.id = t.roadmap_id
	WHERE l.id = $1 AND r.user_id = $2
`

func lockResourceRoadmap(ctx context.Context, tx pgx.Tx, userID, resourceID uuid.UUID) (uuid.UUID, error) {
	var roadmapID uuid.UUID
	err := tx.QueryRow(ctx, `
		SELECT r.id FROM learning_resources l JOIN topics t ON t.id = l.topic_id
		JOIN roadmaps r ON r.id = t.roadmap_id
		WHERE l.id = $1 AND r.user_id = $2 FOR UPDATE OF r
	`, resourceID, userID).Scan(&roadmapID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.UUID{}, application.ErrResourceNotFound
	}
	return roadmapID, err
}

func (r *WorkspaceRepository) GetResource(ctx context.Context, userID, resourceID uuid.UUID) (domain.LearningResource, error) {
	return scanResource(r.pool.QueryRow(ctx, ownedResourceQuery, resourceID, userID))
}

func (r *WorkspaceRepository) ListResources(ctx context.Context, userID, topicID uuid.UUID) ([]domain.LearningResource, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err := scanTopic(tx.QueryRow(ctx, ownedTopicQuery, topicID, userID)); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `
		SELECT id, topic_id, title, url, created_at, updated_at
		FROM learning_resources WHERE topic_id = $1 ORDER BY created_at, id
	`, topicID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	resources := make([]domain.LearningResource, 0)
	for rows.Next() {
		resource, err := scanResource(rows)
		if err != nil {
			return nil, err
		}
		resources = append(resources, resource)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return resources, nil
}

func (r *WorkspaceRepository) CreateResource(ctx context.Context, userID, topicID uuid.UUID, title, rawURL string) (domain.LearningResource, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return domain.LearningResource{}, err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockWorkspaceTopic(ctx, tx, userID, topicID)
	if err != nil {
		return domain.LearningResource{}, err
	}
	resource, err := scanResource(tx.QueryRow(ctx, `
		INSERT INTO learning_resources (topic_id, title, url, created_at, updated_at)
		VALUES ($1, $2, $3, statement_timestamp(), statement_timestamp())
		RETURNING id, topic_id, title, url, created_at, updated_at
	`, topicID, title, rawURL))
	if err != nil {
		return domain.LearningResource{}, err
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, resource.UpdatedAt); err != nil {
		return domain.LearningResource{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.LearningResource{}, err
	}
	return resource, nil
}

func (r *WorkspaceRepository) UpdateResource(ctx context.Context, userID, resourceID uuid.UUID, patch application.ResourcePatch) (domain.LearningResource, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return domain.LearningResource{}, err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockResourceRoadmap(ctx, tx, userID, resourceID)
	if err != nil {
		return domain.LearningResource{}, err
	}
	// Read the current fields after locking so concurrent disjoint patches
	// merge without losing either change, and deleted resources return 404.
	resource, err := scanResource(tx.QueryRow(ctx, ownedResourceQuery, resourceID, userID))
	if err != nil {
		return domain.LearningResource{}, err
	}
	title, rawURL, changed := patch.Apply(resource.Title, resource.URL)
	if changed {
		resource, err = scanResource(tx.QueryRow(ctx, `
			UPDATE learning_resources SET title = $1, url = $2,
				updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE id = $3 RETURNING id, topic_id, title, url, created_at, updated_at
		`, title, rawURL, resourceID))
		if err != nil {
			return domain.LearningResource{}, err
		}
		if err := touchRoadmap(ctx, tx, roadmapID, userID, resource.UpdatedAt); err != nil {
			return domain.LearningResource{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.LearningResource{}, err
	}
	return resource, nil
}

func (r *WorkspaceRepository) DeleteResource(ctx context.Context, userID, resourceID uuid.UUID) error {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockResourceRoadmap(ctx, tx, userID, resourceID)
	if err != nil {
		return err
	}
	var updatedAt time.Time
	err = tx.QueryRow(ctx, `
		DELETE FROM learning_resources l USING topics t
		WHERE l.id = $1 AND l.topic_id = t.id AND t.roadmap_id = $2
		RETURNING l.updated_at
	`, resourceID, roadmapID).Scan(&updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return application.ErrResourceNotFound
	}
	if err != nil {
		return err
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, updatedAt); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
