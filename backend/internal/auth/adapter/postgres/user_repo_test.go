package postgres

import (
	"context"
	"crypto/rand"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func setupTestDB(t *testing.T) *pgxpool.Pool {
	t.Helper()

	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is empty")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	pool, err := database.Connect(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if pool.Config().ConnConfig.Database != "roadmap_test" {
		t.Fatal("Integration tests must use roadmap_test")
	}
	return pool
}

func TestUserRepository_Create(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	user := domain.User{
		GoogleSub: "test-" + rand.Text(),
		Email:     "test@example.com",
		Name:      "Test User",
	}

	t.Cleanup(func() {
		_, err := pool.Exec(
			context.Background(),
			"DELETE FROM users WHERE google_sub = $1",
			user.GoogleSub,
		)
		if err != nil {
			t.Error(err)
		}
	})

	createdUser, err := repo.Create(ctx, user)
	if err != nil {
		t.Fatal(err)
	}

	if createdUser.ID == user.ID {
		t.Error("Expected a generated user ID")
	}

	if createdUser.GoogleSub != user.GoogleSub {
		t.Error("GoogleSub does not match")
	}

	if createdUser.Email != user.Email {
		t.Error("Email does not match")
	}

	if createdUser.Name != user.Name {
		t.Error("Name does not match")
	}

	if createdUser.CreatedAt.IsZero() {
		t.Error("Expected CreatedAt to be populated")
	}

	if createdUser.UpdatedAt.IsZero() {
		t.Error("Expected UpdatedAt to be populated")
	}
}

func createTestUser(t *testing.T, repo *UserRepository) domain.User {
	t.Helper()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	user := domain.User{
		GoogleSub: "test-" + rand.Text(),
		Email:     "test@example.com",
		Name:      "Test User",
	}

	t.Cleanup(func() {
		_, err := repo.pool.Exec(
			context.Background(),
			"DELETE FROM users WHERE google_sub = $1",
			user.GoogleSub,
		)
		if err != nil {
			t.Error(err)
		}
	})

	createdUser, err := repo.Create(ctx, user)
	if err != nil {
		t.Fatal(err)
	}

	return createdUser
}

func TestUserRepository_FindByID(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)
	user := createTestUser(t, repo)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	foundUser, err := repo.FindByID(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}

	if foundUser.ID != user.ID {
		t.Error("User ID doesn't match")
	}
}

func TestUserRepository_FindByGoogleSub(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)
	user := createTestUser(t, repo)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	foundUser, err := repo.FindByGoogleSub(ctx, user.GoogleSub)
	if err != nil {
		t.Fatal(err)
	}

	if foundUser.ID != user.ID {
		t.Error("User ID doesn't match")
	}
}

func TestUserRepository_UserNotFound(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := repo.FindByGoogleSub(ctx, "nonexistent-"+rand.Text())

	if !errors.Is(err, application.ErrUserNotFound) {
		t.Errorf("Expected ErrUserNotFound, got %v", err)
	}
}

func TestUserRepository_DuplicateGoogleSub(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)
	user := createTestUser(t, repo)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := repo.Create(ctx, user)

	if err == nil {
		t.Error("Expected an error when creating a duplicate user")
	}
}

func TestConcurrentRegistration(t *testing.T) {
	pool := setupTestDB(t)
	repo := NewUserRepository(pool)
	service := application.NewService(repo)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	identity := application.GoogleIdentity{
		GoogleSub: "test-" + rand.Text(),
		Email:     "test@gmail.com",
		Name:      "Test User",
	}

	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		_, err := pool.Exec(ctx,
			"DELETE FROM users WHERE google_sub = $1",
			identity.GoogleSub,
		)
		if err != nil {
			t.Error(err)
		}
	})

	type result struct {
		user domain.User
		err  error
	}

	start := make(chan struct{})
	results := make(chan result, 2)

	for i := 0; i < 2; i++ {
		go func() {
			<-start

			user, err := service.FindOrCreateUser(ctx, identity)

			results <- result{
				user: user,
				err:  err,
			}
		}()
	}

	close(start)

	first := <-results
	second := <-results

	if first.err != nil || second.err != nil {
		t.Fatalf("Registration failed: %v, %v", first.err, second.err)
	}

	if first.user.ID != second.user.ID {
		t.Error("Both requests should return the same user ID")
	}

	var count int64

	err := pool.QueryRow(ctx,
		"SELECT COUNT(*) FROM users WHERE google_sub = $1",
		identity.GoogleSub,
	).Scan(&count)

	if err != nil {
		t.Fatal(err)
	}

	if count != 1 {
		t.Errorf("Expected exactly 1 user, got %d", count)
	}
}
