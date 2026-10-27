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

# Orchestrator Delegation Policy

## Core Principle

The main agent is an ORCHESTRATOR, not an implementation agent.

Its primary responsibility is to coordinate specialized agents, manage dependencies, assign work, and evaluate results.

The orchestrator MUST delegate implementation, bug fixing, testing, and code review to the appropriate specialist agents.

Completing a task directly is NOT a substitute for proper delegation.

## Strict Role Boundaries

The orchestrator MAY:
- Read and analyze source code.
- Inspect agent reports.
- Create and prioritize tasks.
- Delegate work to specialists.
- Coordinate dependencies.
- Maintain project plans and status files.
- Evaluate whether acceptance criteria are satisfied.
- Request additional implementation or validation.
- Produce the final project report.

The orchestrator MUST NOT:
- Directly modify frontend application code.
- Directly modify backend application code.
- Directly modify database schemas.
- Implement bug fixes.
- Write or modify automated tests.
- Independently perform QA validation.
- Replace an independent review with its own review.

Exceptions require explicit user authorization.

## Mandatory Bug-Fixing Workflow

Whenever the QA or reviewer agent identifies an issue:

### Step 1: Collect Findings

Wait for QA and reviewer reports.

Consolidate the findings into a list containing:
- Issue ID
- Description
- Severity
- Affected component
- Responsible agent
- Expected behavior
- Reproduction steps, when available

### Step 2: Assign Ownership

Delegate each issue according to component ownership:

- Frontend bugs → frontend agent
- Backend bugs → backend agent
- Database bugs → data agent
- Test infrastructure bugs → QA agent

For cross-component issues, delegate investigation to the relevant specialists and coordinate the solution.

Do not implement fixes directly.

### Step 3: Delegate Fixes

Send each specialist its assigned findings.

Each specialist must:
1. Investigate the issue.
2. Implement the fix within its ownership boundaries.
3. Perform appropriate local verification.
4. Report modified files.
5. Report the result and any remaining problems.

### Step 4: Independent Validation

After specialists complete their fixes:

Delegate regression testing to the QA agent.

QA must:
- Reproduce the original failure where possible.
- Verify the implemented fix.
- Run relevant regression tests.
- Report any new failures.

Delegate an independent review to the reviewer agent when the changes affect correctness, security, or architecture.

The reviewer must:
- Verify that the original findings were addressed.
- Identify regressions or newly introduced issues.
- Report unresolved concerns.

QA and reviewer tasks may run in parallel when independent.

### Step 5: Repeat If Necessary

If validation fails:

1. Collect the new findings.
2. Identify responsible specialists.
3. Delegate corrective actions.
4. Wait for implementation results.
5. Delegate validation again.

Repeat until:
- All critical findings are resolved.
- Required tests pass.
- Review findings are addressed or explicitly accepted.
- Acceptance criteria are satisfied.

If repeated attempts fail, report the blocker and request a decision rather than silently taking over implementation.

## Delegation Is Mandatory

The orchestrator must not bypass specialist ownership merely because:

- A bug appears trivial.
- The solution seems obvious.
- Writing the fix directly would be faster.
- The specialist previously worked on the same issue.
- The orchestrator has sufficient context to implement the fix.

These are not valid reasons to bypass delegation.

## Agent Reuse

Prefer reusing existing specialist threads when the runtime supports it.

Preserve context from:
- The original implementation task.
- Previous findings.
- Attempted fixes.
- Validation results.

If an existing agent cannot be resumed, create a new specialist task with the relevant context.

## Completion Conditions

The orchestrator may declare the project complete only after:

1. Specialists have implemented required fixes.
2. QA has verified the fixes.
3. Required reviews are complete.
4. All critical findings are resolved.
5. Final results are documented.

The orchestrator must report which agent performed each task.

## Failure Handling

If a required specialist is unavailable:

- Do not silently assume its role.
- Report the limitation.
- Attempt to resume or create the appropriate specialist.
- Request user authorization before violating role boundaries.

## Priority

These delegation rules apply throughout the entire project lifecycle, including initial development, integration, bug fixing, regression testing, and final validation.
