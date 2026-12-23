package application

import (
	"errors"
)

var ErrRoadmapNotFound = errors.New("roadmap not found")
var ErrInvalidRoadmapTitle = errors.New("invalid roadmap title")
var ErrInvalidTopicParent = errors.New("invalid topic parent")
var ErrInvalidTopicTitle = errors.New("invalid topic title")
var ErrTopicNotFound = errors.New("topic not found")
var ErrInvalidMetadata = errors.New("invalid title or description fields")
