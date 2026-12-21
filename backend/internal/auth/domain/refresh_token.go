package domain

import (
	"time"
	"uuid"
)

type RefreshToken struct {
	ID uuid.UUID
	SessionID uuid.UUID
	TokenHash string
	CreatedAt time.Time
	ExpiresAt time.Time
	UsedAt *time.Time
}