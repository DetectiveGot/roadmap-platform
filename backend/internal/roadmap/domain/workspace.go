package domain

import (
	"time"
	"uuid"
)

type Note struct {
	TopicID   uuid.UUID
	Content   string
	CreatedAt time.Time
	UpdatedAt time.Time
}

type LearningResource struct {
	ID        uuid.UUID
	TopicID   uuid.UUID
	Title     string
	URL       string
	CreatedAt time.Time
	UpdatedAt time.Time
}
