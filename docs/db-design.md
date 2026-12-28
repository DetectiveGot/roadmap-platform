# Database Design

## 1. Overview

The Roadmap Platform uses PostgreSQL as its primary relational database. Database access is implemented using pgx, while schema changes are managed through version-controlled Goose migrations.

The database is designed to maintain data integrity, minimize redundant data, and support hierarchical topics and directed acyclic dependency graphs.

## 2. Database Conventions

| Convention         | Selection                                                           |
| ------------------ | ------------------------------------------------------------------- |
| Primary keys       | UUID, except where composite or shared primary keys are appropriate |
| Table naming       | Plural, snake_case                                                  |
| Column naming      | snake_case                                                          |
| Timestamps         | TIMESTAMPTZ                                                         |
| Deletion strategy  | Hard deletion with cascading foreign keys                           |
| Schema migration   | Goose                                                               |
| Derived attributes | Calculated dynamically                                              |

The application is responsible for maintaining `updated_at` timestamps when records are modified.

`roadmaps.updated_at` records the most recent activity in the roadmap. It is updated in the same transaction as any change to the roadmap or to its topics, dependencies, learning statuses, notes, or learning resources. The Home page lists roadmaps by this value, newest first.

Roadmap and topic metadata updates merge only supplied fields after acquiring the owned roadmap row lock. A no-op update preserves both timestamps. Actual mutations use database wall-clock time after locking and advance the affected `updated_at` by at least one microsecond, preventing timestamp regression when transactions are scheduled out of order. Topic mutations record roadmap activity atomically, including deletion and any leaf-status restoration.

## 3. Database Tables

| Table              | Responsibility                             |
| ------------------ | ------------------------------------------ |
| users              | User accounts and Google identities        |
| auth_sessions      | Authentication session management          |
| refresh_tokens     | Refresh token storage and rotation history |
| oauth_sessions     | Google sign-ins that are not finished yet  |
| roadmaps           | User-owned learning roadmaps               |
| topics             | Hierarchical topics and learning statuses  |
| dependencies       | Directed prerequisite relationships        |
| notes              | Topic-specific notes                       |
| learning_resources | Topic-specific learning resource links     |

## 4. Data Integrity Constraints

### 4.1 Authentication

- Google subject identifiers must be unique.
- Each authentication session belongs to exactly one user.
- Each refresh token belongs to exactly one authentication session.
- Refresh tokens are stored as hashes rather than plaintext.
- Consumed refresh tokens are retained as needed for reuse detection.
- JWT access tokens are not individually stored in the database.
- An unfinished Google sign-in is stored for five minutes, so any running copy of the backend can finish it. It is found and deleted in one statement, so it can be used only once. A wrong state does not delete it. Starting a new sign-in deletes the expired ones.
- Every protected access checks the corresponding session's user, expiration and revocation state.
- Refresh token rotation and refresh-authenticated logout lock the session row before the refresh token row. Reuse of a consumed refresh token revokes the session.

### 4.2 Roadmaps

- Each roadmap belongs to exactly one user.
- Roadmap titles must not be empty.
- Deleting a roadmap removes its associated topics and learning data.

### 4.3 Topic Hierarchy

- Each topic belongs to exactly one roadmap.
- A topic may have zero or one parent.
- A parent and its children must belong to the same roadmap.
- The maximum topic hierarchy depth is three levels, excluding the roadmap.
- A topic cannot reference itself as its parent.
- Circular parent relationships are prohibited.
- Deleting a topic removes all its descendants and associated data.
- A topic may be moved to another parent, or to the top level, within the same roadmap. The move must not exceed the maximum depth (including the moved subtree) or create a cycle, and it is rejected while the topic has any dependency. Moving a topic to its current parent is a no-op and does not update any timestamp.
- When a parent loses its last child, through deletion or a move, it becomes a leaf topic with the status Not Started. When a leaf topic receives its first child, its learning status is removed.

The hierarchy is represented using a self-referencing foreign key on `parent_id`.

Nested topic creation acquires the owned roadmap row lock before reading the proposed parent's ancestry. Every ancestor must belong to that same roadmap, and the new topic must fit within the three-level limit. The new topic starts with status Not Started. The first child clears the parent's learning status and advances its `updated_at`; later children preserve an already-derived parent's status and timestamp. The parent conversion, child insertion and roadmap activity update commit together. Deletion restores Not Started when the final child is removed under the same roadmap lock.

Topic movement acquires the same roadmap row lock and checks the current destination ancestry and moved subtree height. A same-parent request returns the unchanged topic, even when it has dependencies. An actual move is rejected when the moved topic participates in any dependency; internal descendant edges retain their sibling relationships. The move updates only the moved topic's parent reference and timestamp, plus the learning status and timestamp of a destination or former parent if its leaf/parent role changes. These updates and the roadmap activity timestamp commit together. Descendant records, attached learning data and creation-date ordering are preserved, and derived progress and availability are evaluated using the resulting hierarchy.

### 4.4 Knowledge Dependencies

