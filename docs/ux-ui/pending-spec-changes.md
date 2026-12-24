# Specification Change Log

## 1. Overview

This document records approved specification changes introduced during the UI/UX design phase.

The source-of-truth documents remain the functional requirements, non-functional requirements, software architecture, database design, OpenAPI specification, and Jira user stories.

An applied specification change does not indicate that the corresponding feature has been implemented or tested.

Sources include the Roadmap Platform Figma designs and decisions approved by the project owner.

---

## CR-01 — Topic Movement

**Status:** Specifications applied. Jira and activity diagram updates pending.

### Description

Users can reorganize their roadmap by moving topics between parents or moving them to the top level.

Desktop users can perform this operation through drag and drop. Mobile and keyboard users can use the "Move to..." action.

### Business Rules

1. Topics can only be moved within the same roadmap.
2. Moving a topic preserves its descendants, notes, learning resources, and existing learning statuses.
3. The destination may be another topic or the roadmap root.
4. The resulting hierarchy must not exceed three levels, including the moved subtree.
5. A topic cannot be moved into itself or any of its descendants.
6. Moving a topic to a different parent is prohibited if the moved topic participates in any dependency relationship.
7. Moving a topic to its current parent is treated as a no-op and does not update timestamps.
8. Topics retain creation-date ordering after movement.
9. When the destination is a leaf topic, its learning status is removed and it becomes a parent topic with derived progress.
10. The interface requires confirmation before a move that removes an existing learning status.
11. When the former parent loses its last child, it becomes a leaf topic with the status Not Started.
12. Topic movement must be atomic.
13. Roadmap-level locking must prevent concurrent hierarchy and dependency modifications from violating business invariants.
14. Progress and availability must be recalculated for all affected topics and the roadmap.
15. Topic movement does not support Undo.

### API Contract

Endpoint:

    POST /topics/{topic_id}/move

Request body:

    {
      "parent_id": "uuid or null"
    }

A null parent_id moves the topic to the roadmap root.

The operation returns the updated topic upon success.

Relevant error codes:

- HIERARCHY_DEPTH_EXCEEDED
- HIERARCHY_CYCLE
- TOPIC_HAS_DEPENDENCIES
- ROADMAP_MISMATCH

Authentication and ownership rules continue to apply.

### Affected Documents

| Document                       | Change                                           |
| ------------------------------ | ------------------------------------------------ |
| functional-requirements.md     | FR-09, FR-13, FR-22                              |
| api/openapi.yaml               | Topic movement endpoint and schema               |
| db-design.md                   | Hierarchy constraints, transactions, and locking |
| non-functional-requirements.md | Topic movement testing requirements              |
| project-definition.md          | Topic reorganization scope                       |
| ux-ui/design-brief.md          | Drag-and-drop and Move to interaction            |

### Database Impact

No database schema changes are required because the topics table already contains parent_id.

### Remaining Work

- Create a Move Topic user story in Jira.
- Update relevant acceptance criteria.
- Create docs/activity/move-topic.drawio.
- Implement and test topic movement.

---

## CR-02 — Roadmap Activity Timestamp

**Status:** Specifications applied. Jira update pending.

### Decision

Option A is approved.

The existing Roadmap.updated_at field represents the most recent activity within the roadmap.

A separate last_activity_at field is not required.

### Business Rules

Roadmap activity includes:

- Updating the roadmap title or description.
- Creating, editing, moving, or deleting topics.
- Adding or removing dependencies.
- Updating learning statuses.
- Creating, editing, or deleting notes.
- Creating, editing, or deleting learning resources.

The roadmap activity timestamp must be updated within the same transaction as the corresponding modification.

Operations that do not modify learning data do not update the activity timestamp.

### API Behavior

GET /roadmaps returns roadmaps ordered by updated_at in descending order.

The most recently updated roadmap appears first.

Alternative sorting options are outside the MVP scope.

### Affected Documents

