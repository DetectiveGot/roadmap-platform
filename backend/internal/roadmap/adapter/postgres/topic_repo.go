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

func (r *TopicRepository) CreateTopic(
	ctx context.Context,
	userID uuid.UUID,
	topic domain.Topic,
) (domain.Topic, error) {
	if topic.ParentID != nil {
		return domain.Topic{}, application.ErrInvalidTopicParent
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Topic{}, err
	}
	defer tx.Rollback(ctx)

	roadmap, err := lockOwnedRoadmap(ctx, tx, topic.RoadmapID, userID)
	if err != nil {
		return domain.Topic{}, err
	}

	createdTopic, err := scanTopic(tx.QueryRow(ctx, `
        INSERT INTO topics (
            roadmap_id, title, description, status, created_at, updated_at
        )
        VALUES ($1, $2, $3, 'not_started', statement_timestamp(), statement_timestamp())
        RETURNING id, roadmap_id, parent_id, title,
                  description, status, created_at, updated_at
    `, roadmap.ID, topic.Title, topic.Description))

	if err != nil {
		return domain.Topic{}, err
	}
	if err := touchRoadmap(ctx, tx, roadmap.ID, userID, createdTopic.UpdatedAt); err != nil {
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

	query := `
        SELECT t.id, t.roadmap_id, t.parent_id, t.title,
               t.description, t.status, t.created_at, t.updated_at
        FROM topics t
        JOIN roadmaps r ON r.id = t.roadmap_id
        WHERE t.roadmap_id = $1 AND r.user_id = $2
        ORDER BY t.created_at, t.id
    `

	rows, err := tx.Query(ctx, query, roadmapID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	topics := make([]domain.Topic, 0)

	for rows.Next() {
		topic, err := scanTopic(rows)
		if err != nil {
			return nil, err
		}

		topics = append(topics, topic)
	}

	if err := rows.Err(); err != nil {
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
	query := `
        SELECT t.id, t.roadmap_id, t.parent_id, t.title,
               t.description, t.status, t.created_at, t.updated_at
        FROM topics t
        JOIN roadmaps r ON r.id = t.roadmap_id
        WHERE t.id = $1 AND r.user_id = $2
    `

	return scanTopic(
		r.pool.QueryRow(ctx, query, topicID, userID),
	)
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

	topic, err := scanTopic(tx.QueryRow(ctx, `
		SELECT id, roadmap_id, parent_id, title, description, status, created_at, updated_at
		FROM topics WHERE id = $1 AND roadmap_id = $2
		FOR UPDATE
	`, topicID, roadmapID))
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

	if err = tx.Commit(ctx); err != nil {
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
