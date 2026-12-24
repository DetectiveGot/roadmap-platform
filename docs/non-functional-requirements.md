# Non-functional Requirements

## 1. Performance

- **NFR-PERF-01:** At least 95% of roadmap and topic retrieval API requests shall complete within 500 milliseconds under the defined test workload.
- **NFR-PERF-02:** At least 95% of topic, dependency, and progress modification API requests shall complete within 1 second under the defined test workload.
- **NFR-PERF-03:** The system shall support roadmaps containing at least 500 topics and 1,000 dependency relationships while maintaining the specified performance requirements.

## 2. Security

- **NFR-SEC-01:** All protected resources shall require authentication.
- **NFR-SEC-02:** Resource ownership shall be validated on the backend for every protected operation.
- **NFR-SEC-03:** All production network communication shall use HTTPS.
- **NFR-SEC-04:** Sensitive credentials and secrets shall not be exposed in source code or application logs.
- **NFR-SEC-05:** User inputs shall be validated on the backend.
- **NFR-SEC-06:** The system shall protect against common web security vulnerabilities, including SQL injection, cross-site scripting, and cross-site request forgery where applicable.
- **NFR-SEC-07:** User-authored Markdown shall be rendered without raw HTML, sanitized with an allow-list, and restricted to `http`, `https`, and `mailto` links. External links shall open with `rel="noopener noreferrer"`, and invalid LaTeX shall render as plain text.

## 3. Reliability and Data Integrity

- **NFR-REL-01:** Successfully saved user data shall persist across sessions and application restarts.
- **NFR-REL-02:** Operations involving multiple related data modifications shall be atomic.
- **NFR-REL-03:** Failed operations shall not leave the system in an inconsistent state.
- **NFR-REL-04:** Topic hierarchies and dependency graphs shall remain valid after every successful modification.
- **NFR-REL-05:** Unexpected errors shall be handled without exposing sensitive internal system information.

## 4. Usability and Accessibility

- **NFR-USA-01:** Users shall receive clear feedback when an operation succeeds or fails.
- **NFR-USA-02:** Destructive operations shall require user confirmation.
- **NFR-USA-03:** Loading, empty, and error states shall be clearly communicated.
- **NFR-USA-04:** Learning statuses and topic availability shall be distinguishable without relying solely on color. Each learning status shall use a distinct icon shape together with a text label.
- **NFR-USA-05:** Essential functionality shall be accessible through keyboard navigation.
- **NFR-USA-06:** Both Light and Dark themes shall meet WCAG 2.1 AA contrast: at least 4.5:1 for text, and at least 3:1 for status icons, input borders, and focus indicators.
- **NFR-USA-07:** Graph navigation, selection and viewport controls shall be usable with a keyboard. The selected topic's prerequisites and dependents shall also be available by name and relationship in text. Highlighting shall distinguish direction without relying on color alone.

## 5. Maintainability

- **NFR-MAIN-01:** The application shall maintain a clear separation between presentation, business logic, and data access responsibilities.
- **NFR-MAIN-02:** Core business rules shall be implemented independently of their presentation.
- **NFR-MAIN-03:** Database schema changes shall be managed through version-controlled migrations.
- **NFR-MAIN-04:** Project setup, environment configuration, and execution instructions shall be documented.
- **NFR-MAIN-05:** Public API endpoints shall be documented.

## 6. Testability

- **NFR-TEST-01:** Core business logic shall be independently testable through automated unit tests.
- **NFR-TEST-02:** Dependency validation, cycle detection, progress calculation, topic availability, and topic-move validation (depth, cycles, dependencies, and leaf/parent transitions) shall have automated tests.
- **NFR-TEST-03:** Authentication, authorization, and database operations shall be covered by integration tests for critical scenarios.
- **NFR-TEST-04:** Automated tests shall be repeatable and shall not depend on production user data.
- **NFR-TEST-05:** Verify FR-24 with top-level and nested sibling groups, isolated nodes, incoming and outgoing edges, inherited blockers, and selection across views. Evaluate browser layout and navigation with the representative 500-topic, 1,000-dependency roadmap, including a large sibling group. Measure client layout separately from the API timings in section 9.

## 7. Compatibility

- **NFR-COMP-01:** The application shall support modern versions of Chrome, Edge, and Firefox.
- **NFR-COMP-02:** The interface shall adapt to desktop and mobile screen sizes.

## 8. Observability

- **NFR-OBS-01:** Backend errors shall be recorded in application logs.
- **NFR-OBS-02:** Application logs shall provide sufficient information to investigate failed operations without exposing sensitive user information.

## 9. Performance Testing Conditions

Initial performance targets shall be evaluated using:

- Up to 10 concurrent authenticated users.
- A representative roadmap containing 500 topics and 1,000 dependencies.
- A documented and reproducible testing environment.
- Application and database processing time, excluding external authentication services and client network latency.

Performance targets may be revised based on deployment infrastructure and benchmark results.
