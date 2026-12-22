package application

import (
	"context"
	"errors"
	"testing"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type fakeUserRepository struct {
	foundUser        domain.User
	findErr          error
	createErr        error
	createCalls      int
	findCalls        int
	foundAfterCreate *domain.User
	createdUser      domain.User
}

func (r *fakeUserRepository) FindByGoogleSub(
	ctx context.Context,
	googleSub string,
) (domain.User, error) {
	r.findCalls++
	if r.createCalls > 0 && r.foundAfterCreate != nil {
		return *r.foundAfterCreate, nil
	}
	return r.foundUser, r.findErr
}

func (r *fakeUserRepository) Create(
	ctx context.Context,
	user domain.User,
) (domain.User, error) {
	r.createCalls++
	r.createdUser = user

	if r.createErr != nil {
		return domain.User{}, r.createErr
	}

	return user, nil
}

func (r *fakeUserRepository) FindByID(
	ctx context.Context,
	userID uuid.UUID,
) (domain.User, error) {
	panic("Unexpected call to FindByID")
}

func TestFindOrCreateUser_ExistingUser(t *testing.T) {
	existingUser := domain.User{
		GoogleSub: "google-123",
		Email:     "test@gmail.com",
		Name:      "Test User",
	}

	repo := &fakeUserRepository{
		foundUser: existingUser,
	}

	service := NewService(repo)
	user, err := service.FindOrCreateUser(
		context.Background(),
		GoogleIdentity{
			GoogleSub: "google-123",
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	if user != existingUser {
		t.Error("Expected existing user")
	}
	if repo.createCalls != 0 {
		t.Error("Should not create another user")
	}
}

func TestFindOrCreateUser_NewUser(t *testing.T) {
	repo := &fakeUserRepository{
		findErr: ErrUserNotFound,
	}
	newUser := domain.User{
		GoogleSub: "google-123",
		Email:     "test@gmail.com",
		Name:      "Test User",
	}
	service := NewService(repo)
	user, err := service.FindOrCreateUser(
		context.Background(),
		GoogleIdentity{
			GoogleSub: newUser.GoogleSub,
			Email:     newUser.Email,
			Name:      newUser.Name,
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	if user != newUser {
		t.Errorf("Expected user %v, got %v", newUser, user)
	}
	if repo.createCalls != 1 {
		t.Error("Should create new user")
	}
}

func TestFindOrCreateUser_LookupError(t *testing.T) {
	expectedErr := errors.New("database unavailable")

	repo := &fakeUserRepository{
		findErr: expectedErr,
	}
	service := NewService(repo)
	newUser := domain.User{
		GoogleSub: "google-123",
	}
	_, err := service.FindOrCreateUser(
		context.Background(),
		GoogleIdentity{
			GoogleSub: newUser.GoogleSub,
		},
	)
	if !errors.Is(err, expectedErr) {
		t.Errorf("Expected %v, got %v", expectedErr, err)
	}
	if repo.createCalls != 0 {
		t.Error("Should not create new user")
	}
}

func TestFindOrCreateUser_CreateError(t *testing.T) {
	expectedErr := errors.New("failed to insert user")
	repo := &fakeUserRepository{
		findErr:   ErrUserNotFound,
		createErr: expectedErr,
	}
	service := NewService(repo)
	newUser := domain.User{
		GoogleSub: "google-123",
	}
	_, err := service.FindOrCreateUser(
		context.Background(),
		GoogleIdentity{
			GoogleSub: newUser.GoogleSub,
		},
	)
	if !errors.Is(err, expectedErr) {
		t.Errorf("Expected %v, got %v", expectedErr, err)
	}
	if repo.createCalls != 1 {
		t.Errorf("Expected 1 create call, got %d", repo.createCalls)
	}
}

func TestFindOrCreateUser_ConcurrentRegistration(t *testing.T) {
	existingUser := domain.User{
		GoogleSub: "google-123",
		Email:     "test@gmail.com",
		Name:      "Test User",
	}

	repo := &fakeUserRepository{
		findErr:          ErrUserNotFound,
		createErr:        ErrUserAlreadyExists,
		foundAfterCreate: &existingUser,
	}

	service := NewService(repo)

	user, err := service.FindOrCreateUser(
		context.Background(),
		GoogleIdentity{
			GoogleSub: existingUser.GoogleSub,
			Email:     existingUser.Email,
			Name:      existingUser.Name,
		},
	)

	if err != nil {
		t.Fatal(err)
	}

	if user != existingUser {
		t.Errorf("Expected %v, got %v", existingUser, user)
	}

	if repo.findCalls != 2 {
		t.Errorf("Expected 2 lookup calls, got %d", repo.findCalls)
	}

	if repo.createCalls != 1 {
		t.Errorf("Expected 1 create call, got %d", repo.createCalls)
	}
}
