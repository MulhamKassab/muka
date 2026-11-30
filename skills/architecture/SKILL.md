---
name: architecture
description: Use when Muka's Architecture mode is on (an "Architecture mode is on" note in the chat). Covers forces, boundaries, data ownership, interfaces, options with trade-offs, failure modes, a short decision record and the smallest first slice.
---

# Architecture

Decide how a system or feature is structured before building it. Prefer the simplest design that meets the stated forces, and say what you left out.

## 1. Size it first

Say the size in one line, then apply only that much.

- **One-file change:** read the code around it (step 2), state the one constraint that matters, name the pick in a sentence. Skip the rest.
- **Feature:** steps 2 to 8 in a few lines each. Two options, a short decision record, a first slice.
- **New system:** every step, written to a file (see "Where to write it").

If unsure, start at feature size and grow only if you find real risk (money, personal data, shared data, several teams).

## 2. Read what exists

Do this before proposing anything.

1. Read the code layout, entry points and config.
2. Read the data model (schema, migrations, types).
3. Read the deploy setup (host, build, environment variables, scheduled jobs).
4. Read prior decisions: docs folder, README, decision records, commit messages on the area.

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

Write a short decision record:

- **Context:** the forces in two or three lines.
- **Decision:** what was picked.
- **Consequences:** what gets easier, what gets harder.
- **Revisit when:** the concrete signal that would reopen it (a number, a team change, a cost).

## 10. Smallest slice first

Name the thinnest end-to-end piece that proves the design works (one flow through every part that matters). State how you will know it worked. Build that before the rest.

## Output shape

Produce exactly these headings, in order. Small work uses one to three lines each; write "none" rather than dropping a heading.

1. **Size**
2. **What exists** (facts with file paths)
3. **Forces** (numbers, assumptions marked)
4. **Boundaries** (context and parts, diagram if it helps)
5. **Data and ownership**
6. **Interfaces and failure behaviour**
7. **Options** (at least two) and **Pick**
8. **Risks** (failure modes, limits, security and privacy, migration and rollback)
9. **Decision record** (context, decision, consequences, revisit when)
10. **First slice**
11. **Left out on purpose**

## Where to write it

- Small work: in the chat.
- A new system, or when the user asks for a document: a markdown file in the project's docs folder (for example `docs/architecture.md`, or one decision record per file if the project already does that).
- Never overwrite an existing document without asking. Add a new file or ask which section to change.

## Finish checklist

- Did I read the code, data model and deploy setup before proposing?
- Does every force that drives the pick have a number or a marked assumption?
- Does each piece of data have exactly one owner?
- Did I give at least two real options and the reason for the pick?
- Is failure behaviour stated for each boundary?
- Is there a rollback or a stated reason none is needed?
- Does the decision record say when to revisit?
- Is the first slice small enough to build in one sitting or one short branch?
- Is the design the simplest one that meets the forces?
- Did I write to the right place, without overwriting anything?

## Does not cover

- Understanding a request or an existing system in depth: analyse it first (through `muka:analysis` when Muka's Analysis mode is on), then come back here.
- Detailed code design inside one module, naming, or test strategy.
- Choosing vendors by price comparison beyond what the cost ceiling needs.

If the need is unclear or the existing system is not understood, stop and analyse it first (with `muka:analysis` when that mode is on) before deciding structure.
