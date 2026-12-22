package application

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/domain"
)

type validationTokenManager struct {
	AccessTokenManager
	identity AccessTokenIdentity
	err      error
}

func (m validationTokenManager) Verify(string) (AccessTokenIdentity, error) {
	return m.identity, m.err
}

type validationSessionRepository struct {
	AuthSessionRepository
	session   domain.AuthSession
	lookupErr error
	lookupIDs []uuid.UUID
	revokeErr error
	revokeIDs []uuid.UUID
}

func (r *validationSessionRepository) GetAuthSession(_ context.Context, sessionID uuid.UUID) (domain.AuthSession, error) {
	r.lookupIDs = append(r.lookupIDs, sessionID)
	return r.session, r.lookupErr
}

func (r *validationSessionRepository) RevokeSession(_ context.Context, sessionID uuid.UUID) (domain.AuthSession, error) {
	r.revokeIDs = append(r.revokeIDs, sessionID)
	return r.session, r.revokeErr
}

func TestSessionService_Authenticate(t *testing.T) {
	now := time.Now()
	session := domain.AuthSession{
		ID:        uuid.New(),
		UserID:    uuid.New(),
		ExpiresAt: now.Add(time.Hour),
	}
	identity := AccessTokenIdentity{UserID: session.UserID.String(), SessionID: session.ID.String()}
	expired := session
	expired.ExpiresAt = now.Add(-time.Second)
	revoked := session
	revoked.RevokedAt = &now
	mismatched := session
	mismatched.UserID = uuid.New()
	wrongSession := session
	wrongSession.ID = uuid.New()
	databaseError := errors.New("database unavailable")

	tests := []struct {
		name       string
		identity   AccessTokenIdentity
		session    domain.AuthSession
		verifyErr  error
		lookupErr  error
		wantErr    error
		wantLookup bool
	}{
		{name: "active session", identity: identity, session: session, wantLookup: true},
		{name: "invalid token", verifyErr: ErrInvalidAccessToken, wantErr: ErrInvalidAccessToken},
		{name: "malformed session ID", identity: AccessTokenIdentity{UserID: identity.UserID, SessionID: "invalid"}, wantErr: ErrInvalidAccessToken},
		{name: "malformed user ID", identity: AccessTokenIdentity{UserID: "invalid", SessionID: identity.SessionID}, wantErr: ErrInvalidAccessToken},
		{name: "missing session", identity: identity, lookupErr: fmt.Errorf("lookup: %w", ErrAuthSessionNotFound), wantErr: ErrInvalidAccessToken, wantLookup: true},
		{name: "expired session", identity: identity, session: expired, wantErr: ErrInvalidAccessToken, wantLookup: true},
		{name: "revoked session", identity: identity, session: revoked, wantErr: ErrInvalidAccessToken, wantLookup: true},
		{name: "mismatched user", identity: identity, session: mismatched, wantErr: ErrInvalidAccessToken, wantLookup: true},
		{name: "mismatched session", identity: identity, session: wrongSession, wantErr: ErrInvalidAccessToken, wantLookup: true},
		{name: "database error", identity: identity, lookupErr: databaseError, wantErr: databaseError, wantLookup: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			repo := &validationSessionRepository{session: tt.session, lookupErr: tt.lookupErr}
			service := NewSessionService(repo, validationTokenManager{identity: tt.identity, err: tt.verifyErr}, nil)

			got, err := service.Authenticate(context.Background(), "test-access-token")
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("Authenticate error = %v, want %v", err, tt.wantErr)
			}
			if tt.wantErr == nil && got != session {
				t.Error("Authenticate did not return the validated session")
			}
			if tt.wantErr != nil && got != (domain.AuthSession{}) {
				t.Error("Authenticate returned a session for an invalid request")
			}
			if tt.wantLookup {
				if len(repo.lookupIDs) != 1 || repo.lookupIDs[0] != session.ID {
					t.Error("expected exactly one lookup for the token's session ID")
				}
			} else if len(repo.lookupIDs) != 0 {
				t.Error("invalid token claims must be rejected before a session lookup")
			}
		})
	}
}

func TestSessionService_RevokeSessionUsesAuthentication(t *testing.T) {
	session := domain.AuthSession{ID: uuid.New(), UserID: uuid.New(), ExpiresAt: time.Now().Add(time.Hour)}
	identity := AccessTokenIdentity{UserID: session.UserID.String(), SessionID: session.ID.String()}
	mismatched := session
	mismatched.UserID = uuid.New()
	databaseError := errors.New("database unavailable")

	tests := []struct {
		name       string
		session    domain.AuthSession
		revokeErr  error
		wantErr    error
		wantRevoke bool
	}{
		{name: "active session", session: session, wantRevoke: true},
		{name: "mismatched user", session: mismatched, wantErr: ErrInvalidAccessToken},
		{name: "session removed during revocation", session: session, revokeErr: ErrAuthSessionNotFound, wantErr: ErrInvalidAccessToken, wantRevoke: true},
		{name: "database error", session: session, revokeErr: databaseError, wantErr: databaseError, wantRevoke: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			repo := &validationSessionRepository{session: tt.session, revokeErr: tt.revokeErr}
			service := NewSessionService(repo, validationTokenManager{identity: identity}, nil)

			err := service.RevokeSession(context.Background(), "test-access-token")
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("RevokeSession error = %v, want %v", err, tt.wantErr)
			}
			if tt.wantRevoke {
				if len(repo.revokeIDs) != 1 || repo.revokeIDs[0] != session.ID {
					t.Error("expected the authenticated session to be revoked")
				}
			} else if len(repo.revokeIDs) != 0 {
				t.Error("invalid credentials must be rejected before revocation")
			}
		})
	}
}
