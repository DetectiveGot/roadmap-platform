package postgres

import (
	"context"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5"
)

func scanTopics(rows pgx.Rows) ([]domain.Topic, error) {
	defer rows.Close()
	topics := make([]domain.Topic, 0)
	for rows.Next() {
		topic, err := scanTopic(rows)
		if err != nil {
			return nil, err
		}
		topics = append(topics, topic)
	}
	return topics, rows.Err()
}

// The caller has already checked the roadmap's ownership in this transaction.
func listRoadmapTopics(ctx context.Context, tx pgx.Tx, roadmapID uuid.UUID) ([]domain.Topic, error) {
	rows, err := tx.Query(ctx, `
		SELECT id, roadmap_id, parent_id, title, description, status, created_at, updated_at
		FROM topics WHERE roadmap_id = $1
		ORDER BY created_at, id
	`, roadmapID)
	if err != nil {
		return nil, err
	}
	return scanTopics(rows)
}

func listUserTopics(ctx context.Context, tx pgx.Tx, userID uuid.UUID) ([]domain.Topic, error) {
	rows, err := tx.Query(ctx, `
		SELECT t.id, t.roadmap_id, t.parent_id, t.title, t.description, t.status, t.created_at, t.updated_at
		FROM topics t JOIN roadmaps r ON r.id = t.roadmap_id
		WHERE r.user_id = $1
	`, userID)
	if err != nil {
		return nil, err
	}
	return scanTopics(rows)
}

func roadmapProgress(ctx context.Context, tx pgx.Tx, roadmapID uuid.UUID) (domain.Progress, error) {
	topics, err := listRoadmapTopics(ctx, tx, roadmapID)
	if err != nil {
		return domain.Progress{}, err
	}
	progress, _ := domain.CalculateProgress(topics)
	return progress, nil
}

// Derive values within the caller's consistent read snapshot or locked mutation
// transaction, including any uncommitted changes made by that transaction.
func evaluatedTopics(ctx context.Context, tx pgx.Tx, roadmapID uuid.UUID) ([]domain.Topic, error) {
	topics, err := listRoadmapTopics(ctx, tx, roadmapID)
	if err != nil {
		return nil, err
	}
	dependencies, err := listDependencies(ctx, tx, roadmapID)
	if err != nil {
		return nil, err
	}
	return domain.EvaluateTopics(topics, dependencies), nil
}

func evaluatedTopic(ctx context.Context, tx pgx.Tx, roadmapID, topicID uuid.UUID) (domain.Topic, error) {
	topics, err := evaluatedTopics(ctx, tx, roadmapID)
	if err != nil {
		return domain.Topic{}, err
	}
	return findTopic(topics, topicID)
}

func findTopic(topics []domain.Topic, topicID uuid.UUID) (domain.Topic, error) {
	for _, topic := range topics {
		if topic.ID == topicID {
			return topic, nil
		}
	}
	return domain.Topic{}, application.ErrTopicNotFound
}
