package google

import (
	"context"
	"errors"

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
		return application.GoogleIdentity{}, errors.New("missing OAuth parameters")
	}
	token, err := p.oauthConfig.Exchange(
		ctx,
		code,
		oauth2.VerifierOption(codeVerifier),
	)
	if err != nil {
		return application.GoogleIdentity{}, err
	}

	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return application.GoogleIdentity{}, errors.New("missing ID token")
	}

	idToken, err := p.verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return application.GoogleIdentity{}, err
	}
	if idToken.Nonce != nonce {
		return application.GoogleIdentity{}, errors.New("invalid nonce")
	}
	var claims struct {
		Email string `json:"email"`
		Name  string `json:"name"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return application.GoogleIdentity{}, err
	}
	if idToken.Subject == "" || claims.Email == "" {
		return application.GoogleIdentity{}, errors.New("incomplete Google identity")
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
