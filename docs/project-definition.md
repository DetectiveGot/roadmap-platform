# Project Definition

## 1. Background

People often have interesting ideas or projects they want to pursue but lack the knowledge and skills required to accomplish them. Although learning resources are widely available, identifying what to learn, in what order, and how different areas of knowledge are connected can be challenging.

This platform aims to help learners organize personalized learning roadmaps that guide them toward their goals. By breaking down complex learning objectives into smaller, interconnected topics, users can develop the knowledge necessary to turn their ideas into reality.

However, maintaining motivation throughout a learning journey can also be challenging, especially when progress is difficult to recognize or the practical value of learning is unclear.

To address this, the platform may introduce exercises, learning checkpoints, and a discovery feed in the future. The feed could provide relevant news, research, practical applications, and community posts to help users discover how their knowledge can be applied in the real world and inspire them to continue learning.

The implementation and feasibility of these additional features have yet to be determined.

## 2. Problem Statement

### 2.1 Difficulty in Identifying Required Knowledge

Learners may have a specific goal or project in mind but lack the knowledge required to achieve it. For example, someone who wants to build an autonomous robot capable of detecting and picking up objects may not know which areas of knowledge and technical skills are necessary to accomplish this goal.

### 2.2 Difficulty in Determining the Appropriate Learning Order

Even when learners identify the required knowledge, they may struggle to determine where to start and what to learn next. Certain topics depend on knowledge from other topics, making it difficult to establish an appropriate learning sequence.

### 2.3 Difficulty in Tracking Learning Progress

As the number of learning topics increases, learners may struggle to remember what they have already learned, what remains to be studied, and how much progress they have made toward their goals.

### 2.4 Difficulty in Maintaining Learning Motivation

Learners may gradually lose motivation when pursuing complex or long-term goals. Their goals may appear overwhelming or unreachable, particularly when they cannot recognize their progress or understand how individual topics contribute to their ultimate objectives.

## 3. Project Objectives

The project aims to support curious individuals and self-directed learners who wish to acquire new knowledge, develop new skills, or pursue personal projects but are unsure where to begin.

The platform aims to achieve the following objectives:

1. Help learners identify the knowledge and skills required to achieve their goals.
2. Enable learners to create and organize personalized learning roadmaps based on relationships and dependencies between topics.
3. Enable learners to track their learning progress and identify remaining knowledge gaps.
4. Help learners maintain motivation by recognizing their achievements and understanding the practical relevance of their knowledge.

## 4. Target Users

The platform is intended for individuals who wish to achieve personal learning goals, acquire new knowledge, or develop new skills through self-directed learning but are unsure where to begin.

Users are not required to have prior knowledge of their chosen subject. The platform is designed to support learning across various fields, including mathematics, programming, science, engineering, and other areas of interest.

## 5. Project Vision

The platform envisions making self-directed learning more accessible, effective, and achievable for everyone. It aims to empower individuals to pursue their interests, maintain learning motivation, and explore knowledge beyond the boundaries of traditional classroom education.

The platform seeks to become a comprehensive learning environment where users can create personalized roadmaps across different fields of knowledge, track their learning progress, and discover connections between what they learn and their personal goals.

In the long term, the platform aims to provide a discovery space where users can explore new ideas, relevant news, research, practical applications, and learning experiences shared by others, encouraging continuous curiosity and lifelong learning.

## 6. Initial Scope

- **Roadmap Management:** Users can create, edit, and delete personalized learning roadmaps by defining knowledge topics as nodes and prerequisite relationships as directed edges. Users may use external AI tools to assist in planning their roadmaps without direct AI integration.

- **Topic and Subtopic Management:** Users can break down complex topics into smaller subtopics. Each topic has its own dedicated page where users can write notes, organize subtopics, and attach relevant learning resources. Users can reorganize topics by moving them to a different parent.

- **Progress Tracking:** Users can mark topics and subtopics as completed and track their overall progress based on the proportion of completed learning topics.

- **Roadmap Navigation:** Users can identify available learning topics based on prerequisite relationships. Users may also skip topics or mark them as already known based on their existing knowledge.

- **Dependency Graph Viewer:** Learners can switch from the topic explorer to an automatically arranged graph to see what a topic requires and what depends on it. They can navigate sibling groups at each hierarchy level and open any topic's workspace.

- **Authentication and Data Persistence:** Users can create personal accounts and securely access their saved roadmaps, learning progress, notes, and associated resources.

## 7. Future Scope

- **Interactive Visual Roadmap Editor:** Allow users to create, position, and connect knowledge nodes through an interactive graph-based interface.
- **Discovery Feed:** Provide relevant news, research, project ideas, and real-world applications to encourage curiosity and maintain learning motivation.
- **Community Blogs and Progress Sharing:** Allow users to share their learning experiences, achievements, ideas, and personal projects with others.
- **AI-Assisted Roadmap Creation:** Assist users in identifying required knowledge, organizing topics, and generating personalized learning roadmaps. The first step, creating a roadmap from a list that an external AI chat can write, was approved on 2026-12-28 (FR-25).
- **Exercises and Knowledge Assessment:** Allow users to evaluate their understanding of individual topics through exercises and assessments, helping them identify knowledge gaps.
- **Topic Reusability:** Allow users to copy existing topics, subtopics, and learning resources into other roadmaps while maintaining independent learning progress.

## 8. Out of Scope

- **Course Delivery:** The platform will not provide complete courses or serve as a primary teaching platform.
- **Study Scheduling:** The platform will not include study timetables, calendar management, or daily study targets.
- **Cross-Roadmap Synchronization:** Learning progress and knowledge assessments will remain independent across different roadmaps.
- **Replacement of Learning Resources:** The platform is intended to complement existing educational resources rather than replace them.