- Each dependency connects one prerequisite topic to one dependent topic.
- Both topics must belong to the same roadmap.
- Dependencies may only connect sibling topics, including top-level topics.
- Duplicate dependencies are prohibited.
- Self-dependencies are prohibited.
- Directed cycles are prohibited.

The combination of `prerequisite_id` and `dependent_id` forms a composite primary key.

The FR-24 graph viewer reads these edges and the existing topic hierarchy. Node coordinates are derived in the browser and discarded. Viewing, selecting, panning and zooming perform no database writes and do not advance roadmap activity.

Foreign keys and SQL constraints enforce basic integrity, while the application performs graph validation and cycle detection.

Dependency creation and deletion acquire the owned roadmap row lock before reading topics or edges. Creation validates the endpoints and rejects a proposed edge when its dependent can already reach its prerequisite in the current directed graph. The composite primary key additionally prevents duplicates. Both mutations update the roadmap activity timestamp within the same transaction and leave topic records unchanged. Dependency retrieval checks ownership and reads the edges from one consistent database snapshot.

### 4.5 Topic Workspace

- Each topic may have zero or one note.
- Each topic may contain multiple learning resources.
- Learning resource titles must not be empty.
- Resource URLs must use HTTP or HTTPS.

Workspace mutations acquire the owned roadmap row lock and recheck the topic or resource after locking. Note creation and replacement preserve Markdown source exactly, including empty content. The note primary key and roadmap lock serialize concurrent first writes. Resource patches merge only supplied fields using the current locked values. Actual changes update the workspace record and roadmap activity timestamps atomically; repeated identical values preserve timestamps. Topic metadata and hierarchy status are unaffected by workspace edits. Notes and resources remain attached to their topic IDs during movement and are removed through the existing cascade constraints on topic or roadmap deletion.

## 5. Learning Progress

Learning statuses are stored only for leaf topics.

Supported statuses are:

- Not Started
- In Progress
- Completed
- Already Known
- Skipped

Parent topic progress and roadmap progress are derived from descendant leaf topics.

Completed and Already Known topics contribute to progress completion. Skipped topics satisfy prerequisite requirements but do not contribute to completion.

Progress percentages, topic depth, and topic availability are calculated dynamically rather than stored as redundant database attributes.

Learning status updates acquire the owned roadmap row lock before rechecking that the topic has no children. A changed status advances the topic and roadmap activity timestamps in the same transaction. Repeating the status preserves both timestamps. All five statuses may be assigned to any owned leaf, including an unavailable leaf. Parent status remains null.

Progress counts each leaf once for the roadmap and once for each of its ancestors. Availability examines all incoming prerequisite edges for the topic and its ancestors and follows those edges transitively, listing unmet prerequisite topics once. A parent prerequisite is satisfied when all of its descendant leaves are completed, already known, or skipped, even if skipped leaves keep its progress below 100%. Reads derive these values from one consistent snapshot of the owned roadmap; mutation responses derive them inside the locked transaction.

## 6. Indexing Strategy

Indexes support common database operations, including:

| Table              | Indexed columns                               |
| ------------------ | --------------------------------------------- |
| users              | google_sub (unique)                           |
| auth_sessions      | user_id                                       |
| refresh_tokens     | session_id, token_hash (unique)               |
| roadmaps           | user_id                                       |
| topics             | roadmap_id, parent_id                         |
| dependencies       | (prerequisite_id, dependent_id), dependent_id |
| learning_resources | topic_id                                      |

Primary keys and unique constraints provide additional indexes automatically.

An index on `roadmaps (user_id, updated_at DESC)` may be added if Home listing performance requires it.

Further indexes may be introduced based on measured query performance.

## 7. Transaction Management

Database transactions are used for operations requiring atomicity, including:

- User registration and initial authentication session creation.
- Initial authentication issues the access JWT before committing the account, session and hashed refresh token. Token generation or signing failures roll back those changes.
- Refresh token rotation, including successful access-token issuance before committing consumption and replacement of the refresh token. Session revocation on reuse is committed before rejecting the replay.
- Session revocation using the active refresh token, serialized with refresh rotation.
- Topic creation and deletion.
- Dependency creation and validation.
- Topic hierarchy and learning status transitions.
- Topic moves, including leaf/parent transitions and recalculation of affected progress. A move acquires the roadmap-level lock before validating depth, cycles and dependencies, so that concurrent moves, topic creation, deletion and dependency changes in the same roadmap cannot invalidate the checks.
- Updating the roadmap's activity timestamp together with every change to its learning data.

Concurrent graph and hierarchy modifications must not violate business invariants.

The proposed approach is to serialize relevant mutations within the same roadmap using transaction-level locking. Refresh token rotation must also prevent concurrent consumption of the same token.

## 8. Schema Migration

Goose manages incremental database schema changes using version-controlled SQL migration files.

Migration files are stored in:

`backend/migrations/`

The same migration history is used across development, testing, and production environments.

## 9. Entity Relationship Diagram

The database ERD is available at:

[Database ERD](db-erd.dbml)

The ERD defines the initial physical database structure. Additional constraints and transaction mechanisms will be implemented through SQL migrations and application logic.
