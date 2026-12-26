# UI/UX Design Brief

## 1. Product Overview

Roadmap Platform is a self-directed learning management application that helps users organize knowledge, establish learning prerequisites, track progress, and manage learning materials.

The platform supports learning across different domains and is not limited to programming or computer science.

It is a learning management tool rather than a teaching or course delivery platform.

## 2. Reference Documents

The designer must review the following documents before making design decisions:

- `docs/project-definition.md`
- `docs/functional-requirements.md`
- `docs/non-functional-requirements.md`
- `docs/api/openapi.yaml`
- `AGENTS.md`

The approved functional requirements define the product scope. Proposed design improvements must not silently introduce new requirements.

## 3. Design Objectives

The interface should help users:

- Understand what they need to learn.
- Organize complex knowledge into manageable topics.
- Understand relationships between topics.
- Identify what they can learn next.
- Understand their learning progress.
- Maintain notes and learning resources efficiently.
- Stay motivated without introducing unnecessary distractions.

## 4. Target Users

- University students.
- Independent learners.
- Software developers and engineers.
- Researchers.
- Individuals pursuing long-term learning goals.

The interface should accommodate both technical and non-technical users.

## 5. Information Architecture

The proposed application structure consists of:

### 5.1 Landing and Authentication

- Product introduction.
- Sign in with Google.

### 5.2 Home

- Personal roadmap collection, ordered by most recent activity.
- Roadmap titles, descriptions, and progress.
- Roadmap creation, editing, and deletion.
- Navigation to individual roadmap workspaces.

### 5.3 Roadmap Workspace

- Roadmap overview.
- Hierarchical topic explorer and a switch to the dependency graph viewer.
- Selected topic workspace.
- Learning progress.
- Available topics and prerequisite information.
- Topic and dependency management.

### 5.4 Topic Workspace

Every topic, including parent topics, has its own workspace containing:

- Topic information.
- Learning status or derived progress.
- Subtopics.
- Prerequisites and unmet prerequisites.
- Personal notes in Markdown, with Write and Preview modes and LaTeX support.
- Learning resources.

### 5.5 Account Controls

- Current user information.
- Theme selection: Light, Dark, or System.
- Logout.

A dedicated account settings page is not required unless justified by the MVP requirements.

## 6. Core Interaction Model

The roadmap workspace should use a hierarchical navigation pattern inspired by the VS Code file explorer.

The topic explorer should support:

- Expandable and collapsible topic groups.
- Nested topics up to three levels.
- Clear indication of the selected topic.
- Learning status indicators.
- Topic availability indicators.
- Convenient topic creation, editing, and deletion.
- Moving topics to a new parent by drag and drop, with a "Move to…" alternative for keyboard and mobile users. Dropping a topic on its current parent does nothing. Moves are confirmed rather than undone; do not offer Undo unless the original state, including learning statuses, can be fully restored.
- Hiding and reopening the explorer on desktop (Ctrl/⌘ + B), and a bottom sheet on mobile.

The global navigation bar shows only the product logo (link to Home) and the account menu. The topic hierarchy breadcrumb appears inside the topic page.

Selecting any topic opens its corresponding workspace.

The design should adopt the navigation principles of a file explorer without directly copying the visual appearance of VS Code.

### 6.1 Dependency graph viewer (FR-24)

Place the **Explorer / Graph** switch in roadmap navigation. Open Graph at the selected topic's level, or at the root from the overview. Show the current group path with a way back to each level. Keep **Open subtopics** separate from selecting a parent, so learners can read its notes without losing their place.

Use a consistent layout direction and an arrowhead at the dependent end. On selection, distinguish incoming and outgoing connections with direction and the labels **Prerequisites** and **Dependents**. Show their topic names in text as well, so users can understand the same relationships without tracing lines. Keep disconnected topics visible. On an empty roadmap, offer the existing topic creation flow. A group without edges still shows all its topics.

Show the five leaf statuses using the explorer's icons and text. For parents, show derived progress. Label availability separately. A blocked node remains selectable, and its workspace explains unmet prerequisites, including those outside the visible sibling group. A parent with skipped descendants can satisfy a prerequisite below 100% progress.

