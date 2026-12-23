package domain

import (
	"time"
	"uuid"
)

type Roadmap struct {
	ID          uuid.UUID
	UserID      uuid.UUID
	Title       string
	Description *string
	Progress    Progress
	CreatedAt   time.Time
	UpdatedAt   time.Time
}
