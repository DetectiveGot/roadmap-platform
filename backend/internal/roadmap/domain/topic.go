package domain

import (
	"time"
	"uuid"
)

type LearningStatus string

const (
    NotStarted   LearningStatus = "not_started"
    InProgress   LearningStatus = "in_progress"
    Completed    LearningStatus = "completed"
    AlreadyKnown LearningStatus = "already_known"
    Skipped      LearningStatus = "skipped"
)

type Topic struct {
    ID          uuid.UUID
    RoadmapID   uuid.UUID
    ParentID    *uuid.UUID
    Title       string
    Description *string
    Status      *LearningStatus
    CreatedAt   time.Time
    UpdatedAt   time.Time
}