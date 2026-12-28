package config

import (
	"errors"
	"net"
	"net/url"
	"os"
	"strings"
)

type Config struct {
	Port               string
	DatabaseURL        string
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	JWTSecret          string
	RoadmapURL         string
	FrontendOrigin     string
	SecureCookies      bool
	CookieSameSite     string
}

func Load() (Config, error) {
	port := os.Getenv("PORT")
	databaseURL := os.Getenv("DATABASE_URL")
	googleClientID := os.Getenv("GOOGLE_CLIENT_ID")
	googleClientSecret := os.Getenv("GOOGLE_CLIENT_SECRET")
	googleRedirectURL := os.Getenv("GOOGLE_REDIRECT_URL")
	JWTSecret := os.Getenv("JWT_SECRET")
	if port == "" {
		port = "8081"
	}
	environment := os.Getenv("APP_ENV")
	if environment == "" {
		environment = "development"
	}
	if environment != "development" && environment != "production" {
		return Config{}, errors.New("APP_ENV must be development or production")
	}
	frontendOrigin := os.Getenv("FRONTEND_ORIGIN")
	if frontendOrigin == "" {
		frontendOrigin = "http://localhost:3000"
	}
	production := environment == "production"
	frontend, err := parseWebURL(frontendOrigin, production)
	if err != nil {
		return Config{}, errors.New("FRONTEND_ORIGIN must be an absolute HTTPS URL (HTTP is allowed for local development)")
	}
	roadmapURL := os.Getenv("ROADMAP_URL")
	if roadmapURL == "" {
		roadmapURL = "http://localhost:3000/roadmaps"
	}
	roadmap, err := parseWebURL(roadmapURL, production)
	if err != nil {
		return Config{}, errors.New("ROADMAP_URL must be an absolute HTTPS URL (HTTP is allowed for local development)")
	}
	redirect, err := parseWebURL(googleRedirectURL, production)
	if err != nil {
		return Config{}, errors.New("GOOGLE_REDIRECT_URL must be an absolute HTTPS URL (HTTP is allowed for local development)")
	}
	secureCookies := production || redirect.Scheme == "https"
	sameSite := strings.ToLower(os.Getenv("COOKIE_SAMESITE"))
	switch sameSite {
	case "", "lax":
		sameSite = "Lax"
	case "none":
		if !secureCookies || frontend.Scheme != "https" {
			return Config{}, errors.New("COOKIE_SAMESITE=None requires HTTPS frontend and backend URLs")
		}
		sameSite = "None"
	default:
		return Config{}, errors.New("COOKIE_SAMESITE must be Lax or None")
	}
	return Config{
		Port:               port,
		DatabaseURL:        databaseURL,
		GoogleClientID:     googleClientID,
		GoogleClientSecret: googleClientSecret,
		GoogleRedirectURL:  googleRedirectURL,
		JWTSecret:          JWTSecret,
		RoadmapURL:         roadmap.String(),
		FrontendOrigin:     frontend.Scheme + "://" + frontend.Host,
		SecureCookies:      secureCookies,
		CookieSameSite:     sameSite,
	}, nil
}

func parseWebURL(raw string, production bool) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || u.Fragment != "" ||
		u.RawQuery != "" || u.ForceQuery || strings.Contains(u.Host, "*") {
		return nil, errors.New("invalid web URL")
	}
	host := strings.ToLower(u.Hostname())
	if u.Scheme != "https" {
		if u.Scheme != "http" || production || (host != "localhost" && !net.ParseIP(host).IsLoopback()) {
			return nil, errors.New("HTTPS required outside local development")
		}
	}
	port := u.Port()
	if port != "" && !(u.Scheme == "http" && port == "80") && !(u.Scheme == "https" && port == "443") {
		u.Host = net.JoinHostPort(host, port)
	} else if strings.Contains(host, ":") {
		u.Host = "[" + host + "]"
	} else {
		u.Host = host
	}
	return u, nil
}
