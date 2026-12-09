---
name: analysis
description: Use when Muka's Analysis mode is on (an "Analysis mode is on" note in the chat). Covers needs analysis (actors, current process, requirements, edge cases, open questions) and existing-system analysis (flows, data, dependencies, risks).
---

# Analysis

Understand the need or the existing system first, then carry on with the task. Keep design decisions out of the analysis itself.

## 1. Pick the entry point

- **Need:** the user brings a request, problem or idea ("add X", "users complain about Y"). Use part A.
- **Existing system:** the user brings a codebase or product to understand, audit or take over. Use part B.
- Both: a request that touches existing code. Do B for the touched area (briefly), then A.

## 2. Size it first

Say the size in one line.

- **One-file change:** two or three lines: who needs it, what exactly changes, how to check it. Trace only the code path touched.
- **Feature:** all of part A or B in a few lines each; list open questions.
- **New system or whole codebase:** every step, written to a file (see "Where to write it").

## Rules for both parts

- Separate **observed** (seen in code, data, or the user's words) from **inferred** (your reasoning). Label each.
- Cite evidence for every claim: `path/file.ext:line`, or a quote of the user's words.
- Mark assumptions as assumptions.
- Ask the user only what the material cannot answer. Read first, ask second.
- Every question carries a recommended answer, so the user can reply "yes".
- Do not design or build inside the analysis. Finish it, show it, then carry on with what the user asked for; structural choices go through `muka:architecture` when Muka's Architecture mode is on.

## Part A: analyse a need

1. **Actors.** Who uses it or is affected (users, admins, other systems). For each: what they are trying to get done.
2. **Today.** What happens now, step by step, including workarounds. If it does not exist yet, say "new".
3. **Data.** What data is involved, where it comes from, who may see or change it, and its rules (required, unique, allowed values, retention).
4. **Functional requirements.** Statements a test could check, each on its own line starting with its id: `R1`, `R2`. Form: "R1: When <actor> does <action>, the system <result>."
5. **Quality requirements.** Speed, volume, availability, security, cost, with numbers, each starting with its id: `Q1`, `Q2`. If no number is known, write an assumption with a proposed number.
6. **Edge and error cases.** Empty, duplicate, too large, no permission, offline or timeout, concurrent edits, bad input. List what should happen in each. Where a requirement depends on two or more conditions, write a decision table: a column per condition, a row per combination, and a last column headed **Outcome** (`any` in a cell means the condition does not matter). A combination with no row is a gap, and two rows that cover the same case with different outcomes are a conflict: each one becomes an open question with a recommended answer.
7. **Out of scope.** What this will not do, so the boundary is explicit.
8. **Assumptions.** Each one marked, with what changes if it is wrong.
9. **Open questions.** Each with a recommended answer and why.
10. **Acceptance criteria.** The checks that say it is done, each starting with its id and the requirements it checks: "AC1 (R1, Q2): ...". Every requirement needs at least one.
11. **Check the coverage.** For a Feature or larger, run the script beside this skill on the analysis: `node "<this skill's folder>/coverage.cjs" "<file>"`, or pipe the text in with `-` in place of the file when the analysis is only in the chat. It reads the ids and the decision tables and fails on a requirement no criterion checks, a criterion tied to nothing, a quality requirement with no number, a placeholder, and a table with a gap, a conflict or an uncovered case. Fix what it reports and run it again; it changes nothing itself. If node is not available, do the same check by hand and say so.

## Part B: analyse an existing system

1. **Entry points.** Where execution starts: routes, pages, commands, scheduled jobs, webhooks, queue consumers. Cite the files.
2. **Main flows.** Trace each important flow end to end (trigger, steps, data touched, result), with file references per step. Pick the few flows that carry the business, not every route.
3. **Data stores.** Each database, table group, file store or cache: what writes to it, what reads it, and any rule enforced there (constraints, migrations).
4. **Outside dependencies.** Third-party services, APIs, auth providers, email, payment, hosting; how each is called and what happens if it fails.
5. **Where the rules live.** The places business rules are decided (code, database, config, UI only). Flag rules duplicated in two places.
6. **Risks, gaps, surprises.** Each with its evidence and a rough severity (high, medium, low). Examples: missing validation, secrets in code, no backups, dead code, unreachable paths, tests that do not test.
7. **Could not determine.** What you could not tell from the material, and what would settle it (a person, a log, access).

## Output shape

Use these headings, in order. Small work gets one to three lines each; write "none" rather than dropping a heading.

**For a need:**

1. **Size and entry point**
2. **Actors and goals**
3. **Today**
4. **Data and rules**
5. **Functional requirements** (R1, R2: testable)
6. **Quality requirements** (Q1, Q2: with numbers)
7. **Edge and error cases** (with a decision table where conditions combine)
8. **Out of scope**
9. **Assumptions**
10. **Open questions** (each with a recommended answer)
11. **Acceptance criteria** (AC1 (R1): each tied to its requirements, and the result of the coverage check)
12. **Evidence** (files, lines, user quotes)

**For an existing system:**

1. **Size and entry point**
2. **Entry points**
3. **Main flows** (with file references)
4. **Data stores and writers**
5. **Outside dependencies**
6. **Where the rules live**
7. **Risks, gaps, surprises** (each with evidence)
8. **Could not determine**
9. **Observed versus inferred** (list the inferred claims)

## Where to write it

- Small work: in the chat.
- A new system, a whole codebase, or when the user asks for a document: a markdown file in the project's docs folder (for example `docs/analysis.md`).
- Never overwrite an existing document without asking. Use a new file name or ask.

## Finish checklist

- Did I choose the entry point and the size, and say so?
- Is every claim cited, or labelled as inferred or assumed?
- Are requirements testable, and do quality requirements have numbers?
- For a Feature or larger: did `coverage.cjs` pass, and did I say so (or say that it could not run)?
- Does every open question have a recommended answer?
- Did I ask the user only what the material could not answer?
- Is there an explicit out-of-scope and a "could not determine" list?
- Did I finish the analysis before designing or building?
- Did I write to the right place, without overwriting anything?

## Does not cover

- Choosing how to structure the solution, comparing options, or recording a design decision: that is the next step, through `muka:architecture` when Muka's Architecture mode is on.
- Writing code, tests or migrations.
- Security penetration testing or performance profiling with tools; note the need and who should do it.

When the analysis is done and a structural choice is next, carry the requirements and findings into it (through `muka:architecture` when that mode is on).
