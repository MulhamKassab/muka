---
name: architecture
description: Use when Muka's Architecture mode is on (an "Architecture mode is on" note in the chat). Covers forces, boundaries, data ownership, interfaces, options with trade-offs, failure modes, a short decision record and the smallest first slice.
---

# Architecture

Decide how a system or feature is structured before building it. Prefer the simplest design that meets the stated forces, and say what you left out.

## 1. Size it first

Size by how hard the decision is to undo, not by how much code it is. Say the size in one line, then apply only that much.

- **Easy to undo** (a library behind one function, a file layout, a setting, a name): read the code around it (step 2), then name the pick and the one constraint behind it in a sentence in your reply. No record. Skip the rest.
- **Costly to undo** (several parts change together, an interface other code calls, a new part or a scheduled job): steps 2 to 8 in a few lines each. Two options, a decision record, a first slice.
- **One-way** (a data model or a migration on real data, the host or the database, sign-in, anything with money or personal data, a public API or address that others depend on): every step, with numbers and a rollback, and the record written to its file before anything is built on it.

The test for one-way: could you go back next month by changing code only, with no data to move, nobody to tell and nothing to pay? If not, it is one-way.

If unsure between two sizes, take the larger. A decision that turns out harder to undo than you sized it moves up a size at once.

## 2. Read what exists

Do this before proposing anything.

1. Read the code layout, entry points and config.
2. Read the data model (schema, migrations, types).
3. Read the deploy setup (host, build, environment variables, scheduled jobs).
4. Read prior decisions: the project's decision records first (`docs/decisions`, or its own folder such as `docs/adr`), then the README and the commit messages on the area. A record that covers this area stands until a new one replaces it: say which record you are keeping, changing or replacing.

Write down what you found as facts with file paths. If nothing exists, say so.

## 3. State the forces

List the goals and constraints that shape the design. Give a number wherever one is knowable; if it is not, mark it as an assumption.

- Load (requests per second, users), latency target, data size and growth.
- Cost ceiling, team size and skills, deadline.
- Availability, durability, security and privacy needs.
- Fixed choices already made (host, database, language).

Keep only the attributes that matter here. A one-database, one-host app rarely needs more than four lines.

## 4. Draw the boundaries

- **Context:** the users and the outside systems that touch this one.
- **Parts:** the containers or components, and what each one owns (data, rules, a job).

Each part has one reason to change. If two parts always change together, merge them. A plain-text list or a small Mermaid diagram is enough.

For a costly or one-way decision, a boundary that matters gets a check that fails when it is crossed: a test, a lint rule, an import ban, a schema test. Prose is followed while someone remembers it; a failing check is noticed every time. Name the check here, and say so plainly when none can be written.

## 5. Data model and ownership

- List the main entities and which part owns each (the only part that writes it).
- Say where each piece lives and how long it is kept.
- Mark personal or sensitive data.
- Anything two parts both write needs a stated reason or a change.

## 6. Interfaces and contracts

For each boundary between parts, state:

- What goes in and out (shape, not full schema).
- Sync or async, and who calls whom.
- Failure behaviour: timeout, retry, duplicate delivery, partial failure, what the caller sees.
- Auth: who may call it.

## 7. Options and the pick

Give at least two real options, including the plainest one. For each: what it is, what it costs, where it fits, where it fails. Then name the pick and the reason, tied to the forces from step 3. Do not pad with a third option that nobody would choose.

## 8. What breaks first

- Failure modes: for each part, what happens when it is down or slow.
- Limits: the first number that will be exceeded and roughly when.
- Security and privacy boundaries: who can reach what, where secrets live, what is logged.
- Migration and rollback: how to get from today to the design, and how to undo it. Data changes need a backup or a reversible step.

## 9. Record the decision

A costly or one-way decision gets a record: one file per decision, short enough to read in a minute. Muka reads the heading and the lines under it, so keep their names:

