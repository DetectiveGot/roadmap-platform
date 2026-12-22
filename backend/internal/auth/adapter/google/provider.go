package google

import (
	"context"
	"errors"
	"fmt"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/auth/application"
	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

type Provider struct {
	oauthConfig oauth2.Config
	verifier    *oidc.IDTokenVerifier
}

var _ application.GoogleIdentityProvider = (*Provider)(nil)

func (p *Provider) AuthorizationURL(
	state, nonce, codeVerifier string,
) string {
	return p.oauthConfig.AuthCodeURL(
		state,
		oidc.Nonce(nonce),
		oauth2.S256ChallengeOption(codeVerifier),
	)
}

func NewProvider(
	ctx context.Context,
	clientID string,
	clientSecret string,
	redirectURL string,
) (*Provider, error) {
	if clientID == "" || clientSecret == "" || redirectURL == "" {
		return nil, errors.New("Google OAuth configuration is incomplete")
	}

	provider, err := oidc.NewProvider(ctx, "https://accounts.google.com")
	if err != nil {
		return nil, err
	}
	return &Provider{
		oauthConfig: oauth2.Config{
			ClientID:     clientID,
			ClientSecret: clientSecret,
			RedirectURL:  redirectURL,
			Endpoint:     provider.Endpoint(),
			Scopes:       []string{oidc.ScopeOpenID, "email", "profile"},
		},
		verifier: provider.Verifier(&oidc.Config{
			ClientID: clientID,
		}),
	}, nil
}

func (p *Provider) ExchangeIdentity(
	ctx context.Context,
	code, nonce, codeVerifier string,
) (application.GoogleIdentity, error) {
	if code == "" || nonce == "" || codeVerifier == "" {
		return application.GoogleIdentity{}, fmt.Errorf("missing OAuth parameters: %w", application.ErrInvalidGoogleIdentity)
	}
	token, err := p.oauthConfig.Exchange(
		ctx,
		code,
		oauth2.VerifierOption(codeVerifier),
	)
	if err != nil {
		var retrieveErr *oauth2.RetrieveError
		if errors.As(err, &retrieveErr) {
			switch retrieveErr.ErrorCode {
			case "invalid_grant", "invalid_request", "access_denied":
				return application.GoogleIdentity{}, application.ErrInvalidGoogleIdentity
			}
		}
		return application.GoogleIdentity{}, err
	}

	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return application.GoogleIdentity{}, fmt.Errorf("missing ID token: %w", application.ErrInvalidGoogleIdentity)
	}

	idToken, err := p.verifier.Verify(ctx, rawIDToken)
	if err != nil {
		if ctx.Err() != nil {
			return application.GoogleIdentity{}, ctx.Err()
		}
		return application.GoogleIdentity{}, application.ErrInvalidGoogleIdentity
	}
	if idToken.Nonce != nonce {
		return application.GoogleIdentity{}, fmt.Errorf("invalid nonce: %w", application.ErrInvalidGoogleIdentity)
	}
	var claims struct {
		Email string `json:"email"`
		Name  string `json:"name"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return application.GoogleIdentity{}, application.ErrInvalidGoogleIdentity
	}
	if idToken.Subject == "" || claims.Email == "" {
		return application.GoogleIdentity{}, fmt.Errorf("incomplete Google identity: %w", application.ErrInvalidGoogleIdentity)
	}
	if claims.Name == "" {
		claims.Name = claims.Email
	}
	return application.GoogleIdentity{
		GoogleSub: idToken.Subject,
		Email:     claims.Email,
		Name:      claims.Name,
	}, nil
}
