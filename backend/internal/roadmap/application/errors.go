package application

import (
	"errors"
)

var ErrRoadmapNotFound = errors.New("roadmap not found")
var ErrInvalidRoadmapTitle = errors.New("invalid roadmap title")
var ErrRoadmapMismatch = errors.New("parent topic belongs to another roadmap")
var ErrHierarchyDepthExceeded = errors.New("maximum topic hierarchy depth exceeded")
var ErrHierarchyCycle = errors.New("circular topic hierarchy")
var ErrInvalidTopicTitle = errors.New("invalid topic title")
var ErrTopicNotFound = errors.New("topic not found")
var ErrInvalidMetadata = errors.New("invalid title or description fields")
