# Software Architecture

## 1. Architecture Overview

The Roadmap Platform follows a client–server architecture, consisting of a web frontend, a backend application, and a relational database.

The frontend communicates with the backend through a REST API. The backend is responsible for authentication, authorization, business logic, and data persistence.

The backend follows a Modular Monolith structure with lightweight Hexagonal Architecture to maintain clear module boundaries, improve testability, and reduce coupling between business logic and infrastructure.

## 2. Technology Stack

| Component                  | Technology                                                                    |
| -------------------------- | ----------------------------------------------------------------------------- |
| Frontend                   | Next.js, TypeScript                                                           |
| Dependency graph (frontend) | React Flow (`@xyflow/react`) for interaction, Dagre (`@dagrejs/dagre`) for layout |
| UI and styling (frontend)  | Tailwind CSS, shadcn/ui with Radix UI, Lucide icons                           |
| Data loading (frontend)    | TanStack Query (`@tanstack/react-query`), see [frontend-design.md](frontend-design.md) |
| Notes Rendering (frontend) | react-markdown, remark-gfm, remark-math, rehype-katex, KaTeX, rehype-sanitize |
| Backend                    | Go                                                                            |
| HTTP Framework             | Fiber                                                                         |
| API                        | REST                                                                          |
| Database                   | PostgreSQL                                                                    |
| Database Driver            | pgx                                                                           |
| Database Migration         | Goose                                                                         |
| Identity Provider          | Google OpenID Connect                                                         |
| Application Authentication | JWT                                                                           |
| Containerization           | Docker, Docker Compose                                                        |
| Version Control            | Git, GitHub                                                                   |
| CI/CD                      | GitHub Actions                                                                |

## 3. Architectural Patterns

### 3.1 Client–Server Architecture

The frontend handles user interaction and presentation, while the backend manages business operations, security, and persistent data.

#### Dependency graph viewer

FR-24 uses three existing authenticated reads from [OpenAPI v0.3.0](api/openapi.yaml). Paths are relative to `/api/v1`.

| Read | Use in the viewer |
| --- | --- |
| `GET /roadmaps/{roadmap_id}/topics` | Build the node index by `id` and the sibling groups by `parent_id` (`null` at the root). Use `title`, nullable `status`, `progress` and `available` directly. |
| `GET /roadmaps/{roadmap_id}/dependencies` | Map each pair (`prerequisite_id`, `dependent_id`) to a directed edge. Index incoming and outgoing edges for selection. Render edges only when both endpoints belong to the visible group. |
| `GET /topics/{topic_id}/availability` | On demand, explain a selected topic's blockers using `unmet_prerequisites`. The list includes transitive and inherited blockers. Its entries identify topics and their status, without encoding a dependency path. |

The two roadmap reads supply the whole graph, including isolated nodes. Switching levels or selecting a node can reuse those lists. Use the server's availability flag for every node. In particular, the number of visible incoming edges and a parent's progress percentage cannot determine readiness.

The topic and edge lists are separate requests. After a hierarchy or dependency edit, refresh both lists. After a status change, refresh topic values and any displayed availability detail. If an edge refers to a missing topic or endpoints in different sibling groups, omit that edge and refresh both lists. If the discrepancy persists, show a recoverable error. Keep rendering scoped to the active roadmap when responses arrive out of order.

