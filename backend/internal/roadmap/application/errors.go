package application

import (
	"errors"
)

var ErrRoadmapNotFound = errors.New("roadmap not found")
var ErrInvalidRoadmapTitle = errors.New("invalid roadmap title")