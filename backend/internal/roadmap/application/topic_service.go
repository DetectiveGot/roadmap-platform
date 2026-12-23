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

	if title == "" || strings.ContainsRune(title, '\x00') {
		return domain.Topic{}, ErrInvalidTopicTitle
	}
	if !validDescription(description) {
		return domain.Topic{}, ErrInvalidMetadata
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

func (s *TopicService) GetAvailableTopics(ctx context.Context, userID, roadmapID uuid.UUID) ([]domain.Topic, error) {
	topics, err := s.GetTopics(ctx, userID, roadmapID)
	if err != nil {
		return nil, err
	}
	available := make([]domain.Topic, 0, len(topics))
	for _, topic := range topics {
		if topic.Available {
			available = append(available, topic)
		}
	}
	return available, nil
}

func (s *TopicService) UpdateLearningStatus(ctx context.Context, userID, topicID uuid.UUID, status domain.LearningStatus) (domain.Topic, error) {
	if !status.Valid() {
		return domain.Topic{}, ErrInvalidLearningStatus
	}
	return s.topics.UpdateLearningStatus(ctx, userID, topicID, status)
}

func (s *TopicService) MoveTopic(ctx context.Context, userID, topicID uuid.UUID, parentID *uuid.UUID) (domain.Topic, error) {
	return s.topics.MoveTopic(ctx, userID, topicID, parentID)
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
	patch MetadataPatch,
) (domain.Topic, error) {
	patch, err := normalizeMetadataPatch(patch, ErrInvalidTopicTitle)
	if err != nil {
		return domain.Topic{}, err
	}
	return s.topics.UpdateTopic(ctx, userID, topicID, patch)
}

func (s *TopicService) DeleteTopic(
	ctx context.Context,
	userID uuid.UUID,
	topicID uuid.UUID,
) (domain.Topic, error) {
	return s.topics.DeleteTopic(ctx, userID, topicID)
}