| Document                   | Change                                          |
| -------------------------- | ----------------------------------------------- |
| functional-requirements.md | FR-05                                           |
| api/openapi.yaml           | Roadmap ordering and updated_at semantics       |
| db-design.md               | Activity timestamp and transaction requirements |
| ux-ui/design-brief.md      | Home roadmap ordering                           |

### Database Impact

No database schema changes are required.

An additional index may be considered if measured query performance requires it.

---

## DEC-07 — Markdown Notes

**Status:** Specifications applied. Jira update pending.

### Description

Notes are stored as Markdown source text and support two modes:

- Write: Edit raw Markdown.
- Preview: Display rendered Markdown.

### Supported Features

- Headings.
- Bold and italic text.
- Ordered and unordered lists.
- Tables.
- Links.
- Inline code.
- Fenced code blocks.
- Inline and block mathematical notation using LaTeX.
- Automatic saving.

### Excluded Features

- Rich-text editing.
- Embedded HTML.
- File uploads.
- Image uploads.
- Formatting toolbars.

### Security Requirements

- Raw HTML must not be executed.
- Rendered content must be protected against XSS.
- Supported link schemes are HTTP, HTTPS, and mailto.
- External links must use appropriate security attributes.
- Invalid mathematical expressions must not compromise rendering or security.

### Approved Frontend Dependencies

- react-markdown
- remark-gfm
- remark-math
- rehype-katex
- katex
- rehype-sanitize

The exact integration and sanitization configuration must be reviewed and tested during frontend implementation.

### Affected Documents

| Document                       | Change                          |
| ------------------------------ | ------------------------------- |
| functional-requirements.md     | FR-20                           |
| non-functional-requirements.md | NFR-SEC-07                      |
| software-architecture.md       | Markdown rendering dependencies |
| AGENTS.md                      | Approved frontend dependencies  |
| ux-ui/design-brief.md          | Markdown editor requirements    |
| api/openapi.yaml               | Note content description        |

### Database and API Impact

The existing Note.content field remains a string containing Markdown source.

No database schema or API payload structure changes are required.

---

## DEC-11a — Theme Selection

**Status:** Specifications applied. Jira update pending.

### Description

The application supports three theme preferences:

- Light.
- Dark.
- System.

### Behavior

- Theme selection is available through the account menu.
- System mode follows the operating system preference.
- Changes to the system preference are reflected automatically.
- Theme preferences are stored locally in the browser.
- Preferences are not synchronized across devices.
- The selected theme is applied before the initial page is displayed.
- Both themes must satisfy the accessibility requirements.

### Affected Documents

| Document                       | Change                                 |
| ------------------------------ | -------------------------------------- |
| functional-requirements.md     | FR-23                                  |
| non-functional-requirements.md | Theme accessibility requirements       |
| ux-ui/design-brief.md          | Theme selection and visual consistency |

### Database and API Impact

Frontend-only feature.

No database or API changes are required.

---

## DEC-11b — Collapsible Topic Explorer

**Status:** Specifications applied. Jira update pending.

### Desktop Behavior

- Users can collapse and expand the topic explorer.
- A visible control allows users to reopen the explorer.
- Ctrl+B or Command+B toggles explorer visibility.
- The shortcut does not trigger while users are editing notes, typing into input fields, or composing text through an input method editor.
- Collapsing the explorer increases the available workspace.
- The selected topic and expanded tree branches are preserved.
- Explorer visibility is remembered locally.

### Mobile Behavior

- The topic explorer opens through a bottom sheet.
- The sheet can expand to full-screen height.
- The current topic is highlighted.
- Selecting a topic closes the sheet.
- Topic management actions remain accessible.

### Global Navigation

The global navigation bar contains:

- Product logo or name, linking to Home.
- User avatar and account menu.

Topic hierarchy breadcrumbs remain inside the topic workspace.

### Affected Documents

| Document                   | Change                           |
| -------------------------- | -------------------------------- |
| functional-requirements.md | FR-18                            |
| ux-ui/design-brief.md      | Navigation and interaction model |

### Database and API Impact

Frontend-only feature.

No database or API changes are required.

---

## DEC-12 — Neutral Visual Identity

