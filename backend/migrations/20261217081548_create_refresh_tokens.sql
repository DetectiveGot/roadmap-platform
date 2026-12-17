-- +goose Up
CREATE TABLE refresh_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES auth_sessions(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at TIMESTAMPTZ
);

CREATE INDEX idx_refresh_tokens_session_id ON refresh_tokens(session_id);

-- +goose Down
DROP TABLE refresh_tokens;