# Functional Requirements

## 1. Overview

This document defines the functional requirements for the Roadmap Platform MVP.

The platform enables users to organize, manage, and track their self-directed learning through hierarchical roadmaps and prerequisite relationships.

## 2. Authentication

### FR-01: Google Authentication

- Users authenticate exclusively through Google OpenID Connect.
- First-time users automatically receive an application account.
- Returning users authenticate using their existing account.
- Successful authentication redirects users to the home page, which lists their roadmaps.
- Failed authentication must not create an account or authenticated session.
- Users can retrieve their current account information using their active application session.

### FR-02: Logout

- Authenticated users can log out.
- Logout invalidates the corresponding application authentication session.
- Users can log out while their refresh token remains valid, including after access-token expiration.
- Logging out does not sign the user out of their Google account.

### FR-23: Theme Selection

- Users can choose a Light, Dark, or System theme from the account menu.
- System follows the operating system's colour-scheme preference and updates when it changes.
- The choice is stored locally on the device and applied before the first page render.
- Theme selection does not require a server request and is not synchronized between devices.

### FR-03: Access Control

- Personal roadmaps and associated learning data are accessible only to their owners.
- Unauthorized access must be rejected by the backend.

### FR-26: Landing Page

Added after the MVP. Approved on 2026-12-28.

- Anyone can open the landing page without signing in.
- It explains what the platform does, with one example roadmap.
- Visitors can start Google sign-in from it.
- Users who are already signed in can go from it to their roadmaps.
- It links to a public privacy page, which says what the platform saves about people and why. Added on 2026-12-29.

## 3. Roadmap Management

### FR-04: Create Roadmap

- Users can create multiple personal roadmaps.
- A roadmap requires a title.
- A description is optional.
- Roadmaps created this way contain no topics. FR-25 describes creating one with its topics.

### FR-25: Create Roadmap from a List

Added after the MVP. Approved on 2026-12-28.

- Users can write or paste a text list that describes a whole roadmap, and create it in one go.
- The list can contain the roadmap's title and description, topics with descriptions, subtopics, and prerequisites between topics in the same group. It cannot contain links, notes or learning statuses.
- Before anything is created, users see the topics the list makes and any problems in it. A list with problems cannot be created.
- The rules for hierarchy (FR-08) and dependencies (FR-10) also apply to lists.
- The roadmap is created completely or not at all.
- One list can contain at most 500 topics and 1,000 dependencies.
- Users can copy a prompt that asks an external AI chat to write the list. The platform itself does not connect to an AI.

### FR-05: View Roadmaps

- Users can view their personal roadmaps.
- Each roadmap displays its title, description, learning progress, and time of last activity.
- Roadmaps are listed by most recent activity, newest first. No other sort order is provided in the MVP.
- Activity includes any change to the roadmap or its learning data: editing the roadmap; creating, editing, moving, or deleting a topic; adding or removing a dependency; changing a learning status; and creating, editing, or deleting a note or learning resource.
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

### FR-22: Move Topic

- Users can move a topic to a different parent topic, or to the top level, within the same roadmap.
- Moving a topic to its current parent is a no-op: nothing changes and no activity is recorded.
- Desktop users can move topics by drag and drop in the topic explorer. A "Move to…" action provides the same operation for keyboard and mobile users.
- A move keeps the topic's descendants, notes, learning resources, and learning statuses.
- A move is rejected when:
  - the resulting hierarchy would exceed three levels, including the depth of the moved subtree;
  - the destination is the topic itself or one of its descendants;
  - the moved topic has any dependency, as prerequisite or as dependent. Users must remove those dependencies first.
- Topics keep creation-date ordering. A moved topic appears among its new siblings according to its creation date.
- If the destination is a leaf topic, its learning status is removed and its progress becomes derived. The interface asks for confirmation first.
- If the former parent has no remaining subtopics, it becomes a leaf topic with the status Not Started.
- A move is atomic. Progress and availability are recalculated for all affected topics and the roadmap.
- The interface does not offer Undo for a move unless the original state can be fully restored, including any learning status that the move removed or reset. In the MVP, moves are confirmed instead of undone.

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

When a parent topic loses its last subtopic, through deletion or a move, it becomes a leaf topic with the status Not Started. When a leaf topic receives its first subtopic, its learning status is removed and its progress becomes derived.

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
- Skipped leaf topics remain in the total. A roadmap that contains skipped topics therefore cannot reach 100%.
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
- On desktop, users can hide and reopen the topic explorer with a button or the Ctrl/⌘ + B shortcut. The shortcut is ignored while the user is typing in a text field or editing notes.
- Hiding the explorer keeps the selected topic and the expanded branches. Its visibility is remembered on the device.
- On mobile, the topic explorer opens as a bottom sheet.

