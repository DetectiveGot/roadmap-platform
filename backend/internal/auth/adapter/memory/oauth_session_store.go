package memory

import (
	"context"
	"crypto/subtle"
	"sync"
	"time"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
)

type OAuthSessionStore struct {
	mu       sync.Mutex
	sessions map[string]application.OAuthSession
}

const maxOAuthSessions = 10_000

var _ application.OAuthSessionStore = (*OAuthSessionStore)(nil)

func NewOAuthSessionStore() *OAuthSessionStore {
	return &OAuthSessionStore{
		sessions: make(map[string]application.OAuthSession),
	}
}

func (s *OAuthSessionStore) Save(
	ctx context.Context,
	id string,
	session application.OAuthSession,
) error {
	if err := ctx.Err(); err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()

	if id == "" ||
		session.State == "" ||
		session.Nonce == "" ||
		session.CodeVerifier == "" ||
		!session.ExpiresAt.After(now) {
		return application.ErrInvalidOAuthSession
	}

	// Remove expired sessions.
	for key, existing := range s.sessions {
		if !existing.ExpiresAt.After(now) {
			delete(s.sessions, key)
		}
	}

	if _, exists := s.sessions[id]; exists {
		return application.ErrOAuthSessionExists
	}

	if len(s.sessions) >= maxOAuthSessions {
		return application.ErrOAuthSessionStoreFull
	}

	s.sessions[id] = session

	return nil
}

func (s *OAuthSessionStore) Consume(
	ctx context.Context,
	id string,
	state string,
) (application.OAuthSession, error) {
	if err := ctx.Err(); err != nil {
		return application.OAuthSession{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	session, exists := s.sessions[id]
	if !exists {
		return application.OAuthSession{}, application.ErrInvalidOAuthSession
	}

	if !session.ExpiresAt.After(time.Now()) {
		delete(s.sessions, id)

		return application.OAuthSession{}, application.ErrInvalidOAuthSession
	}

	if subtle.ConstantTimeCompare(
		[]byte(session.State),
		[]byte(state),
	) != 1 {
		return application.OAuthSession{}, application.ErrInvalidOAuthSession
	}

	delete(s.sessions, id)

	return session, nil
}
