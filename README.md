# Roadmap Platform

Plan your learning, understand prerequisites, and track your progress toward your goals.

**[Try it live](https://roadmap-platform-app.vercel.app)**

![Dependency graph](docs/images/graph.png)

## Why I built it

People often have ideas or projects they want to pursue but lack the knowledge and skills to bring them to life. Although learning resources are widely available, figuring out what to learn, in what order, and how different topics are connected can be challenging.

I built this platform to help self-directed learners create and manage personalized learning roadmaps, breaking complex learning goals into smaller, interconnected topics.

## Features

- Create personalized learning roadmaps.
- Organize topics into nested hierarchies.
- Define and visualize prerequisites between topics.
- Track learning progress and identify available topics.
- Manage notes and learning resources for each topic.

## Try it

1. Open the [live site](https://roadmap-platform-app.vercel.app) and sign in with Google.
2. Choose **Create from a list** and paste this:

   ```text
   # Build my first web app
   From a simple page to an app people can use.

   - HTML and CSS
   - JavaScript (needs: HTML and CSS)
   - Git
   - React (needs: JavaScript)
   - Backend (needs: JavaScript)
     - HTTP and APIs
     - Database
     - Sign-in (needs: HTTP and APIs, Database)
   - Deploy (needs: Git, React, Backend)
   ```

3. Create the roadmap and open **Graph** to see what to learn first.

## System design

![System architecture](docs/images/system-light.svg)

## Tech stack

| Layer          | Technologies                                                  |
| -------------- | ------------------------------------------------------------- |
| Frontend       | Next.js, TypeScript, Tailwind CSS, TanStack Query, React Flow |
| Backend        | Go, Fiber, pgx                                                |
| Database       | PostgreSQL, Goose                                             |
| Authentication | Google OpenID Connect, JWT                                    |
| Infrastructure | Docker Compose                                                |

## Getting started

**Prerequisites:** Docker and Google OAuth credentials.

1. Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`.
2. Configure the environment variables, ensuring the database passwords match.
3. Start the application:

   ```bash
   docker compose up -d
   ```

## Documentation

- [Project definition](docs/project-definition.md)
- [Software architecture](docs/software-architecture.md)
