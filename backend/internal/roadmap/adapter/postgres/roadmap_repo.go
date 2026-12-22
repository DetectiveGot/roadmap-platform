package postgres

import (
	"context"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5/pgxpool"
)

type RoadmapRepository struct {
	pool *pgxpool.Pool
}

func NewRoadmapRepository(pool *pgxpool.Pool) *RoadmapRepository {
	return &RoadmapRepository{
		pool: pool,
	}
}

func (r *RoadmapRepository) GetRoadmaps(
	ctx context.Context, 
	userID uuid.UUID,
) ([]domain.Roadmap, error) {
	query := `
		SELECT id, user_id, title, description, created_at, updated_at
		FROM roadmaps
		WHERE user_id = $1
		ORDER BY updated_at DESC
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	roadmaps := make([]domain.Roadmap, 0)
	for rows.Next() {
		var roadmap domain.Roadmap
		err := rows.Scan(
			&roadmap.ID,
			&roadmap.UserID,
			&roadmap.Title,
			&roadmap.Description,
			&roadmap.CreatedAt,
			&roadmap.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		roadmaps = append(roadmaps, roadmap)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return roadmaps, nil
}

func (r *RoadmapRepository) GetRoadmap(
	ctx context.Context,
	roadmapID uuid.UUID,
	userID uuid.UUID,
) (domain.Roadmap, error) {
	query := `
		SELECT id, user_id, title, description, created_at, updated_at
		FROM roadmaps
		WHERE id = $1 AND user_id = $2
	`
	var roadmap domain.Roadmap
	err := r.pool.QueryRow(ctx, query, roadmapID, userID).Scan(
		&roadmap.ID,
		&roadmap.UserID,
		&roadmap.Title,
		&roadmap.Description,
		&roadmap.CreatedAt,
		&roadmap.UpdatedAt,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}

func (r *RoadmapRepository) CreateRoadmap(
	ctx context.Context,
	roadmap domain.Roadmap,
) (domain.Roadmap, error) {
	query := `
		INSERT INTO roadmaps (user_id, title, description) 
		VALUES ($1, $2, $3)
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	var createdRoadmap domain.Roadmap
	err := r.pool.QueryRow(ctx, query, roadmap.UserID, roadmap.Title, roadmap.Description).Scan(
		&createdRoadmap.ID,
		&createdRoadmap.UserID,
		&createdRoadmap.Title,
		&createdRoadmap.Description,
		&createdRoadmap.CreatedAt,
		&createdRoadmap.UpdatedAt,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return createdRoadmap, nil
}

func (r *RoadmapRepository) UpdateRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmap domain.Roadmap,
) (domain.Roadmap, error) {
	query := `
		UPDATE roadmaps
		SET title = $1,
			description = $2,
			updated_at = now()
		WHERE id = $3 AND user_id = $4
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	var updatedRoadmap domain.Roadmap
	err := r.pool.QueryRow(ctx, query, roadmap.Title, roadmap.Description, roadmap.ID, userID).Scan(
		&updatedRoadmap.ID,
		&updatedRoadmap.UserID,
		&updatedRoadmap.Title,
		&updatedRoadmap.Description,
		&updatedRoadmap.CreatedAt,
		&updatedRoadmap.UpdatedAt,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return updatedRoadmap, nil
}

func (r *RoadmapRepository) DeleteRoadmap(
	ctx context.Context,
	userID uuid.UUID,
	roadmapID uuid.UUID,
) (domain.Roadmap, error) {
	query := `
		DELETE FROM roadmaps
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, title, description, created_at, updated_at
	`
	var roadmap domain.Roadmap
	err := r.pool.QueryRow(ctx, query, roadmapID, userID).Scan(
		&roadmap.ID,
		&roadmap.UserID,
		&roadmap.Title,
		&roadmap.Description,
		&roadmap.CreatedAt,
		&roadmap.UpdatedAt,
	)
	if err != nil {
		return domain.Roadmap{}, err
	}
	return roadmap, nil
}