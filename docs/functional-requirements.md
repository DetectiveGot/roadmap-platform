# Functional Requirements

## 1. Overview

This document defines the functional requirements for the Roadmap Platform MVP.

The platform enables users to organize, manage, and track their self-directed learning through hierarchical roadmaps and prerequisite relationships.

## 2. Authentication

### FR-01: Google Authentication

- Users authenticate exclusively through Google OpenID Connect.
- First-time users automatically receive an application account.
- Returning users authenticate using their existing account.
- Successful authentication redirects users to the home page.
- Failed authentication must not create an account or authenticated session.

### FR-02: Logout

- Authenticated users can log out.
- Logout invalidates the corresponding application authentication session.
- Logging out does not sign the user out of their Google account.

### FR-03: Access Control

- Personal roadmaps and associated learning data are accessible only to their owners.
- Unauthorized access must be rejected by the backend.

## 3. Roadmap Management

### FR-04: Create Roadmap

- Users can create multiple personal roadmaps.
- A roadmap requires a title.
- A description is optional.
- Newly created roadmaps contain no topics.

### FR-05: View Roadmaps

- Users can view their personal roadmaps.
- Each roadmap displays its title and learning progress.
- Users can select a roadmap to access its workspace.

### FR-06: Edit and Delete Roadmap

- Users can update roadmap titles and descriptions.
- Users can permanently delete roadmaps.
- Deletion requires confirmation.
- Deleting a roadmap removes its associated learning data.

## 4. Topic Management

### FR-07: Create Topic

- Users can create topics within a roadmap.
- Each topic requires a title and may contain a description.

### FR-08: Create Subtopic

- Topics may contain nested subtopics.
- Topics and subtopics represent the same entity.
- The maximum hierarchy depth is three levels, excluding the roadmap.
- Each topic may have at most one parent.
- Circular hierarchy relationships are prohibited.

### FR-09: Edit and Delete Topic

- Users can update topic titles and descriptions.
- Deleting a topic removes its descendants, associated notes, resources, and dependency relationships.
- Deletion requires confirmation.
- Moving topics between parents is outside MVP scope.

## 5. Knowledge Dependencies

### FR-10: Create Dependency

- Users can define prerequisite relationships between topics.
- Dependencies are directed from prerequisite to dependent.
- Dependencies may only connect sibling topics within the same roadmap.
- Top-level topics are considered siblings.
- Multiple prerequisites are supported.
- Self-dependencies, duplicate dependencies, and directed cycles are prohibited.
- Dependencies collectively form a Directed Acyclic Graph (DAG) within each sibling group.

### FR-11: View Dependencies

- Users can view a topic's prerequisite relationships.
- Dependency relationships must be presented clearly within the interface.

### FR-12: Remove Dependency

- Users can remove existing dependency relationships.
- Removing a dependency must update affected topic availability.

## 6. Learning Progress

### FR-13: Update Learning Status

Users can assign the following learning statuses to leaf topics:

- Not Started
- In Progress
- Completed
- Already Known
- Skipped

Only leaf topics support manually editable learning statuses.

Parent topic progress is derived from descendant leaf topics.

### FR-14: View Topic Progress

- Users can view individual topic progress.
- Parent topic progress is calculated from all descendant leaf topics.
- Completed and Already Known topics contribute to completion.
- Skipped topics do not contribute to completion.

### FR-15: View Roadmap Progress

Roadmap progress is calculated as:

```text
Progress = Completed or Already Known leaf topics
           ------------------------------------- × 100
                    Total leaf topics
```

- All leaf topics have equal weight.
- Parent topics are not counted separately.
- Empty roadmaps have zero progress.
- Progress is recalculated when relevant learning statuses or topic structures change.

## 7. Roadmap Navigation

### FR-16: Identify Available Topics

- The system identifies topics whose prerequisite requirements have been satisfied.
- Completed, Already Known, and Skipped leaf topics satisfy prerequisite requirements.
- A parent topic satisfies a prerequisite when all its descendant leaf topics satisfy it.
- Availability considers prerequisites associated with both the topic and its ancestors.
- Multiple topics may be available simultaneously.

### FR-17: View Unmet Prerequisites

- Users can identify why a topic is blocked.
- The system displays unmet prerequisite topics.
- Availability is guidance rather than an access restriction.
- Blocked topics remain accessible.

### FR-18: Navigate Learning Roadmap

- Users can navigate topics through an expandable and collapsible hierarchy.
- The interface follows a file explorer-style navigation pattern.
- Learning status, progress, and availability indicators are displayed.
- Users can navigate directly to any topic workspace.

## 8. Topic Workspace

### FR-19: Access Topic Workspace

Every topic, regardless of hierarchy level, has a dedicated workspace containing:

- Topic information
- Learning status or derived progress
- Subtopics
- Prerequisites
- Notes
- Learning resources

### FR-20: Manage Notes

- Each topic may have one independent note document.
- Users can create, view, edit, and delete notes.
- Notes belong exclusively to their associated topic.

### FR-21: Manage Learning Resources

- Users can associate multiple learning resources with a topic.
- Each resource contains a title and URL.
- Users can create, view, edit, and delete resources.
- Resource URLs must use HTTP or HTTPS.

## 9. MVP Restrictions

The following features are excluded from the MVP:

- Interactive visual graph editing
- AI-assisted roadmap generation
- Social and community features
- Discovery feeds
- Courses and teaching content
- Exercises and assessments
- Collaborative editing
- Calendars and learning schedules
- Cross-roadmap knowledge and progress synchronization
- Learning resource file uploads

## 10. Requirements Management

Detailed user stories and acceptance criteria are maintained in the Roadmap-Dev Jira project (KAN).

This document provides a consolidated reference for product design, implementation, testing, and AI-assisted development.

Any changes to approved requirements must be reflected in the relevant project documentation.
