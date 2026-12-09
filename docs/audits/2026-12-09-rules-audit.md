# Rules audit, 9 December 2026

**What was audited:** every text Muka sends to Claude or to a helper: the ten rules and their notes (`hooks/register.tsx`), the helper brief, the `muka:helpers` skill, the `verify` skill and the five agent files. The Design, Architecture and Analysis skills were not part of this audit.

**Measured against:** Anthropic's "Unhobbling agent harnesses" (8 Dec 2026), the prompt audit that ships with Claude Code (`/claude-api prompt-audit`), and the three-way sort from poteto's post: text that restates code goes, text that code can enforce moves into code, judgement stays if it is short.

**Models it is read by:** the main chat (Fable 5.2, Opus or Sonnet) and helpers on Haiku, Sonnet and Opus.

**Not done:** no behaviour test. Every change below is a best guess from the guidance until the old and new rules are compared on real tasks. That comparison needs a terminal `claude` that is logged in.

## The three findings that mattered most

1. **Orders without reasons.** "You MUST name model and effort", "Never edit a test", "Never call work done". Current models over-apply emphasis and follow a bare "never" into cases it was not written for. Each now says why, and the test rule says what to do when the test itself is wrong.
2. **A fixed six-step script for large tasks.** The steps were mostly things the model does anyway, in an order that does not always fit. The rule now says what PLAN.md is for, what it holds (the parts Muka reads), and when the task is done.
3. **Limits that looked like limits but were not, and one real limit that came as a surprise.** "At 50% full, compact" read as "you are running out of room"; it is about cost, and now says so. A budget was only mentioned at 70% spent; it is now told when it is set, as a ceiling and not a target.

## Findings and what was done

| # | Where | What it said | Pattern | Done |
|---|---|---|---|---|
| 1 | Models rule; helpers skill | "You MUST name `model` and `effort`" | Emphasis with no reason | Plain wording with the reason (the default is sometimes this chat's costlier model). "The user's explicit instruction" stays: the Agent tool sets effort only on such an instruction |
| 2 | Helpers rule | "Always name model and effort" (again) | Same rule in two places | Removed from Helpers; it lives in Models |
| 3 | Models, Sub-masters | "Load the muka:helpers skill first" three times | Repetition as reinforcement | Said once, in Helpers |
| 4 | Models rule | "Main chat: S work on Opus or Fable? Say a Sonnet chat would do" | Restates what code does | Removed. The main-model note already says it, once per session; as a rule line it asked for it on every S task |
| 5 | Verify rule; verify skill | "Never call work done on reading alone", "Never edit a test to make it pass" | Prohibition with no reason and no exception | "Done means it ran", then the reason (editing the test hides the bug) and the exception (a wrong test, or one that pins behaviour being changed on purpose, is changed openly) |
| 6 | Large-task rule | Six numbered steps: Scout, Plan, Build, Fit, Review, Keep current | Fixed process for a judgement task | Rewritten as purpose, contents of PLAN.md, and a done-when. Scouting is now "where the code is unfamiliar", not always |
| 7 | Context rule; 50% note | "At about 50% full, finish and run /compact" | A limit that may be read as running out | Says the reason is cost, and that compacting is upkeep, not a reason to stop |
| 8 | Budget notes | First mention at 70% spent | A real limit shown too late | The budget is told to Main when it is set and when it changes: "a ceiling, not a target" |
| 9 | Size rule; size note | "Say the size … as the rules ask" | Ritual with no reason | Says why: Muka sets the helper cap from that line |
| 10 | Helpers rule | "Helpers cost about 4x" and the totals | Kept; it leads with cost, as the guidance asks | Added when a helper does pay (pieces that run at once, big reading) |
| 11 | Recover rule | "…or report the blocker" | No channel for the report | What cannot be fixed goes on a `Muka problem:` line; Muka raises it in Alerts and, for Main, sends the webhook |
| 12 | Agent files | "Do not consult the advisor." | Prohibition with no reason | Reason added (it sends the whole transcript to a costlier model) |
| 13 | builder agent | Seven numbered steps, three of them limits | Limits mixed into steps | Four ordered steps, then "Limits, and why" |
| 14 | helpers skill; builder agent | "A helper 5+ minutes on one step: steer or replace it" | A time limit the helper was never told | The builder is told a step over about 5 minutes shows as stuck; the skill says to warn in the brief when a step will run long |
| 15 | (new) Updates rule | none | Owner's request, 9 Dec | One headline line per update, nothing retold from helpers; Muka notes the first long update of a prompt |
| 16 | Helper brief | 897 of 900 characters | No room for the two new clauses | Two clauses that restated the first sentence were cut; it is 895 |

## Kept on purpose

- **The numbers** (0 / 3 / 6 helpers, 3 at once, 2 levels, 150-word reports). Code holds them or the owner chose them. The guidance says a hard limit is a good backstop when the model knows it is there.
- **Careful mode** and the **Questions** rule's stop-and-wait list. Both name the exact actions they cover (production data, payments, deleting, spending, sending).
- **One reviewer at the end of a large task.** A check of finished work against the plan's done-when lines, not a reviewer per step.
- **The 70% and 100% budget notes.** A real limit, with what to do.
- **The verify skill's list of where test commands live.** The model knows most of it, but the skill loads only when used, and the line about running what CI runs is the owner's.
- **"ONLY" in the checker's description.** Text that decides when an agent is picked may carry emphasis; text that steers behaviour should not.

## Cost of the change

The rules sent with every chat went from 3,353 to 4,120 characters (about 190 tokens more, read from cache after the first turn). The test that caps them moved from 3,354 to 4,128, which is still 20% under their size before the helpers skill existed. The helper brief stayed under its 900-character cap.

## What to measure next

- Old rules, new rules and no rules on the same five or six real tasks, three runs each, judged blind.
- Whether a shown budget makes Claude spend up to it. The prompt audit warns that a budget shown to the model changes how much it spends; the "ceiling, not a target" wording is meant to prevent overspending and is untested.
- How often `Muka problem:` is raised for nothing, and how often a real problem comes without it.
