package postgres

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/jackc/pgx/v5"
)

// Call before assigning a first child to the parent, with the roadmap locked.
func clearParentStatus(ctx context.Context, tx pgx.Tx, roadmapID, parentID uuid.UUID) (time.Time, error) {
	var updatedAt time.Time
	err := tx.QueryRow(ctx, `
		UPDATE topics p
		SET status = NULL,
			updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
		WHERE p.id = $1 AND p.roadmap_id = $2
		  AND (p.status IS NOT NULL OR NOT EXISTS (
		      SELECT 1 FROM topics child WHERE child.parent_id = p.id
		  ))
		RETURNING updated_at
	`, parentID, roadmapID).Scan(&updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return time.Time{}, nil
	}
	return updatedAt, err
}

// Call after removing a child, with the roadmap locked. A parent with other
// children remains derived and retains its timestamp.
func restoreParentStatus(ctx context.Context, tx pgx.Tx, roadmapID, parentID uuid.UUID) (time.Time, error) {
	var updatedAt time.Time
	err := tx.QueryRow(ctx, `
		UPDATE topics p
		SET status = 'not_started',
			updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
		WHERE p.id = $1 AND p.roadmap_id = $2
		  AND NOT EXISTS (SELECT 1 FROM topics child WHERE child.parent_id = p.id)
		RETURNING updated_at
	`, parentID, roadmapID).Scan(&updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return time.Time{}, nil
	}
	return updatedAt, err
}
