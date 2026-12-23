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

type TopicRepository struct {
	pool *pgxpool.Pool
}

func NewTopicRepository(pool *pgxpool.Pool) *TopicRepository {
	return &TopicRepository{
		pool: pool,
	}
}

func scanTopic(row pgx.Row) (domain.Topic, error) {
	var topic domain.Topic

	err := row.Scan(
		&topic.ID,
		&topic.RoadmapID,
		&topic.ParentID,
		&topic.Title,
		&topic.Description,
		&topic.Status,
		&topic.CreatedAt,
		&topic.UpdatedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Topic{}, application.ErrTopicNotFound
	}

	if err != nil {
		return domain.Topic{}, err
	}

	return topic, nil
}

func lockTopicRoadmap(ctx context.Context, tx pgx.Tx, userID, topicID uuid.UUID) (uuid.UUID, error) {
	var roadmapID uuid.UUID
	err := tx.QueryRow(ctx, `
		SELECT r.id FROM roadmaps r
		JOIN topics t ON t.roadmap_id = r.id
		WHERE t.id = $1 AND r.user_id = $2
		FOR UPDATE OF r
	`, topicID, userID).Scan(&roadmapID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.UUID{}, application.ErrTopicNotFound
	}
	return roadmapID, err
}

const ownedTopicQuery = `
    SELECT t.id, t.roadmap_id, t.parent_id, t.title,
           t.description, t.status, t.created_at, t.updated_at
    FROM topics t
    JOIN roadmaps r ON r.id = t.roadmap_id
    WHERE t.id = $1 AND r.user_id = $2
`

func (r *TopicRepository) CreateTopic(
	ctx context.Context,
	userID uuid.UUID,
	topic domain.Topic,
) (domain.Topic, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)

	roadmap, err := lockOwnedRoadmap(ctx, tx, topic.RoadmapID, userID)
	if err != nil {
		return domain.Topic{}, err
	}

	var parentUpdatedAt time.Time
	if topic.ParentID != nil {
		// All ancestry reads happen after locking the owned roadmap. A parent in
		// another user's roadmap is indistinguishable from a missing parent.
		err := application.ValidateTopicParent(roadmap.ID, *topic.ParentID, func(id uuid.UUID) (domain.Topic, error) {
			return scanTopic(tx.QueryRow(ctx, ownedTopicQuery, id, userID))
		})
		if err != nil {
			return domain.Topic{}, err
		}
		// Receiving a first child converts a leaf to a derived-status parent.
		// Leave an already derived parent unchanged when adding further children.
		err = tx.QueryRow(ctx, `
			UPDATE topics p
			SET status = NULL,
				updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE p.id = $1 AND p.roadmap_id = $2
			  AND (p.status IS NOT NULL OR NOT EXISTS (
			      SELECT 1 FROM topics child WHERE child.parent_id = p.id
			  ))
			RETURNING updated_at
		`, *topic.ParentID, roadmap.ID).Scan(&parentUpdatedAt)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return domain.Topic{}, err
		}
	}

	createdTopic, err := scanTopic(tx.QueryRow(ctx, `
        INSERT INTO topics (
            roadmap_id, parent_id, title, description, status, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, 'not_started', statement_timestamp(), statement_timestamp())
        RETURNING id, roadmap_id, parent_id, title,
                  description, status, created_at, updated_at
    `, roadmap.ID, topic.ParentID, topic.Title, topic.Description))

	if err != nil {
		return domain.Topic{}, err
	}
	activityAt := createdTopic.UpdatedAt
	if parentUpdatedAt.After(activityAt) {
		activityAt = parentUpdatedAt
	}
	if err := touchRoadmap(ctx, tx, roadmap.ID, userID, activityAt); err != nil {
		return domain.Topic{}, err
	}
	createdTopic, err = evaluatedTopic(ctx, tx, roadmap.ID, createdTopic.ID)
	if err != nil {
		return domain.Topic{}, err
	}

	if err = tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}

	return createdTopic, nil
}

func (r *TopicRepository) GetTopics(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
) ([]domain.Topic, error) {
	// Check roadmap ownership and list topics from one consistent snapshot.
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	var exists bool

	err = tx.QueryRow(ctx, `
        SELECT EXISTS (
            SELECT 1 FROM roadmaps
            WHERE id = $1 AND user_id = $2
        )
    `, roadmapID, userID).Scan(&exists)

	if err != nil {
		return nil, err
	}

	if !exists {
		return nil, application.ErrRoadmapNotFound
	}

	topics, err := evaluatedTopics(ctx, tx, roadmapID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return topics, nil
}

func (r *TopicRepository) GetTopic(
	ctx context.Context,
	userID uuid.UUID,
	topicID uuid.UUID,
) (domain.Topic, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)
	topic, err := scanTopic(tx.QueryRow(ctx, ownedTopicQuery, topicID, userID))
	if err != nil {
		return domain.Topic{}, err
	}
	topic, err = evaluatedTopic(ctx, tx, topic.RoadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}
	return topic, nil
}

