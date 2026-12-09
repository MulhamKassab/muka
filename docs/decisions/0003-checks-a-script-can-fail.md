# 0003: What a script can check ships as a script inside the skill

- Date: 2026-12-09
- Status: accepted
- Reversibility: easy
- Enforced by: `tools/tests/coverage.test.cjs`, `tools/tests/floors.test.cjs`, `hooks/decisions.test.tsx`
- Revisit when: a script needs a package installed to run, a check fails good work more than once a week, or the held first edit of an enforcing file gets in the way of ordinary test writing
- Revisit by: 2027-03-01

## Context

The Design, Architecture and Analysis skills ended in checklists the model answers by reading its own work: "are the floors met?", "does each requirement have a criterion?", "is there a record?". The research of 9 December 2026 found three widely used projects that replace such questions with something that can fail (Impeccable's detector, spec-kit's analyze command, adr-kit's rules on a record). Muka is proprietary, has no build step and no dependencies, and its skills run in any project on any stack.

## Options

1. Point the skills at those tools. No code to keep, but each needs installing in every project, each has its own licence, and none measures Muka's own floors (44px touch targets, for one).
2. Small scripts of Muka's own, inside the skill's folder, with no dependencies. **Chosen.**
3. Leave the checklists as prose. Costs nothing, proves nothing.

For "the agent may not edit the test that enforces a decision":

1. Refuse every edit of a file a record names. Safe, but adding a test case to that file is ordinary work, and Muka cannot tell a tightened test from a loosened one.
2. A note after the edit. Tells Main, stops nothing.
3. Hold the first edit of such a file in a chat, say which record it enforces, let the retry through, and raise an alert either way. **Chosen:** the change becomes a choice the model states and the owner sees, without blocking work.

## Decision

- **Analysis:** `skills/analysis/coverage.cjs`, run with node. It reads ids at the start of a line (R1, Q1, AC1) and decision tables, and fails on a requirement with no criterion, a criterion tied to nothing, a quality requirement with no number, and a table with a gap, a conflict or an uncovered case.
- **Design:** `skills/design/floors.js`, a snippet run inside the page through whatever browser tool the chat has. It measures what a number floor covers and lists what it could not measure. The steps that need eyes stay.
- **Architecture:** a record may carry `Enforced by:` naming the test, lint rule or command that keeps it true, or `review only`. Muka reads the line, lists it in `/muka decisions`, holds the first edit of a named file in a chat, and raises an alert.
- A script that finds nothing to check fails. A pass means something was measured.
- Tests for the scripts run with `node --test tools/tests/`, and `tools/test-batches.sh` runs them in a full run.

## Consequences

- The scripts are Muka's to keep working; a page or a document they misread is a bug here, not upstream.
- The hold covers Edit, Write and NotebookEdit while Architecture mode is on. A shell command that rewrites the file, or a deleted file, is not seen.
- To undo: delete the scripts and the lines in the three skills that name them; remove the `Enforced by` parsing and the hold from `hooks/register.tsx`.
