package token

import "testing"

func TestRefreshTokenManager_Generate(t *testing.T) {
	manager := NewRefreshTokenManager()

	rawToken, tokenHash, err := manager.Generate()
	if err != nil {
		t.Fatal(err)
	}

	if len(rawToken) != 43 {
		t.Errorf("Expected token length 43, got %d", len(rawToken))
	}

	if len(tokenHash) != 64 {
		t.Errorf("Expected hash length 64, got %d", len(tokenHash))
	}

	if manager.Hash(rawToken) != tokenHash {
		t.Error("Token hash does not match")
	}
}

func TestRefreshTokenManager_UniqueTokens(t *testing.T) {
	manager := NewRefreshTokenManager()

	token1, hash1, err := manager.Generate()
	if err != nil {
		t.Fatal(err)
	}

	token2, hash2, err := manager.Generate()
	if err != nil {
		t.Fatal(err)
	}

	if token1 == token2 {
		t.Error("Expected different tokens")
	}

	if hash1 == hash2 {
		t.Error("Expected different hashes")
	}
}
