package application

import "strings"

// MetadataPatch preserves field presence across the application and repository
// boundary. A supplied nil description clears it, whereas absence preserves it.
type MetadataPatch struct {
	Title          *string
	Description    *string
	DescriptionSet bool
}

func normalizeMetadataPatch(patch MetadataPatch, invalidTitle error) (MetadataPatch, error) {
	if patch.Title == nil && !patch.DescriptionSet {
		return MetadataPatch{}, ErrInvalidMetadata
	}
	if patch.Title != nil {
		title := strings.TrimSpace(*patch.Title)
		if title == "" || strings.ContainsRune(title, '\x00') {
			return MetadataPatch{}, invalidTitle
		}
		patch.Title = &title
	}
	if patch.DescriptionSet && !validDescription(patch.Description) {
		return MetadataPatch{}, ErrInvalidMetadata
	}
	return patch, nil
}

func validDescription(description *string) bool {
	return description == nil || !strings.ContainsRune(*description, '\x00')
}

// Apply uses the current persisted values after the repository acquires its lock.
func (p MetadataPatch) Apply(title string, description *string) (string, *string, bool) {
	newTitle, newDescription := title, description
	if p.Title != nil {
		newTitle = *p.Title
	}
	if p.DescriptionSet {
		newDescription = p.Description
	}
	sameDescription := newDescription == description ||
		(newDescription != nil && description != nil && *newDescription == *description)
	return newTitle, newDescription, newTitle != title || !sameDescription
}
