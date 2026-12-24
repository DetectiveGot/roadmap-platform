package application

import (
	"context"
	"net/url"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
	"uuid"

	"github.com/DetectiveGot/roadmap-platform/backend/internal/roadmap/domain"
)

type WorkspaceService struct {
	workspace WorkspaceRepository
}

func NewWorkspaceService(workspace WorkspaceRepository) *WorkspaceService {
	return &WorkspaceService{workspace: workspace}
}

func (s *WorkspaceService) GetNote(ctx context.Context, userID, topicID uuid.UUID) (domain.Note, error) {
	return s.workspace.GetNote(ctx, userID, topicID)
}

func (s *WorkspaceService) PutNote(ctx context.Context, userID, topicID uuid.UUID, content string) (domain.Note, bool, error) {
	if !validNoteContent(content) {
		return domain.Note{}, false, ErrInvalidNote
	}
	return s.workspace.PutNote(ctx, userID, topicID, content)
}

func validNoteContent(content string) bool {
	// PostgreSQL TEXT cannot represent NUL. All other valid UTF-8 source,
	// including empty strings, line endings and whitespace, is preserved.
	return utf8.ValidString(content) && !strings.ContainsRune(content, '\x00')
}

func (s *WorkspaceService) DeleteNote(ctx context.Context, userID, topicID uuid.UUID) error {
	return s.workspace.DeleteNote(ctx, userID, topicID)
}

func (s *WorkspaceService) ListResources(ctx context.Context, userID, topicID uuid.UUID) ([]domain.LearningResource, error) {
	return s.workspace.ListResources(ctx, userID, topicID)
}

func (s *WorkspaceService) GetResource(ctx context.Context, userID, resourceID uuid.UUID) (domain.LearningResource, error) {
	return s.workspace.GetResource(ctx, userID, resourceID)
}

func (s *WorkspaceService) CreateResource(ctx context.Context, userID, topicID uuid.UUID, title, rawURL string) (domain.LearningResource, error) {
	patch, err := normalizeResourcePatch(ResourcePatch{Title: &title, URL: &rawURL})
	if err != nil {
		return domain.LearningResource{}, err
	}
	return s.workspace.CreateResource(ctx, userID, topicID, *patch.Title, *patch.URL)
}

func (s *WorkspaceService) UpdateResource(ctx context.Context, userID, resourceID uuid.UUID, patch ResourcePatch) (domain.LearningResource, error) {
	patch, err := normalizeResourcePatch(patch)
	if err != nil {
		return domain.LearningResource{}, err
	}
	return s.workspace.UpdateResource(ctx, userID, resourceID, patch)
}

func (s *WorkspaceService) DeleteResource(ctx context.Context, userID, resourceID uuid.UUID) error {
	return s.workspace.DeleteResource(ctx, userID, resourceID)
}

// A nil field is omitted; only the supplied, validated fields are changed.
type ResourcePatch struct {
	Title *string
	URL   *string
}

func (p ResourcePatch) Apply(title, rawURL string) (string, string, bool) {
	newTitle, newURL := title, rawURL
	if p.Title != nil {
		newTitle = *p.Title
	}
	if p.URL != nil {
		newURL = *p.URL
	}
	return newTitle, newURL, newTitle != title || newURL != rawURL
}

func normalizeResourcePatch(patch ResourcePatch) (ResourcePatch, error) {
	if patch.Title == nil && patch.URL == nil {
		return ResourcePatch{}, ErrInvalidResource
	}
	if patch.Title != nil {
		title := strings.TrimSpace(*patch.Title)
		if title == "" || !utf8.ValidString(title) || strings.ContainsRune(title, '\x00') {
			return ResourcePatch{}, ErrInvalidResource
		}
		patch.Title = &title
	}
	if patch.URL != nil && !validResourceURL(*patch.URL) {
		return ResourcePatch{}, ErrInvalidResource
	}
	return patch, nil
}

func validResourceURL(raw string) bool {
	if !utf8.ValidString(raw) || (!strings.HasPrefix(raw, "http://") && !strings.HasPrefix(raw, "https://")) || strings.IndexFunc(raw, func(r rune) bool {
		return unicode.IsSpace(r) || unicode.IsControl(r) || strings.ContainsRune("<>\"{}|\\^`", r)
	}) >= 0 {
		return false
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Hostname() == "" {
		return false
	}
	if port := parsed.Port(); port != "" {
		number, err := strconv.ParseUint(port, 10, 16)
		if err != nil || number == 0 {
			return false
		}
	} else if strings.HasSuffix(parsed.Host, ":") {
		return false
	}
	// Parse leaves RawQuery untouched, so verify all percent escapes as well.
	_, err = url.PathUnescape(raw)
	return err == nil
}
