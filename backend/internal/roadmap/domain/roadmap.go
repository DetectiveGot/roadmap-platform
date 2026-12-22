package domain

import (
	"time"
	"uuid"
)

type Roadmap struct {
	ID uuid.UUID
	UserID uuid.UUID
	Title string
	Description *string
	CreatedAt time.Time
	UpdatedAt time.Time
}