### FR-24: Explore the dependency graph

- Users can switch between **Explorer** and **Graph** within an owned roadmap. Both views open the same topic workspace. Switching views retains the selected topic and restores the explorer's expanded branches.
- The graph shows one sibling group at a time. From the roadmap overview it opens at the root. From a selected topic it opens at that topic's sibling group with the topic selected. Users can enter a parent's children and navigate back to an ancestor group or the root through all three supported levels.
- Each topic in the group is a node, including topics with zero dependencies. Each stored prerequisite relationship in the group is one arrow from prerequisite to dependent. The hierarchy determines group membership. Ancestor and transitive prerequisites affect availability under FR-16 and FR-17 and do not create additional arrows.
- Nodes are arranged automatically. Users can pan and zoom. These interactions only change the view and do not record roadmap activity or persist coordinates.
- Selecting a node shows the topic's details before opening its workspace, including when the topic is blocked. The details show its title, its learning status or derived progress, its availability, and its direct prerequisites and dependents. Users can change a leaf topic's learning status from the details. A separate **Open topic** action opens the topic workspace. In the graph, selection highlights its **direct prerequisites** (incoming arrows) and **direct dependents** (outgoing arrows), their nodes and their connecting edges. A separate action on a parent opens its child group.
- Each node shows its title, availability and either its leaf learning status or its derived parent progress. Availability comes from the backend and can be blocked even when the topic has no incoming arrow in the current group. The topic workspace lists unmet prerequisites under FR-17.

**Acceptance example.** This uses sample topic names. At the root, Mathematics is a prerequisite of ML fundamentals. Inside ML fundamentals, Supervised learning → Linear regression → Model evaluation are sibling dependencies. Selecting Linear regression shows its details and highlights Supervised learning as its prerequisite and Model evaluation as its dependent. **Open topic** then opens Linear regression's workspace. Supervised learning can be blocked by Mathematics even though it has no incoming arrow in this group. Supervised learning can still be selected and opened, and returning to the root reveals the Mathematics → ML fundamentals edge.

## 8. Topic Workspace

### FR-19: Access Topic Workspace

Every topic, regardless of hierarchy level, has a dedicated workspace containing:

- Topic information
- Learning status or derived progress
- Subtopics
- Prerequisites
- Notes
- Learning resources

### FR-27: Ask an External AI about a Topic

Added after the MVP. Approved on 2026-12-29.

- On a topic without subtopics, users can open ChatGPT or Claude in a new tab with a question that asks it to teach the topic. They can also copy the question for another AI chat.
- The question contains the roadmap's title, the topic's title, description and parent, the topics already learned, and the topics that need this one next. It never contains notes or learning resources.
- Nothing is sent until the user chooses to. The platform itself does not connect to an AI, and it does not save the answer.

### FR-20: Manage Notes

- Each topic may have one independent note document.
- Notes are written in Markdown, with a Write mode (plain-text source) and a Preview mode (rendered output).
- Supported syntax: headings, ordered and unordered lists, tables, links, inline code and code blocks, and LaTeX math (`$…$` inline, `$$…$$` block).
- Notes are saved automatically while the user writes.
- Rich-text (WYSIWYG) editing, embedded HTML, and file or image uploads in notes are not supported.
- Users can create, view, edit, and delete notes.
- Notes belong exclusively to their associated topic.

### FR-21: Manage Learning Resources

- Users can associate multiple learning resources with a topic.
- Each resource contains a title and URL.
- Users can create, view, edit, and delete resources.
- New or changed resource URLs must use HTTPS. Resources already saved with HTTP are kept.

## 9. MVP Restrictions

The following features are excluded from the MVP:

- Manual node positioning, coordinate persistence, creating or editing dependencies on the graph canvas (including deletion), and freeform drawing or annotations
- AI-assisted roadmap generation
- Social and community features
- Discovery feeds
- Courses and teaching content
- Exercises and assessments
- Collaborative editing
- Calendars and learning schedules
- Cross-roadmap knowledge and progress synchronization
- Learning resource file uploads
- Rich-text note editing and image uploads in notes

## 10. Requirements Management

Detailed user stories and acceptance criteria are maintained in the Roadmap-Dev Jira project (KAN).

This document provides a consolidated reference for product design, implementation, testing, and AI-assisted development.

Any changes to approved requirements must be reflected in the relevant project documentation.
