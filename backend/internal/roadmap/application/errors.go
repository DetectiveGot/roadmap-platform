package application

import (
	"errors"
)

var ErrRoadmapNotFound = errors.New("roadmap not found")
var ErrInvalidRoadmapTitle = errors.New("invalid roadmap title")
var ErrRoadmapMismatch = errors.New("topic belongs to another roadmap")
var ErrHierarchyDepthExceeded = errors.New("maximum topic hierarchy depth exceeded")
var ErrHierarchyCycle = errors.New("circular topic hierarchy")
var ErrInvalidTopicTitle = errors.New("invalid topic title")
var ErrTopicNotFound = errors.New("topic not found")
var ErrInvalidMetadata = errors.New("invalid title or description fields")
var ErrDependencyNotFound = errors.New("dependency not found")
var ErrSelfDependency = errors.New("self-dependency is prohibited")
var ErrDependencyNotSiblings = errors.New("dependency topics must be siblings")
var ErrDependencyAlreadyExists = errors.New("dependency already exists")
var ErrDependencyCycle = errors.New("dependency would introduce a directed cycle")
var ErrInvalidLearningStatus = errors.New("invalid learning status")
var ErrTopicNotLeaf = errors.New("only leaf topics have editable learning status")
var ErrTopicHasDependencies = errors.New("topic has dependencies")
var ErrNoteNotFound = errors.New("topic note not found")
var ErrResourceNotFound = errors.New("learning resource not found")
var ErrInvalidNote = errors.New("invalid note content")
var ErrInvalidResource = errors.New("invalid learning resource fields")
