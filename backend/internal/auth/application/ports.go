package application

import (
	"context"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type UserRepository interface {
	FindByGoogleSub(ctx context.Context, googleSub string) (domain.User, error)
	Create(ctx context.Context, user domain.User) (domain.User, error)
	FindByID(ctx context.Context, userID uuid.UUID) (domain.User, error)
}
