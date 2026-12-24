package application

import (
	"errors"
	"testing"
)

func TestNoteContentValidation(t *testing.T) {
	for _, content := range []string{"", "  \r\n\t", "# Heading\n\n$x^2$\n$$\\frac{1}{2}$$\n", "Unicode: สวัสดี"} {
		if !validNoteContent(content) {
			t.Fatalf("valid Markdown rejected: %q", content)
		}
	}
	for _, content := range []string{"before\x00after", string([]byte{0xff})} {
		if validNoteContent(content) {
			t.Fatal("invalid text was accepted")
		}
	}
}

func TestResourceURLValidation(t *testing.T) {
	for _, raw := range []string{"http://example.com", "https://example.com/a%20b?q=%23#fragment", "http://localhost:8080/", "https://[::1]:443/path"} {
		if !validResourceURL(raw) {
			t.Fatalf("valid URL rejected: %s", raw)
		}
	}
	for _, raw := range []string{"", "https://", "https:///path", "https://:80/path", "ftp://example.com", "javascript:alert(1)", "//example.com", "example.com", "http:example.com", " https://example.com", "https://example.com/a b", "https://example.com/\n", "https://example.com/%xx", "https://example.com/?q=%xx", "https://example.com:bad", "https://example.com/\\test"} {
		if validResourceURL(raw) {
			t.Fatalf("invalid URL accepted: %q", raw)
		}
	}
}

func TestResourceURLPortValidation(t *testing.T) {
	for _, raw := range []string{"https://example.com:1", "https://[::1]:65535/path"} {
		if !validResourceURL(raw) {
			t.Errorf("valid port rejected: %s", raw)
		}
	}
	for _, raw := range []string{"https://example.com:", "https://[::1]:", "https://example.com:0", "https://example.com:65536", "https://[::1]:99999/path", "https://example.com:123456789012345678901", "https://example.com:-1"} {
		if validResourceURL(raw) {
			t.Errorf("invalid port accepted: %s", raw)
		}
	}
}

func TestResourcePatchValidationAndApply(t *testing.T) {
	str := func(value string) *string { return &value }
	for _, patch := range []ResourcePatch{{}, {Title: str("")}, {Title: str(" \t\n")}, {Title: str("a\x00b")}, {URL: str("https://")}, {Title: str("valid"), URL: str("ftp://example.com")}} {
		if _, err := normalizeResourcePatch(patch); !errors.Is(err, ErrInvalidResource) {
			t.Fatalf("expected invalid resource, got %v", err)
		}
	}
	titlePatch, err := normalizeResourcePatch(ResourcePatch{Title: str("  New title  ")})
	if err != nil {
		t.Fatal(err)
	}
	title, link, changed := titlePatch.Apply("Original", "https://example.com")
	if title != "New title" || link != "https://example.com" || !changed {
		t.Fatal("title-only update must preserve URL")
	}
	urlPatch, err := normalizeResourcePatch(ResourcePatch{URL: str("http://example.org/path#ref")})
	if err != nil {
		t.Fatal(err)
	}
	title, link, changed = urlPatch.Apply(title, link)
	if title != "New title" || link != "http://example.org/path#ref" || !changed {
		t.Fatal("URL-only update must preserve title")
	}
	if _, _, changed := urlPatch.Apply(title, link); changed {
		t.Fatal("identical URL must be a no-op")
	}
}