Support pointer and touch panning, zoom controls and a fit-to-view action. Provide keyboard access to view switching, topic selection, level navigation and viewport controls, with visible focus in both themes. On narrow screens, give the graph the available width and provide a return path from the topic workspace to the selected node and group. Keep the existing mobile explorer sheet available. If layout fails, keep the explorer usable and offer a retry.

## 7. Business Rules Affecting the Interface

- Only leaf topics have manually editable learning statuses.
- Parent topic progress is calculated from descendant leaf topics.
- Completed and Already Known topics contribute to progress.
- Skipped topics satisfy prerequisites but do not contribute to progress, and they remain in the progress total.
- Topics with dependencies cannot change parent until those dependencies are removed.
- Blocked topics remain accessible.
- Dependencies may only connect sibling topics.
- Invalid dependencies, including circular relationships, must be rejected.
- Destructive operations require confirmation.
- Deleting a parent topic also deletes its descendants and associated learning data.
- Every topic has independent notes and learning resources.

The interface must clearly communicate these rules without requiring users to understand the underlying graph algorithms or database structure.

## 8. Visual Direction

The proposed visual direction is a modern, professional productivity application designed for extended daily use.

Prioritize:

- Clear information hierarchy.
- Efficient use of screen space.
- Consistent typography and spacing.
- Readability.
- Minimal visual distractions.
- Accessible colors and contrast.
- Reusable interface components.
- Responsive layouts.

Potential design references include Linear, Notion, GitHub, and VS Code.

Avoid directly copying these products, excessive decoration, unnecessary gradients, oversized dashboard cards, and generic template-based layouts.

The MVP uses a provisional visual identity, approved on 2026-12-16 and recorded in Figma:

- A dark app background with rounded panels for the explorer and the workspace.
- In Light, a near-white neutral background (`#f7f7f7`) with a thin outline around white panels, approved on 2026-12-25.
- Filled buttons without borders: a green primary button and grey secondary buttons.
- One orange brand accent for the logo and progress bars.
- Learning statuses use distinct icon shapes; Completed is green and In Progress is orange.
- Light, Dark, and System themes.

The colours and button style are inspired by LeetCode; its name, logo, and trademarks must not be used. The final product name, logo, and visual identity will be revisited after the MVP.

## 9. Interface States

Design relevant states for each major interaction:

- Default.
- Empty.
- Loading.
- Error.
- Success.
- Disabled.
- Selected.
- Blocked.
- Confirmation.

Pay particular attention to newly created empty roadmaps, topics without learning materials, invalid dependency creation, and destructive actions.

## 10. Accessibility and Responsiveness

- Support desktop and mobile layouts.
- Provide clear keyboard focus indicators.
- Support keyboard navigation where appropriate.
- Do not communicate learning status or availability through color alone.
- Maintain readable typography and sufficient contrast.
- Provide understandable validation and error messages.

Desktop productivity is the initial design priority, while mobile layouts must remain usable.

## 11. Out of Scope

Do not design or implement the following MVP-excluded features:

- Graph canvas editing, manual placement or saved node positions, freeform drawing and annotations. Dependency management stays in the existing topic workspace.
- AI assistants.
- Social feeds and community features.
- Collaborative editing.
- Courses and assessments.
- Calendars and learning schedules.
- Cross-roadmap progress synchronization.

## 12. Technical Constraints

The frontend will eventually be implemented using Next.js and TypeScript.

The application communicates with a Go backend through a REST API.

Use the OpenAPI specification to understand available data and operations.

Use React Flow for the viewer's rendering and interactions. ELK.js is the proposed engine for automatic layout. See the [frontend graph data and layout design](../software-architecture.md#dependency-graph-viewer).

During the design phase, use realistic mock data and simulated interactions. Do not implement backend services or change the API contract.

## 13. Expected Design Deliverables

Produce the design in the following stages:

1. Information architecture.
2. Primary user flows.
3. Low-fidelity wireframes.
4. Visual design system.
5. High-fidelity screens.
6. Interactive prototype.
7. Usability and accessibility review.

Present significant design decisions, assumptions, and alternatives for review.

Obtain approval of the core page layouts and navigation before proceeding to high-fidelity design.