React Flow renders the visible nodes, directed edges, selection and viewport. Configure it for navigation and disable node movement by pointer or keyboard, edge creation, reconnection and deletion on the canvas. Dagre arranges each sibling DAG. Supply node IDs, dimensions and directed edges, then convert its output, which gives the centre of each node, to temporary React Flow positions. Run it in a Web Worker so that a large group does not freeze the page. Reuse positions on pan, zoom and selection. Recalculate when the group, topology or node dimensions change. Dagre was chosen over ELK.js after a [speed test](frontend-design.md#95-arranging-the-graph). [React Flow interaction options](https://reactflow.dev/api-reference/react-flow#interaction-props)

### 3.2 Modular Monolith

The backend is developed and deployed as a single application containing independent business modules with clearly defined responsibilities.

This approach reduces deployment and operational complexity while maintaining internal modularity.

### 3.3 Hexagonal Architecture

The backend follows the Ports and Adapters pattern to separate business logic from external technologies.

- **Domain:** Contains business entities, rules, and algorithms.
- **Application:** Implements use cases, defines required interfaces, and coordinates business operations.
- **Inbound Adapters:** Handle incoming requests and invoke application use cases.
- **Outbound Adapters:** Implement interfaces for database access and external services.

Domain and application packages must not depend directly on infrastructure implementations such as Fiber, pgx, or Google authentication services.

Dependencies are provided through manual dependency injection.

## 4. Module Boundaries

### 4.1 Auth Module

Responsible for:

- Google authentication
- User account management
- Access token generation and validation
- Refresh token management and rotation
- Logout and token revocation

### 4.2 Learning Module

Responsible for:

- Roadmap management
- Topic and subtopic management
- Knowledge dependency management
- Graph validation and cycle detection
- Learning progress calculation
- Topic availability and prerequisite evaluation
- Topic notes and learning resources

These features belong to a single module because their business rules and data operations are closely related.

### 4.3 Shared Infrastructure

Provides common technical capabilities, including database connection management, application configuration, logging, and HTTP server initialization.

Shared infrastructure must not contain feature-specific business logic.

## 5. Authentication and Authorization

Google OpenID Connect is used as the external identity provider.

After successful Google authentication, the backend creates the user account (when needed), the authentication session and its initial refresh token in one PostgreSQL transaction. The access JWT is issued before that transaction commits. The callback sets the application cookies and redirects to the roadmaps page (`ROADMAP_URL`). A cancelled or failed sign-in redirects to the site's start page (`FRONTEND_ORIGIN`) with `auth_error=cancelled` or `auth_error=failed`, and sets no application cookies.

The backend issues an access JWT with a three-hour maximum lifetime and an opaque refresh token. The session has a fixed seven-day lifetime. Both credentials are delivered in host-only HttpOnly cookies named `access_token` (path `/`) and `refresh_token` (path `/api/v1/auth`). The access JWT's lifetime is capped by the session expiration. Tokens are kept out of URLs and response bodies.

Protected requests verify the JWT and retrieve the corresponding PostgreSQL session, checking its user, expiration and revocation state. `GET /auth/me` returns the authenticated user's public account fields.

`POST /auth/refresh` rotates the refresh cookie and renews the access cookie in a single database transaction. Access token issuance must succeed before rotation commits. Consumed refresh tokens are retained for reuse detection. Reuse revokes the session, including the current refresh token and subsequent access requests.

`POST /auth/logout` uses the refresh cookie when present, including after access-token expiration. A valid access cookie may be used when the refresh cookie is absent. Logout revokes the session and clears both cookies. The session row lock serializes refresh and logout.

The backend allows credentialed cross-origin requests from the configured frontend origin only. Every state-changing API request must include that exact `Origin`, including refresh, logout and learning data mutations. The Google callback is protected by OAuth state, nonce and PKCE instead. Production cookies are Secure. SameSite defaults to Lax, with an explicit None option for cross-site HTTPS deployments. The temporary OAuth session cookie always uses SameSite=Lax to support Google's redirect. The sign-in it points to is kept in PostgreSQL (`oauth_sessions`), not in memory, because several copies of the backend can run at once.

Authorization and resource ownership are enforced by the backend. Use same-site frontend and API domains when possible because browser third-party cookie restrictions can prevent cross-site cookie authentication.

## 6. Data Persistence

PostgreSQL is used as the primary database due to the relational nature of the platform's data.

Database operations are performed using pgx and explicit SQL queries.

Goose manages version-controlled database schema migrations.

Transactions are used where necessary to maintain data consistency and enforce business invariants.

An ORM is not required for the MVP.

## 7. Project Structure

```text
roadmap-platform/
├── frontend/
├── backend/
│   ├── cmd/
│   │   └── api/
│   ├── internal/
│   │   ├── auth/
│   │   │   ├── domain/
│   │   │   ├── application/
│   │   │   └── adapter/
│   │   ├── learning/
│   │   │   ├── domain/
│   │   │   ├── application/
│   │   │   └── adapter/
│   │   └── platform/
│   ├── migrations/
│   ├── go.mod
│   └── Dockerfile
├── docs/
├── .github/
│   └── workflows/
├── compose.yaml
└── README.md
```

The directory structure may evolve during implementation while preserving architectural boundaries.

## 8. Deployment Strategy

Docker Compose provides the local development environment.

Production uses:

- Vercel for the frontend and the backend, as two separate projects.
- Neon for managed PostgreSQL.

The browser uses only the frontend's address. The frontend passes `/api` on to the backend (`BACKEND_URL` in `frontend/next.config.ts`), so the authentication cookies belong to one site.

Merging into `main` deploys both projects. Run new migrations on Neon before merging code that needs them.

## 9. Testing Strategy

The backend will include unit tests for business rules and integration tests for database operations and API behavior.

Graph algorithms, authentication, authorization, and data consistency are considered critical testing areas.

Go's standard testing package will be used for unit testing. Additional testing tools will be selected during implementation planning.

## 10. Architectural Constraints

The following technologies are excluded from the initial MVP architecture:

- Microservices
- GraphQL
- WebSockets
- Redis
- Object-relational mapping
- AI integrations

These technologies may be introduced in future iterations when justified by functional or non-functional requirements.

## 11. Architecture Diagram

The software architecture diagram is available at:

[Software Architecture Diagram](software-architecture.drawio)

The diagram represents runtime interactions between system components rather than source-code dependency directions.