**Status:** Superseded by DEC-13.

The previously proposed neutral visual direction has been replaced by the approved provisional MVP design.

This decision is retained for historical reference and must not override the current Figma design.

---

## DEC-13 — Provisional MVP Visual Identity

**Status:** Specifications applied.

### Description

The approved Figma design serves as the provisional visual identity for the MVP.

### Design Principles

- Clean and professional productivity interface.
- Rounded workspace and explorer panels.
- Restrained use of color.
- Consistent filled button styles.
- Compact topic explorer.
- Small parent topic progress percentages.
- Clear learning status indicators.
- Consistent typography and spacing.
- Shared components and semantic design tokens.
- Support for Light and Dark themes.

### Accessibility

Learning statuses must be distinguishable through icon shapes and accessible labels without relying solely on color.

Both themes must satisfy the approved accessibility requirements.

### Branding

The final product name, logo, and visual identity may be revisited after the MVP.

Design inspiration must not result in copying another product's identity, trademarks, or proprietary interface.

### Affected Documents

| Document                       | Change                                |
| ------------------------------ | ------------------------------------- |
| ux-ui/design-brief.md          | Provisional visual identity           |
| non-functional-requirements.md | Status and accessibility requirements |

---

## CR-03 — Interactive Dependency Graph Viewer

**Status:** Approved for the MVP by the project owner. Repository specifications updated. Jira reconciliation and frontend implementation are pending.

The graph is a second way to navigate a roadmap alongside the explorer. The MVP includes automatic layout, pan and zoom, topic selection and directional highlighting within each sibling group. Users can open a parent topic or navigate into its subtopics. Manual positioning, stored coordinates, canvas dependency editing, drawing, annotations and real-time collaboration remain outside scope.

React Flow is the chosen renderer. ELK.js is proposed for automatic layout, subject to client-side performance validation. The existing topics, dependencies and selected-topic availability reads cover the data needs without an API or database migration. See [FR-24 and its acceptance example](../functional-requirements.md#fr-24-explore-the-dependency-graph), the [data mapping](../software-architecture.md#dependency-graph-viewer) and the [viewer interaction design](design-brief.md#61-dependency-graph-viewer-fr-24).

---

## Resolved Questions

### Q1 — Skipped Topics and Progress

**Status:** Resolved.

Skipped leaf topics remain in the total number of leaf topics used for progress calculation.

Skipped topics satisfy prerequisite requirements but do not contribute to completed progress.

A roadmap containing skipped leaf topics cannot reach 100% completion unless those topics are subsequently completed or marked as Already Known.

### Q2 — Note Format

**Status:** Resolved by DEC-07.

Notes use Markdown with Write and Preview modes.

### Q3 — Leaf and Parent Transitions

**Status:** Resolved by CR-01 and FR-13.

- A leaf topic that receives its first child loses its manually assigned learning status.
- A parent topic that loses its final child becomes a leaf topic with the status Not Started.

### Q4 — Documentation Path

**Status:** Resolved.

The correct design brief path is:

    docs/ux-ui/design-brief.md

The software architecture filename is:

    docs/software-architecture.md

---

## Specification Reconciliation Status

| Change  | Specification Status |
| ------- | -------------------- |
| CR-01   | Applied              |
| CR-02   | Applied              |
| CR-03   | Applied              |
| DEC-07  | Applied              |
| DEC-11a | Applied              |
| DEC-11b | Applied              |
| DEC-12  | Superseded           |
| DEC-13  | Applied              |

CR-03 was verified against OpenAPI v0.3.0 and requires no contract change.

The previously generated spec-changes.patch has already been applied. It must not be applied again.

---

## Remaining Work

### Documentation and Planning

- Update affected Jira user stories and acceptance criteria.
- Create the topic movement activity diagram.
- Verify consistency between Jira and the repository documentation.
- Commit the finalized specification changes.

### Implementation

- Initialize the project structure.
- Implement database migrations.
- Implement backend services.
- Implement frontend features.
- Write automated tests.
- Prepare deployment infrastructure.
