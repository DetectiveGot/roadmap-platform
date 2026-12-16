# Software Architecture

## 1. Architecture Overview

The Roadmap Platform follows a client–server architecture, consisting of a web frontend, a backend application, and a relational database.

The frontend communicates with the backend through a REST API. The backend is responsible for authentication, authorization, business logic, and data persistence.

The backend follows a Modular Monolith structure with lightweight Hexagonal Architecture to maintain clear module boundaries, improve testability, and reduce coupling between business logic and infrastructure.

## 2. Technology Stack

| Component                  | Technology                                                                    |
| -------------------------- | ----------------------------------------------------------------------------- |
| Frontend                   | Next.js, TypeScript                                                           |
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

After successful authentication, the backend issues a short-lived JWT access token and a refresh token.

Access tokens are used to authenticate protected API requests. Refresh tokens are used to obtain new access tokens through a dedicated refresh endpoint.

Refresh token rotation and reuse detection are used to reduce the risk of refresh token misuse.

Logout revokes the refresh token. The access token revocation strategy must also satisfy the logout requirements.

Authorization and resource ownership are enforced by the backend.

Token lifetimes, storage mechanisms, and revocation policies will be specified during detailed authentication design.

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

The preliminary production deployment strategy consists of:

- Vercel for the frontend.
- Render for the backend.
- Neon for managed PostgreSQL.

Production hosting and networking configurations will be finalized during deployment planning.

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
