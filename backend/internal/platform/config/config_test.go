package config

import "testing"

func TestAuthenticationConfig(t *testing.T) {
	tests := []struct {
		name, environment, frontend, roadmap, callback, sameSite string
		wantOrigin, wantRoadmap, wantSameSite                    string
		wantSecure, wantErr                                      bool
	}{
		{name: "local defaults", callback: "http://localhost:8081/api/v1/auth/google/callback", wantOrigin: "http://localhost:3000", wantRoadmap: "http://localhost:3000/roadmaps", wantSameSite: "Lax"},
		{name: "production", environment: "production", frontend: "https://app.example.com:443", roadmap: "https://app.example.com/roadmaps", callback: "https://api.example.com/api/v1/auth/google/callback", wantOrigin: "https://app.example.com", wantRoadmap: "https://app.example.com/roadmaps", wantSameSite: "Lax", wantSecure: true},
		{name: "cross-site HTTPS", environment: "production", frontend: "https://app.example.com", roadmap: "https://app.example.com/roadmaps", callback: "https://api.example.org/api/v1/auth/google/callback", sameSite: "None", wantOrigin: "https://app.example.com", wantRoadmap: "https://app.example.com/roadmaps", wantSameSite: "None", wantSecure: true},
		{name: "insecure production", environment: "production", frontend: "http://localhost:3000", roadmap: "https://app.example.com/roadmaps", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "insecure production callback", environment: "production", frontend: "https://app.example.com", roadmap: "https://app.example.com/roadmaps", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "insecure production roadmap page", environment: "production", frontend: "https://app.example.com", roadmap: "http://localhost:3000/roadmaps", callback: "https://api.example.com/api/v1/auth/google/callback", wantErr: true},
		{name: "insecure None", callback: "http://localhost:8081/api/v1/auth/google/callback", sameSite: "None", wantErr: true},
		{name: "untrusted public HTTP", frontend: "http://app.example.com", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "wildcard origin", frontend: "https://*.example.com", callback: "https://api.example.com/api/v1/auth/google/callback", wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("APP_ENV", tt.environment)
			t.Setenv("FRONTEND_ORIGIN", tt.frontend)
			t.Setenv("ROADMAP_URL", tt.roadmap)
			t.Setenv("GOOGLE_REDIRECT_URL", tt.callback)
			t.Setenv("COOKIE_SAMESITE", tt.sameSite)
			cfg, err := Load()
			if (err != nil) != tt.wantErr {
				t.Fatalf("Load error = %v, want error %v", err, tt.wantErr)
			}
			if !tt.wantErr && (cfg.FrontendOrigin != tt.wantOrigin || cfg.RoadmapURL != tt.wantRoadmap || cfg.CookieSameSite != tt.wantSameSite || cfg.SecureCookies != tt.wantSecure) {
				t.Error("unexpected browser authentication configuration")
			}
		})
	}
}
