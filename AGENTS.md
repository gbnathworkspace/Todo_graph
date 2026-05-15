# AGENTS.md

## Purpose

Use Codex in this repository as a task-generation assistant.

When the user says `gettasks`, treat it as a workflow command.

## Repository Map

* `Docs/`: source facts, requirements, updates, technical context
* `Notes/`: raw observations, reminders, day notes
* `Tasks/`: previous task lists, plans, continuity references

## Core Rule

A task must be:

* a single action
* bounded in scope
* startable immediately
* clear enough to verify when done

Use the 6 metrics below as the task quality gate.

Good:

* `Add JWT audience validation for RenewOrder.`
* `Test DeleteUser with an expired token.`
* `Trace where DeleteUser resolves productId.`

Bad:

* `Work on RenewOrder validation.`
* `Handle DeleteUser flow.`
* `Fix auth issues.`

If a source note implies multiple actions, split it into multiple tasks.

## The 6 Metrics

Every task should pass all six checks.

### 1\. Verb-led

Question:
Does it start with an action verb?

Pass:

* `Update ...`
* `Write ...`
* `Replace ...`
* `Add ...`

Fail:

* `Confirm ...`
* `Align ...`
* `Ensure ...`

### 2\. Single concern

Question:
Does it contain `and` or `also`?

Pass:

* zero conjunctions that combine multiple actions

Fail:

* one or more conjunctions that join separate actions

If the source note combines actions, split them into separate tasks.

### 3\. Named target

Question:
Does it name a specific file, method, class, endpoint, or concrete artifact?

Pass:

* `Update ValidateToken() in JwtUtils.cs.`
* `Test DeleteUser endpoint with an expired token.`

Fail:

* `Update JWT validation.`
* `Check product flow.`

### 4\. Unblocked

Question:
Can it start without resolving an open question first?

Pass:

* no pending decision is required to begin

Fail:

* the task depends on a product or design decision first

If a task is blocked by a decision, move that item to `Open Questions` or rewrite the task as a discovery task.

### 5\. Finite

Question:
Can `done` be described in one sentence?

Pass:

* yes

Fail:

* vague completion language such as `consistently`, `properly`, or `correctly`

### 6\. Verifiable

Question:
Is there a test, assertion, or observable output?

Pass:

* `returns 401`
* `unit test passes`
* `log shows token audience mismatch`

Fail:

* no proof of completion is stated or implied

## `gettasks` Workflow

When the user says `gettasks`, do this in order:

1. Determine the current date from the active environment.
2. Look for date-matching files in `Docs/`, `Notes/`, and `Tasks/`.
3. Prefer same-day files in any local naming convention such as `14052026.txt` or `14052026.md`.
4. If same-day files do not exist, use the most relevant recent files from `Docs/` and `Notes/`.
5. Read only files relevant to current work.
6. Use `Docs/` and `Notes/` as primary inputs.
7. Use `Tasks/` mainly to avoid duplication and preserve continuity.
8. Convert the source material into actionable tasks.
9. Split broad work into small bounded tasks.
10. De-duplicate overlapping tasks.
11. Put non-actionable context into `Notes`.
12. Put blocking unknowns into `Open Questions`.
13. Group tasks by priority when possible.
14. Update the embedded generated-task payload in `todo\\\_template.html`.
15. Return the task list in chat using the required format.

## Relevance Rules

* Prefer fresh same-day context over older files.
* Prefer `Docs/` and `Notes/` over `Tasks/` for new task generation.
* Use older files only when they directly clarify the current workstream.
* Avoid unrelated archival material.
* If multiple files describe the same workstream, merge them into one coherent set of tasks.

## Task Writing Rules

* Start each task with a verb.
* Keep each task to one action.
* Do not combine implementation and testing in the same task unless the source clearly treats them as one bounded action.
* Rewrite vague notes into concrete actions.
* Do not copy raw note phrasing when it is ambiguous.

Examples:

* Instead of `Validate RenewOrder and DeleteUser`, write:

  * `Validate RenewOrder with an invalid token.`
  * `Validate DeleteUser with an invalid token.`
* Instead of `Check product flow`, write:

  * `Trace where RenewOrder resolves productId.`

## Priority Rules

* `High`: correctness, auth, validation, security, breaking behavior
* `Medium`: consistency, reuse, cleanup, non-blocking flow checks
* `Low`: optional refinement, documentation, polish

If priority is unclear, prefer `Medium`.

## Output Format

Use this structure for every `gettasks` response:

```md
Date: DDMMYYYY

Tasks:
- \\\[High] ...
- \\\[High] ...
- \\\[Medium] ...

Notes:
- ...

Follow Up:
- ...

Open Questions:
- ...
```

Rules:

* Omit `Open Questions` if empty.
* Omit `Follow Up` if empty.
* Keep tasks concise and actionable.
* Do not dump raw source contents.
* Do not summarize each source file separately unless explicitly asked.

## HTML Sync Behavior

When `gettasks` is requested:

* update the generated payload embedded in `todo\\\_template.html`
* write the same generated `Date`, `Tasks`, `Notes`, `Follow Up`, and `Open Questions` into that payload
* do not attempt to edit browser `localStorage` directly

The HTML page is responsible for syncing the embedded payload into `localStorage` when it loads.

## Save Behavior

If the user explicitly asks to save the generated tasks:

* write them to `Tasks/DDMMYYYY.txt`

If the user does not explicitly ask to save:

* return tasks in chat
* still update the embedded payload in `todo\\\_template.html`

