package domain

import (
	"time"
	"uuid"
)

type AuthSession struct {
	ID        uuid.UUID
	UserID  uuid.UUID
	CreatedAt time.Time
	ExpiresAt time.Time
	RevokedAt *time.Time
}