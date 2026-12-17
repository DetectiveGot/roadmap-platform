-- +goose Up
CREATE TABLE dependencies (
    prerequisite_id UUID NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    dependent_id UUID NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (prerequisite_id, dependent_id)
);

CREATE INDEX idx_dependencies_dependent_id ON dependencies(dependent_id);

-- +goose Down

DROP TABLE dependencies;