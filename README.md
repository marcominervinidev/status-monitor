# status-monitor

A small uptime monitor: it checks web addresses at fixed intervals, records the results,
detects incidents and sends notifications.

**This is a learning project.** The product is deliberately small. The point is the platform
around it: hardened container images, Compose, test infrastructure, CI/CD, and later
Kubernetes, GitOps, monitoring and security.

## How this repository is built

- Application code and tests are written by AI agents (Claude Code) in defined roles:
  product manager, test designer, developer, reviewer.
- **Everything platform-related is written by hand by me**: Dockerfiles, Compose files, the
  Makefile, pipelines, later the Kubernetes manifests. No agent may write these files; a
  permission rule and a hook enforce it (`.claude/`).
- Each platform ticket starts with a short learning unit on a separate mini example
  (`lernen/`, in German), followed by the real task and a review in which I explain my diff.

Roadmap: [`docs/fahrplan.md`](docs/fahrplan.md) · Architecture:
[`docs/architektur.md`](docs/architektur.md) · German version: [`README.de.md`](README.de.md)

## Setup

- Prerequisites: `gitleaks` and `lefthook` must be installed. 
- After cloning, run `make hooks-install` once to register the local Git hooks
  (including pre-commit secret scanning).

## Status

Stage 1 of 7, "from code to container", in progress. This README is replaced by the real
one at the end of stage 1.
