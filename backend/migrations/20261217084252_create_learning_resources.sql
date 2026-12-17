-- +goose Up
CREATE TABLE learning_resources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    topic_id uuid NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    title text NOT NULL,
    url text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_learning_resources_topic_id ON learning_resources(topic_id);

-- +goose Down
DROP TABLE learning_resources;