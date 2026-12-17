-- +goose Up
CREATE TYPE learning_status AS ENUM (
    'not_started',
    'in_progress',
    'completed',
    'already_known',
    'skipped'
);

CREATE TABLE topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    roadmap_id UUID NOT NULL REFERENCES roadmaps(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES topics(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    status learning_status,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_topics_roadmap_id ON topics(roadmap_id);
CREATE INDEX idx_topics_parent_id ON topics(parent_id);

-- +goose Down

DROP TABLE topics;
DROP TYPE learning_status;