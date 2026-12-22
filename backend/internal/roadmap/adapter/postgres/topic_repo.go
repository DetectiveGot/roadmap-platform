package postgres

import (
	"context"
	"errors"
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

    var roadmapID uuid.UUID

    err = tx.QueryRow(ctx, `
        UPDATE roadmaps
        SET updated_at = now()
        WHERE id = $1 AND user_id = $2
        RETURNING id
    `, topic.RoadmapID, userID).Scan(&roadmapID)

    if errors.Is(err, pgx.ErrNoRows) {
        return domain.Topic{}, application.ErrRoadmapNotFound
    }
    if err != nil {
        return domain.Topic{}, err
    }

    var createdTopic domain.Topic

    err = tx.QueryRow(ctx, `
        INSERT INTO topics (
            roadmap_id, title, description, status
        )
        VALUES ($1, $2, $3, 'not_started')
        RETURNING id, roadmap_id, parent_id, title,
                  description, status, created_at, updated_at
    `, roadmapID, topic.Title, topic.Description).Scan(
        &createdTopic.ID,
        &createdTopic.RoadmapID,
        &createdTopic.ParentID,
        &createdTopic.Title,
        &createdTopic.Description,
        &createdTopic.Status,
        &createdTopic.CreatedAt,
        &createdTopic.UpdatedAt,
    )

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
    var exists bool

    err := r.pool.QueryRow(ctx, `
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

    rows, err := r.pool.Query(ctx, query, roadmapID, userID)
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
    topic domain.Topic,
) (domain.Topic, error) {
    tx, err := r.pool.Begin(ctx)
    if err != nil {
        return domain.Topic{}, err
    }
    defer tx.Rollback(ctx)

    var roadmapID uuid.UUID

    err = tx.QueryRow(ctx, `
        UPDATE roadmaps
        SET updated_at = now()
        WHERE user_id = $1
          AND id = (
              SELECT roadmap_id FROM topics WHERE id = $2
          )
        RETURNING id
    `, userID, topic.ID).Scan(&roadmapID)

    if errors.Is(err, pgx.ErrNoRows) {
        return domain.Topic{}, application.ErrTopicNotFound
    }
    if err != nil {
        return domain.Topic{}, err
    }

    updatedTopic, err := scanTopic(tx.QueryRow(ctx, `
        UPDATE topics
        SET title = $1,
            description = $2,
            updated_at = now()
        WHERE id = $3 AND roadmap_id = $4
        RETURNING id, roadmap_id, parent_id, title,
                  description, status, created_at, updated_at
    `, topic.Title, topic.Description, topic.ID, roadmapID))

    if err != nil {
        return domain.Topic{}, err
    }

    if err = tx.Commit(ctx); err != nil {
        return domain.Topic{}, err
    }

    return updatedTopic, nil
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

    var roadmapID uuid.UUID

    err = tx.QueryRow(ctx, `
        UPDATE roadmaps
        SET updated_at = now()
        WHERE user_id = $1
          AND id = (
              SELECT roadmap_id FROM topics WHERE id = $2
          )
        RETURNING id
    `, userID, topicID).Scan(&roadmapID)

    if errors.Is(err, pgx.ErrNoRows) {
        return domain.Topic{}, application.ErrTopicNotFound
    }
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

    // Restore the parent to a leaf topic if its last child was deleted.
    if deletedTopic.ParentID != nil {
        _, err = tx.Exec(ctx, `
            UPDATE topics p
            SET status = 'not_started',
                updated_at = now()
            WHERE p.id = $1
              AND p.roadmap_id = $2
              AND NOT EXISTS (
                  SELECT 1 FROM topics child
                  WHERE child.parent_id = p.id
              )
        `, *deletedTopic.ParentID, roadmapID)

        if err != nil {
            return domain.Topic{}, err
        }
    }

    if err = tx.Commit(ctx); err != nil {
        return domain.Topic{}, err
    }

    return deletedTopic, nil
}