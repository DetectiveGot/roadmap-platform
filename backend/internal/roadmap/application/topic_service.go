package application

import (
	"context"
	"strings"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type TopicService struct {
    topics TopicRepository
}

func NewTopicService(topics TopicRepository) *TopicService {
    return &TopicService{
        topics: topics,
    }
}

func (s *TopicService) CreateTopic(
    ctx context.Context,
    userID uuid.UUID,
    roadmapID uuid.UUID,
    title string,
    description *string,
    parentID *uuid.UUID,
) (domain.Topic, error) {
    title = strings.TrimSpace(title)

    if title == "" {
        return domain.Topic{}, ErrInvalidTopicTitle
    }

    topic := domain.Topic{
        RoadmapID:   roadmapID,
        ParentID:    parentID,
        Title:       title,
        Description: description,
    }

    return s.topics.CreateTopic(ctx, userID, topic)
}

func (s *TopicService) GetTopics(
    ctx context.Context,
    userID uuid.UUID,
    roadmapID uuid.UUID,
) ([]domain.Topic, error) {
    return s.topics.GetTopics(ctx, userID, roadmapID)
}

func (s *TopicService) GetTopic(
    ctx context.Context,
    userID uuid.UUID,
    topicID uuid.UUID,
) (domain.Topic, error) {
    return s.topics.GetTopic(ctx, userID, topicID)
}

func (s *TopicService) UpdateTopic(
    ctx context.Context,
    userID uuid.UUID,
    topicID uuid.UUID,
    title string,
    description *string,
) (domain.Topic, error) {
    title = strings.TrimSpace(title)

    if title == "" {
        return domain.Topic{}, ErrInvalidTopicTitle
    }

    topic := domain.Topic{
        ID:          topicID,
        Title:       title,
        Description: description,
    }

    return s.topics.UpdateTopic(ctx, userID, topic)
}

func (s *TopicService) DeleteTopic(
    ctx context.Context,
    userID uuid.UUID,
    topicID uuid.UUID,
) (domain.Topic, error) {
    return s.topics.DeleteTopic(ctx, userID, topicID)
}