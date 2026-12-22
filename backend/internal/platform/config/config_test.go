package config

import "testing"

func TestAuthenticationConfig(t *testing.T) {
	tests := []struct {
		name, environment, frontend, callback, sameSite string
		wantOrigin, wantSameSite                        string
		wantSecure, wantErr                             bool
	}{
		{name: "local defaults", callback: "http://localhost:8081/api/v1/auth/google/callback", wantOrigin: "http://localhost:3000", wantSameSite: "Lax"},
		{name: "production", environment: "production", frontend: "https://app.example.com:443/home", callback: "https://api.example.com/api/v1/auth/google/callback", wantOrigin: "https://app.example.com", wantSameSite: "Lax", wantSecure: true},
		{name: "cross-site HTTPS", environment: "production", frontend: "https://app.example.com", callback: "https://api.example.org/api/v1/auth/google/callback", sameSite: "None", wantOrigin: "https://app.example.com", wantSameSite: "None", wantSecure: true},
		{name: "insecure production", environment: "production", frontend: "http://localhost:3000", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "insecure production callback", environment: "production", frontend: "https://app.example.com", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "insecure None", callback: "http://localhost:8081/api/v1/auth/google/callback", sameSite: "None", wantErr: true},
		{name: "untrusted public HTTP", frontend: "http://app.example.com", callback: "http://localhost:8081/api/v1/auth/google/callback", wantErr: true},
		{name: "wildcard origin", frontend: "https://*.example.com", callback: "https://api.example.com/api/v1/auth/google/callback", wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("APP_ENV", tt.environment)
			t.Setenv("FRONTEND_URL", tt.frontend)
			t.Setenv("GOOGLE_REDIRECT_URL", tt.callback)
			t.Setenv("COOKIE_SAMESITE", tt.sameSite)
			cfg, err := Load()
			if (err != nil) != tt.wantErr {
				t.Fatalf("Load error = %v, want error %v", err, tt.wantErr)
			}
			if !tt.wantErr && (cfg.FrontendOrigin != tt.wantOrigin || cfg.CookieSameSite != tt.wantSameSite || cfg.SecureCookies != tt.wantSecure) {
				t.Error("unexpected browser authentication configuration")
			}
		})
	}
}
