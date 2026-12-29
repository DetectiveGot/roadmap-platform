# AGENTS.md

## 1. Project Overview

Roadmap Platform is a domain-independent, self-directed learning management platform that allows users to organize knowledge, define prerequisites, track learning progress, and manage personal learning resources.

It is not a teaching platform or an online course platform.

The project prioritizes maintainability, correctness, testability, and simplicity.

## 2. Source of Truth

Read the relevant project documentation before performing any task.

| Document                              | Purpose                                               |
| ------------------------------------- | ----------------------------------------------------- |
| `docs/project-definition.md`          | Product vision, objectives, and scope                 |
| `docs/non-functional-requirements.md` | Quality attributes and system requirements            |
| `docs/software-architecture.md`       | Technology stack and architectural decisions          |
| `docs/software-architecture.drawio`   | System architecture diagram                           |
| `docs/db-design.md`                   | Database design, constraints, and business invariants |
| `docs/db-erd.dbml`                    | Database schema and relationships                     |
| `docs/db-erd.svg`                     | Visual representation of the ERD                      |
| `docs/api/openapi.yaml`               | REST API contract                                     |
| `docs/domain-model.drawio`            | Domain entities and relationships                     |
| `docs/roadmap-usecase-diagram.drawio` | System actors and use cases                           |
| `docs/activity/`                      | Business processes and workflows                      |
| `docs/sequence/`                      | System interactions                                   |
| `docs/functional-requirements.md`     | MVP functional requirements and business rules        |
| `docs/ux-ui/design-brief.md`          | UI/UX requirements, design direction, and constraints |
| `docs/frontend-design.md`             | Frontend routes, page layout, data loading and state  |

Functional requirements and acceptance criteria are maintained in the Roadmap-Dev Jira project (KAN).

If requirements are missing, ambiguous, or conflicting, identify the issue before making consequential design decisions.

Do not silently override documented requirements.

## 3. Technology Stack

- Frontend: Next.js, TypeScript
- Frontend UI (approved 2026-12-25): Tailwind CSS, shadcn/ui with Radix UI, Lucide icons. Other UI libraries are allowed if they pass the safety check in `frontend/AGENTS.md`.
- Dependency graph viewer (FR-24): React Flow for rendering and interaction. Dagre (`@dagrejs/dagre`) for automatic layout (approved 2026-12-25).
- Backend: Go, Fiber
- Database: PostgreSQL
- Database driver: pgx
- Database migrations: Goose
- API: REST, OpenAPI
- Authentication: Google OpenID Connect, JWT, refresh token rotation
- Containerization: Docker, Docker Compose
- Version control: Git, GitHub
- CI/CD: GitHub Actions
- Data loading (frontend, approved 2026-12-25): TanStack Query
- Notes rendering (frontend, approved 2026-12-16): react-markdown, remark-gfm, remark-math, rehype-katex, KaTeX, rehype-sanitize

Do not introduce additional frameworks, infrastructure, or major dependencies without justification and approval.

## 4. Architecture

The backend follows a Modular Monolith structure with lightweight Hexagonal Architecture.

### Business Modules

- `auth`: Authentication, user accounts, and token management.
- `learning`: Roadmaps, topics, dependencies, progress, notes, and learning resources.

Shared infrastructure is located in `backend/internal/platform`.

### Architectural Rules

- Keep business logic independent of HTTP frameworks and database implementations.
- Domain packages must not depend on infrastructure packages.
- Application packages coordinate use cases and define required interfaces.
- Adapters implement communication with external systems.
- Use manual dependency injection.
- Maintain high cohesion and low coupling.
- Avoid circular package dependencies.
- Avoid unnecessary abstractions and overengineering.

## 5. Development Guidelines

- Inspect existing code and documentation before making changes.
- Follow established project conventions.
- Keep changes focused on the requested task.
- Prefer readable and maintainable implementations.
- Do not duplicate existing functionality.
- Do not introduce unrelated refactoring.
- Do not change public API contracts or database schemas without approval.
- Use version-controlled SQL migrations for schema changes.
- Preserve backward compatibility where applicable.
- Update relevant documentation when approved decisions change.

## 6. Security and Data Integrity

- Enforce authentication and resource ownership on the backend.
- Never trust client-provided ownership information.
- Validate external input.
- Never hardcode credentials, secrets, or authentication tokens.
- Never log sensitive authentication information.
- Store refresh tokens securely as hashes.
- Use database transactions for operations requiring atomicity.
- Preserve topic hierarchy and dependency graph invariants.
- Account for concurrent operations when enforcing business constraints.

## 7. Testing

- Write meaningful tests for implemented business logic.
- Prioritize graph algorithms, hierarchy validation, progress calculation, authentication, authorization, and data integrity.
- Include failure cases and relevant edge cases.
- Use unit tests for isolated business logic.
- Use integration tests for database operations and API behavior.
- Do not modify tests merely to make failing implementations pass.
- Never claim that tests passed unless they were actually executed successfully.
- Report any tests that could not be executed.

## 8. MVP Scope

Implement only features defined within the approved MVP requirements.

FR-24 includes a read-only, automatically arranged dependency graph with navigation between sibling groups. Graph authoring remains outside MVP scope.

The MVP was completed on 2026-12-27. Features approved after it: FR-25, create a roadmap from a list, and FR-26, a landing page (both approved 2026-12-28), and FR-27, ask an external AI chat about a topic (approved 2026-12-29).

Do not introduce future-scope features without explicit approval, including:

- AI integrations
- Interactive visual graph editors
- Social and community features
- Collaborative editing
- Learning schedules and calendars
- Cross-roadmap knowledge synchronization
- Microservices
- GraphQL
- WebSockets

## 9. Human and AI Responsibilities

This project is also a personal learning project.

The project owner intends to actively learn and implement backend engineering, database operations, business logic, graph algorithms, and testing.

AI agents should:

- Explain significant technical decisions and trade-offs.
- Provide guidance, implementation plans, and code reviews when requested.
- Support UI/UX design and frontend development.
- Avoid implementing backend features on behalf of the owner unless explicitly requested.
- Respect the distinction between teaching, reviewing, planning, and implementing.

## 10. Change Management

- Do not make destructive or unrelated changes.
- Do not commit, push, deploy, or modify external resources without explicit authorization.
- Report modified files, important decisions, assumptions, and unresolved issues.
- Clearly distinguish completed work from proposed or unverified work.
- Preserve existing user changes.
