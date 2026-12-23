package postgres

import (
	"context"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5"
)

func (r *TopicRepository) MoveTopic(ctx context.Context, userID, topicID uuid.UUID, parentID *uuid.UUID) (domain.Topic, error) {
	// Read committed checks observe the mutations that committed while this
	// transaction was waiting for the roadmap lock.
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
	var destination *domain.Topic
	if parentID != nil {
		parent, err := scanTopic(tx.QueryRow(ctx, ownedTopicQuery, *parentID, userID))
		if err != nil {
			return domain.Topic{}, err
		}
		destination = &parent
	}
	topics, err := listRoadmapTopics(ctx, tx, roadmapID)
	if err != nil {
		return domain.Topic{}, err
	}
	var hasDependencies bool
	err = tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM dependencies WHERE prerequisite_id = $1 OR dependent_id = $1)`, topicID).Scan(&hasDependencies)
	if err != nil {
		return domain.Topic{}, err
	}
	changed, err := application.ValidateTopicMove(topic, destination, topics, hasDependencies)
	if err != nil {
		return domain.Topic{}, err
	}
	if !changed {
		dependencies, err := listDependencies(ctx, tx, roadmapID)
		if err != nil {
			return domain.Topic{}, err
		}
		topic, err = findTopic(domain.EvaluateTopics(topics, dependencies), topicID)
		if err != nil {
			return domain.Topic{}, err
		}
		if err := tx.Commit(ctx); err != nil {
			return domain.Topic{}, err
		}
		return topic, nil
	}

	var destinationUpdatedAt time.Time
	if parentID != nil {
		destinationUpdatedAt, err = clearParentStatus(ctx, tx, roadmapID, *parentID)
		if err != nil {
			return domain.Topic{}, err
		}
	}
	moved, err := scanTopic(tx.QueryRow(ctx, `
		UPDATE topics
		SET parent_id = $1,
			updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
		WHERE id = $2 AND roadmap_id = $3
		RETURNING id, roadmap_id, parent_id, title, description, status, created_at, updated_at
	`, parentID, topicID, roadmapID))
	if err != nil {
		return domain.Topic{}, err
	}
	activityAt := moved.UpdatedAt
	if destinationUpdatedAt.After(activityAt) {
		activityAt = destinationUpdatedAt
	}
	if topic.ParentID != nil {
		formerParentUpdatedAt, err := restoreParentStatus(ctx, tx, roadmapID, *topic.ParentID)
		if err != nil {
			return domain.Topic{}, err
		}
		if formerParentUpdatedAt.After(activityAt) {
			activityAt = formerParentUpdatedAt
		}
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, activityAt); err != nil {
		return domain.Topic{}, err
	}
	moved, err = evaluatedTopic(ctx, tx, roadmapID, topicID)
	if err != nil {
		return domain.Topic{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Topic{}, err
	}
	return moved, nil
}
