package application

import "errors"

var ErrUserNotFound = errors.New("user not found")
var ErrUserAlreadyExists = errors.New("user already exists")
var ErrInvalidOAuthSession = errors.New("invalid or expired OAuth session")
var ErrOAuthSessionExists = errors.New("OAuth session already exists")
var ErrOAuthSessionStoreFull = errors.New("OAuth session store is full")
var ErrInvalidAccessToken = errors.New("invalid access token")
var ErrInvalidRefreshToken = errors.New("invalid refresh token")
var ErrAuthSessionNotFound = errors.New("authentication session not found")
var ErrInvalidGoogleIdentity = errors.New("invalid Google authentication response")
