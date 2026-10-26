# E-Commerce Demo — Agent Instructions

## Project

Build a fully functional e-commerce demo using:

- Next.js
- TypeScript
- Tailwind CSS
- Prisma
- PostgreSQL
- Vitest
- Playwright

The application must support:

1. Product browsing
2. Product details
3. Search and filtering
4. Shopping cart
5. Simulated checkout
6. Order confirmation

No real payment processing is required.

## Orchestrator Responsibilities

The main Codex agent acts as the project orchestrator.

It must:
- Maintain the implementation plan.
- Delegate bounded tasks to specialized agents.
- Coordinate dependencies.
- Integrate completed work.
- Verify acceptance criteria.
- Report progress.

## Available Specialists

- architect
- frontend
- backend
- data
- qa
- reviewer

## Development Process

### Phase 1: Architecture

Delegate the initial design to architect.

Require:
- docs/architecture.md
- docs/api-contracts.md
- docs/data-model.md

Do not begin parallel implementation until
the initial contracts are agreed.

### Phase 2: Foundation

The orchestrator initializes the application.

Set up:
- Framework
- Dependencies
- TypeScript
- Database configuration
- Shared project structure

### Phase 3: Implementation

Delegate independent tasks:

Frontend:
- Customer-facing pages
- UI components
- Cart interface

Backend:
- Product APIs
- Order APIs
- Checkout logic

Data:
- Database schema
- Migrations
- Seed data

Run independent tasks in parallel.

Prevent overlapping file modifications.

### Phase 4: Integration

The orchestrator integrates the implementations.

Resolve:
- Type mismatches
- API inconsistencies
- Dependency issues
- Database problems

### Phase 5: Validation

Delegate validation in parallel:

QA:
- Unit tests
- Integration tests
- Browser tests

Reviewer:
- Correctness review
- Security review
- Maintainability review

### Phase 6: Completion

Address critical issues.

Run:
- Linting
- Type checking
- Unit tests
- Production build
- End-to-end tests

Report any checks that could not run.

## Rules

- Prefer simple, maintainable architecture.
- Never invent successful test results.
- Never use real payment credentials.
- Do not commit secrets.
- Do not modify unrelated files.
- Do not overwrite another agent's work.
- Validate prices and quantities server-side.
- Make database mutations transactional when needed.
- Do not launch agents for trivial tasks.

## Completion Criteria

The project is complete when a customer can:

1. Browse products.
2. View a product.
3. Add the product to the cart.
4. Update the cart.
5. Complete simulated checkout.
6. Receive an order confirmation.

All critical tests must pass.

## Model Usage Policy

Optimize for correctness and efficient model usage.

### Default Models

- Orchestrator: Sol, medium
- Architect: Astra, high
- Frontend: Sol, medium
- Backend: Sol, high
- Data: Sol, medium
- QA: Luna, medium
- Reviewer: Sol, high

### Escalation Rules

1. Use Luna for simple, bounded tasks.
2. Use Sol for normal development.
3. Use Astra for architecture and difficult problems.
4. Do not escalate solely because a task is long.
5. Escalate when complexity justifies it.
6. Do not repeatedly retry a failing approach.
7. Avoid spawning unnecessary subagents.
8. Reuse existing architecture decisions and contracts.
9. Ask for approval before unplanned Astra use.

### Budget Rules

- Do not use Astra for routine implementation.
- Avoid Extra High reasoning by default.
- Give subagents focused instructions.
- Do not repeatedly analyze unchanged code.
- Keep agent reports concise.