func lockedTopic(ctx context.Context, tx pgx.Tx, roadmapID, topicID uuid.UUID) (domain.Topic, error) {
	return scanTopic(tx.QueryRow(ctx, `
		SELECT id, roadmap_id, parent_id, title, description, status, created_at, updated_at
		FROM topics WHERE id = $1 AND roadmap_id = $2
		FOR UPDATE
	`, topicID, roadmapID))
}

func (r *TopicRepository) UpdateTopic(
	ctx context.Context,
	userID uuid.UUID,
	topicID uuid.UUID,
	patch application.MetadataPatch,
) (domain.Topic, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)

	roadmapID, err := lockTopicRoadmap(ctx, tx, userID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}

	topic, err := lockedTopic(ctx, tx, roadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	title, description, changed := patch.Apply(topic.Title, topic.Description)
	if changed {
		topic, err = scanTopic(tx.QueryRow(ctx, `
			UPDATE topics
			SET title = $1, description = $2,
				updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE id = $3 AND roadmap_id = $4
			RETURNING id, roadmap_id, parent_id, title, description, status, created_at, updated_at
		`, title, description, topicID, roadmapID))
		if err != nil {
			return domain.Topic{}, err
		}
		if err := touchRoadmap(ctx, tx, roadmapID, userID, topic.UpdatedAt); err != nil {
			return domain.Topic{}, err
		}
	}
	topic, err = evaluatedTopic(ctx, tx, roadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}

	if err = tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}

	return topic, nil
}

func (r *TopicRepository) UpdateLearningStatus(ctx context.Context, userID, topicID uuid.UUID, status domain.LearningStatus) (domain.Topic, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockTopicRoadmap(ctx, tx, userID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	topic, err := lockedTopic(ctx, tx, roadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	var hasChildren bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM topics WHERE parent_id = $1)`, topicID).Scan(&hasChildren); err != nil {
		return domain.Topic{}, err
	}
	if hasChildren {
		return domain.Topic{}, application.ErrTopicNotLeaf
	}
	if topic.Status == nil || *topic.Status != status {
		topic, err = scanTopic(tx.QueryRow(ctx, `
			UPDATE topics
			SET status = $1, updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE id = $2 AND roadmap_id = $3
			RETURNING id, roadmap_id, parent_id, title, description, status, created_at, updated_at
		`, status, topicID, roadmapID))
		if err != nil {
			return domain.Topic{}, err
		}
		if err := touchRoadmap(ctx, tx, roadmapID, userID, topic.UpdatedAt); err != nil {
			return domain.Topic{}, err
		}
	}
	topic, err = evaluatedTopic(ctx, tx, roadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}
	return topic, nil
}

func (r *TopicRepository) DeleteTopic(
	ctx context.Context,
	userID uuid.UUID,
	topicID uuid.UUID,
) (domain.Topic, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)

	roadmapID, err := lockTopicRoadmap(ctx, tx, userID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}

	deletedTopic, err := scanTopic(tx.QueryRow(ctx, `
        DELETE FROM topics
        WHERE id = $1 AND roadmap_id = $2
        RETURNING id, roadmap_id, parent_id, title,
                  description, status, created_at, updated_at
    `, topicID, roadmapID))

	if err != nil {
		return domain.Topic{}, err
	}

	activityAt := deletedTopic.UpdatedAt
	// Restore the parent to a leaf topic if its last child was deleted.
	if deletedTopic.ParentID != nil {
		var updatedAt time.Time
		err = tx.QueryRow(ctx, `
            UPDATE topics p
            SET status = 'not_started',
                updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
            WHERE p.id = $1
              AND p.roadmap_id = $2
              AND NOT EXISTS (
                  SELECT 1 FROM topics child
                  WHERE child.parent_id = p.id
              )
            RETURNING updated_at
        `, *deletedTopic.ParentID, roadmapID).Scan(&updatedAt)

		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return domain.Topic{}, err
		}
		if err == nil && updatedAt.After(activityAt) {
			activityAt = updatedAt
		}
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, activityAt); err != nil {
		return domain.Topic{}, err
	}

	if err = tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}

	return deletedTopic, nil
}
