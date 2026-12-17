package domain

import (
	"time"
	"uuid"
)

type User struct {
	ID        uuid.UUID
	GoogleSub string
	Email     string
	Name      string
	CreatedAt time.Time
	UpdatedAt time.Time
}
