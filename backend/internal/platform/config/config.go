package config

import "os"

type Config struct {
	Port               string
	DatabaseURL        string
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	JWTSecret          string
}

func Load() Config {
	port := os.Getenv("PORT")
	databaseURL := os.Getenv("DATABASE_URL")
	googleClientID := os.Getenv("GOOGLE_CLIENT_ID")
	googleClientSecret := os.Getenv("GOOGLE_CLIENT_SECRET")
	googleRedirectURL := os.Getenv("GOOGLE_REDIRECT_URL")
	JWTSecret := os.Getenv("JWT_SECRET")
	if port == "" {
		port = "8081"
	}
	return Config{
		Port:               port,
		DatabaseURL:        databaseURL,
		GoogleClientID:     googleClientID,
		GoogleClientSecret: googleClientSecret,
		GoogleRedirectURL:  googleRedirectURL,
		JWTSecret:          JWTSecret,
	}
}
