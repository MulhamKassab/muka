---
name: helpers
description: Load before starting any sub-agent or helper (any Agent tool call). It decides which helper to start (Explore, builder, reviewer, checker), how many, which model and effort to name, how to write the brief, how helpers report back, and when a helper may act as a sub-master. Also use when sizing a task as M or L and planning helpers.
---

# Helpers: which, when, how many

A helper starts cold and reads what it needs again, so it costs several times what doing the work yourself does; it pays only for independent pieces that run at once, or big reading you need only the conclusion of. Start one only where this list says.

## Which helper

- **None:** a change in up to 3 files with the location known; one question over fewer than 10 files; dependent steps; edits to the same file; anything that needs back-and-forth.
- **`Explore` (haiku, low):** 10+ files to explore, or 2-3 independent questions: one per question, at most 3 at once. Web or docs research: 1-2 (sonnet if it must weigh sources).
- **Findings too long for a 150-word report** (research to keep, a wide read): `Explore` cannot write files, so start a `researcher` helper (sonnet, medium) that saves them to a file and reports the conclusion and the file's path: 1-2. Not `general-purpose`: it carries every tool and starts several times heavier.
- **`builder` (sonnet, medium):** on an L task only (on an M task you build), and only for a piece that can run beside your own work: its own files, interfaces fixed, nothing it needs still open, and about 10+ tool calls to pay for the cold start. At most 3 at once and 6 in all. The rest you build yourself, in the order the plan's Needs lines give.
- **One `builder` (sonnet, low) as a runner**, on an M or L task, for a noisy run (full test suite, long logs) that returns a summary.
- **One fresh `builder` (opus, high)** with a full brief for a bug that survived two fix attempts.
- **`reviewer` (opus, high):** once, at the end of an L task; fix what it shows with evidence, with no second round. A review the user asks for on smaller work: `reviewer` (sonnet, medium). **`checker`:** only when the user asks, or in careful mode.

## How many

- **Totals per prompt:** S 0, M at most 3, L at most 6 in waves of at most 3.
- Say the size first: a task with no size is held to 3 until you say it.
- Reuse a helper that already has the context (SendMessage) before starting a new one; never poll a helper.

## Model and effort

Name `model` and `effort` on every Agent call. This is the user's explicit instruction to set them; the agent definition's default is only a fallback, and for some helpers it is this chat's costlier model. Use the default for each case above; after a real shortfall, raise the effort first, then the model; any other model only when the user asks for it.

- `haiku`, `low`: reading and lookups;
- `sonnet`, `medium`: building, tests, docs;
- `opus`, `high`: the final review of an L task, a bug that survived two fix attempts.

## The brief and the report

- **Brief:** the objective, the exact files, what is already known, done-when, the output format.
- **What Muka adds:** the report format (at most 150 words: Changed / Tested / Open issues), the line about finishing background work before reporting, and the path of PLAN.md when there is one. Your brief need not repeat them.
- **Receipt:** when a code-writing helper finishes, Muka tells you which files it changed and whether a check ran after the last change. Check that diff.
- **Problems:** what a helper cannot fix (a missing file, a failing credential or tool, a brief that contradicts the code) goes in its report on a line starting `Muka problem:`. Muka raises that line in Alerts; the same line in your own final message also reaches the user's webhook.
- **Updates:** while it works, a helper writes one headline line per update. When you pass a helper's result on to the user, give it one line, not the report.

## Sub-masters

A helper starts its own helpers only for an L piece whose parts have their own files: at most 2 in all per prompt, and at most two levels below the master unless the user lifts the limit; otherwise it does the piece itself.

- It plans in a few lines, fits and tests their work, and reports up in at most 150 words.
- Helpers never ask the user; they report the question up.

## Advisor, stop rules, Muka notes

- **Advisor:** main session only, before a risky approach or when the same error comes twice.
- **Stop rules:** same error twice: change the approach; a helper 5+ minutes on one step shows as STUCK on the panel: steer or replace it, and say so in the brief when a step is expected to run that long; user budget: 70% wrap up, 100% no new helpers.
- **Muka notes** (after a tool result): follow them, no reply.
