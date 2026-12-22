package application

import (
	"context"
	"errors"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type GoogleIdentity struct {
	GoogleSub string
	Email     string
	Name      string
}

type Service struct {
	users UserRepository
}

func NewService(users UserRepository) *Service {
	return &Service{
		users: users,
	}
}

func (s *Service) GetUser(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	return s.users.FindByID(ctx, userID)
}

func (s *Service) FindOrCreateUser(
	ctx context.Context,
	identity GoogleIdentity,
) (domain.User, error) {
	foundUser, err := s.users.FindByGoogleSub(ctx, identity.GoogleSub)
	if err == nil {
		return foundUser, nil
	}
	if !errors.Is(err, ErrUserNotFound) {
		return domain.User{}, err
	}

	createdUser, err := s.users.Create(ctx, domain.User{
		GoogleSub: identity.GoogleSub,
		Email:     identity.Email,
		Name:      identity.Name,
	})
	if errors.Is(err, ErrUserAlreadyExists) {
		return s.users.FindByGoogleSub(ctx, identity.GoogleSub)
	}
	return createdUser, err
}