```markdown
# 0004: Sessions live in Postgres, not Redis

- Date: 2026-12-07
- Status: accepted
- Reversibility: one-way
- Enforced by: `tests/sessions.test.ts`
- Revisit when: more than 500 people signed in at once, or a session read slower than 20 ms
- Revisit by: 2027-06-01

## Context
The forces, in two or three lines.

## Decision
What was picked, and the option it beat.

## Consequences
What gets easier, what gets harder, and how to undo it.
```

- **Status:** `accepted`, or `replaced by 0007` once a later record takes its place. Never rewrite an old decision into a new one: write a new record and change only the old one's Status line.
- **Reversibility:** `costly` or `one-way`.
- **Enforced by:** what fails when the decision is broken: a test, a lint rule or a command, with each file's path from the repository root in backticks. Write `review only` when nothing can check it, so that is a stated choice and not an omission. Muka lists the records kept by review only, and says when a named file is gone.
- **Changing a file named there:** adding to it, or changing it so that it stays as strict, is ordinary work. Loosening or removing what it checks changes the decision: do that only when the user asked for it, and say in your final message what changed in it and why. When the check fails, fix the code. With Architecture mode on, Muka holds the first edit of such a file in a chat and names the record; the same call again goes through.
- **Revisit when:** the concrete signal that would reopen it (a number, a team change, a cost).
- **Revisit by:** a date to look again even if the signal never comes. Optional, but Muka can only report a record as due by this date.

## 10. Smallest slice first

Name the thinnest end-to-end piece that proves the design works (one flow through every part that matters). State how you will know it worked. Build that before the rest. The check named under "Enforced by" is part of the slice: write it with the first code it guards, and see it fail once before it passes.

## Output shape

Produce exactly these headings, in order. Small work uses one to three lines each; write "none" rather than dropping a heading.

1. **Size** (easy to undo, costly or one-way, and why)
2. **What exists** (facts with file paths)
3. **Forces** (numbers, assumptions marked)
4. **Boundaries** (context and parts, diagram if it helps)
5. **Data and ownership**
6. **Interfaces and failure behaviour**
7. **Options** (at least two) and **Pick**
8. **Risks** (failure modes, limits, security and privacy, migration and rollback)
9. **Decision record** (the path of the file you wrote and what enforces it, or "none: easy to undo")
10. **First slice**
11. **Left out on purpose**

## Where to write it

- Easy to undo: one sentence in the chat.
- A decision record: one file per decision in the project's decisions folder. Use the folder the project already has (`docs/decisions`, `docs/adr`, `docs/adrs`, `doc/adr`, `docs/architecture/decisions`, `adr` or `decisions`); if it has none, create `docs/decisions`. Name the file with the next free four-digit number and a short title: `0004-sessions-in-postgres.md`.
- The longer write-up of a new system (the eleven headings above), or when the user asks for a document: `docs/architecture.md`, with each decision still in its own record.
- Never overwrite an existing document without asking. Add a new file or ask which section to change.
- `/muka decisions` lists what is on record and what is due for a second look.

## Finish checklist

- Did I size it by how hard it is to undo?
- Did I read the code, data model, deploy setup and the decision records that cover this area before proposing?
- Does every force that drives the pick have a number or a marked assumption?
- Does each piece of data have exactly one owner?
- Did I give at least two real options and the reason for the pick?
- Is failure behaviour stated for each boundary?
- Is there a rollback or a stated reason none is needed?
- Is there a record file for a costly or one-way decision, with its Status, Reversibility and Revisit when lines?
- Does the record name what enforces it, or say `review only`, and does the named check exist and run?
- Is the first slice small enough to build in one sitting or one short branch?
- Is the design the simplest one that meets the forces?
- Did I write to the right place, without overwriting anything?

## Does not cover

- Understanding a request or an existing system in depth: analyse it first (through `muka:analysis` when Muka's Analysis mode is on), then come back here.
- Detailed code design inside one module, naming, or test strategy.
- Choosing vendors by price comparison beyond what the cost ceiling needs.

If the need is unclear or the existing system is not understood, stop and analyse it first (with `muka:analysis` when that mode is on) before deciding structure.
