package postgres

import (
	"context"
	"errors"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/application"
	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type WorkspaceRepository struct {
	pool *pgxpool.Pool
}

func NewWorkspaceRepository(pool *pgxpool.Pool) *WorkspaceRepository {
	return &WorkspaceRepository{pool: pool}
}

func lockWorkspaceTopic(ctx context.Context, tx pgx.Tx, userID, topicID uuid.UUID) (uuid.UUID, error) {
	roadmapID, err := lockTopicRoadmap(ctx, tx, userID, topicID)
	if err != nil {
		return uuid.UUID{}, err
	}
	// A concurrent topic deletion could have committed while waiting for the
	// roadmap lock. Recheck the topic in the newly current snapshot.
	if _, err := lockedTopic(ctx, tx, roadmapID, topicID); err != nil {
		return uuid.UUID{}, err
	}
	return roadmapID, nil
}

func scanNote(row pgx.Row) (domain.Note, error) {
	var note domain.Note
	err := row.Scan(&note.TopicID, &note.Content, &note.CreatedAt, &note.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Note{}, application.ErrNoteNotFound
	}
	return note, err
}

func (r *WorkspaceRepository) GetNote(ctx context.Context, userID, topicID uuid.UUID) (domain.Note, error) {
	return scanNote(r.pool.QueryRow(ctx, `
		SELECT n.topic_id, n.content, n.created_at, n.updated_at
		FROM notes n JOIN topics t ON t.id = n.topic_id
		JOIN roadmaps r ON r.id = t.roadmap_id
		WHERE n.topic_id = $1 AND r.user_id = $2
	`, topicID, userID))
}

func (r *WorkspaceRepository) PutNote(ctx context.Context, userID, topicID uuid.UUID, content string) (domain.Note, bool, error) {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return domain.Note{}, false, err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockWorkspaceTopic(ctx, tx, userID, topicID)
	if err != nil {
		return domain.Note{}, false, err
	}
	// The roadmap lock serializes concurrent first writes and replacements.
	// The primary key remains the database-level one-note constraint.
	note, err := scanNote(tx.QueryRow(ctx, `SELECT topic_id, content, created_at, updated_at FROM notes WHERE topic_id = $1`, topicID))
	created := errors.Is(err, application.ErrNoteNotFound)
	if err != nil && !created {
		return domain.Note{}, false, err
	}
	changed := created || note.Content != content
	if created {
		note, err = scanNote(tx.QueryRow(ctx, `
			INSERT INTO notes (topic_id, content, created_at, updated_at)
			VALUES ($1, $2, statement_timestamp(), statement_timestamp())
			RETURNING topic_id, content, created_at, updated_at
		`, topicID, content))
	} else if changed {
		note, err = scanNote(tx.QueryRow(ctx, `
			UPDATE notes SET content = $1,
				updated_at = GREATEST(updated_at + interval '1 microsecond', clock_timestamp())
			WHERE topic_id = $2 RETURNING topic_id, content, created_at, updated_at
		`, content, topicID))
	}
	if err != nil {
		return domain.Note{}, false, err
	}
	if changed {
		if err := touchRoadmap(ctx, tx, roadmapID, userID, note.UpdatedAt); err != nil {
			return domain.Note{}, false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Note{}, false, err
	}
	return note, created, nil
}

func (r *WorkspaceRepository) DeleteNote(ctx context.Context, userID, topicID uuid.UUID) error {
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	roadmapID, err := lockWorkspaceTopic(ctx, tx, userID, topicID)
	if err != nil {
		return err
	}
	var updatedAt time.Time
	err = tx.QueryRow(ctx, `DELETE FROM notes WHERE topic_id = $1 RETURNING updated_at`, topicID).Scan(&updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return application.ErrNoteNotFound
	}
	if err != nil {
		return err
	}
	if err := touchRoadmap(ctx, tx, roadmapID, userID, updatedAt); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
