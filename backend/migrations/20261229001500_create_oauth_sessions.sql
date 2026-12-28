-- +goose Up
CREATE TABLE oauth_sessions (
    id text PRIMARY KEY,
    state text NOT NULL,
    nonce text NOT NULL,
    code_verifier text NOT NULL,
    expires_at timestamptz NOT NULL
);

-- +goose Down
DROP TABLE oauth_sessions;
