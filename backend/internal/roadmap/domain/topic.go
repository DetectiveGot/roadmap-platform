package domain

import (
	"time"
	"uuid"
)

type LearningStatus string

const MaxTopicDepth = 3

const (
	NotStarted   LearningStatus = "not_started"
	InProgress   LearningStatus = "in_progress"
	Completed    LearningStatus = "completed"
	AlreadyKnown LearningStatus = "already_known"
	Skipped      LearningStatus = "skipped"
)

func (s LearningStatus) Valid() bool {
	switch s {
	case NotStarted, InProgress, Completed, AlreadyKnown, Skipped:
		return true
	default:
		return false
	}
}

type Topic struct {
	ID                 uuid.UUID
	RoadmapID          uuid.UUID
	ParentID           *uuid.UUID
	Title              string
	Description        *string
	Status             *LearningStatus
	Progress           Progress
	Available          bool
	UnmetPrerequisites []UnmetPrerequisite
	CreatedAt          time.Time
	UpdatedAt          time.Time
}
