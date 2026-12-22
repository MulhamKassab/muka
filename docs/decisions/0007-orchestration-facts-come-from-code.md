# 0007: Orchestration rules rest on facts Muka's code sees

- Date: 2026-12-22
- Status: accepted
- Reversibility: easy
- Enforced by: `hooks/orchestration.test.tsx`
- Revisit when: a note or the verify hold fires on work that did not need it, or a rule in prose turns out to be ignored where a hook could have seen the fact
- Revisit by: 2027-03-01

## Context

Anthropic's "Rethinking Claude Code best practices" of 16 December 2026 says a rule that must hold belongs in a hook, and outside measurements put parallel writers at about three times the cost for a few points. Muka's orchestration rules were mostly prose: the large-task steps reached only a prompt whose words looked large, nothing told Main where its plan was after a compaction, "files do not overlap" was not checked, a helper's "done" was its own word, and an edit outside the chat's start folder never counted as a change to verify, although the owner's chats start in an empty folder.

## Options

1. Write stronger rule text. Cheapest, but the text already says these things and costs tokens in every chat.
2. Act on the facts Muka already sees (the size line, edits, check commands, helper finishes, compaction, the stop) and prune the text. **Chosen.**
3. Enforce everything with refusals. Not chosen: a refusal that is wrong blocks work, and nothing here has been measured.

## Decision

- A change counts for verification when its file is in the chat's folder or any git repository, and is not a scratch file.
- Main is told facts, at the moment they matter: the large-task steps when it says Size: L, the plan's path after a compaction and to builders and reviewers, two writers at work at once on one file, and a receipt for each code-writing helper.
- Every briefed helper is told to finish its background work before it reports.
- One thing can hold a finish: `/muka hold on`, off by default, once per prompt, for unchecked code.
- Main builds a large task itself by default; a builder gets only a piece that can run beside that work. A review is one round, for correctness.

## Consequences

- The notes cost a few hundred characters when they fire and nothing otherwise.
- Muka cannot tell a new large task from the same one continued. The plan it names is the last PLAN.md written on a task not sized S or M in this conversation, so every line that names it says "if": a helper or Main reads it only when the work is in it. A task sized S or M is not pointed at it, and a `/clear` forgets it.
- Two helpers count as two writers only when they were at work at once. A helper that was woken again has one start time, its first, so whether it overlapped another is not known and nothing is said.
- A check run through a command Muka does not recognise, or an edit made by a shell command, is not seen: a receipt or the hold can be wrong in those cases. The hold passes on the second finish.
- Not built, on purpose: worktree isolation for builders (their worktrees branch from the remote default branch unless set otherwise, so unpushed work would be missing), a hold on a helper's stop, and a nag for a large task finished without a review.
