# 0002: Rules give the goal and the reason; limits live in code; problems travel on a line

- Date: 2026-12-09
- Status: accepted
- Reversibility: easy
- Enforced by: `hooks/rules.test.tsx`, `hooks/updates.test.tsx`
- Revisit when: a rule is added that has no reason in its text, the always-sent rules pass 4,128 characters, or `Muka problem:` lines turn out to be missed or raised by accident
- Revisit by: 2027-03-01

## Context

Muka's rules were written as orders: "You MUST", "Never", six numbered steps for a large task. Anthropic's guidance of 8 December 2026 ("Unhobbling agent harnesses") and the prompt audit that ships with Claude Code say current models follow such text too literally: emphasis is over-applied, fixed steps beat the model's own plan only where order really matters, and a limit nobody explains gets worked around or obeyed in the wrong place. The owner also asked for shorter updates while agents work, and for a way to hear about problems when away. The change itself is text and two small checks, easy to undo; it is recorded because it is the convention every later rule follows.

## Options

1. Leave the rules and add the new items as more rules. Cheapest, but it adds to the pile the audit says to shrink.
2. Rewrite each rule as goal, reason and done-when; keep numbers only where code holds them; move what code already enforces out of the prose. **Chosen.**
3. Cut the rules to a minimum and trust the model. Not chosen: nothing here has been measured, and the caps protect real money.

For problem reports:

1. A registered tool (`$.tool.register`) the model calls. Standard, but its description rides in every request, and helpers with a fixed tool list (Explore, reviewer, checker, researcher) would not have it.
2. A line starting `Muka problem:` in the final message or report, which Muka reads at the end of the turn. Works for every helper, costs nothing until used. **Chosen.**

## Decision

- A rule says what is wanted and why. No capitals for emphasis. A prohibition carries its reason and, where there is one, its exception.
- A number in a rule is one that code holds (helper totals, depth, report length) or that the owner chose. What code already does at the right moment is not also written as prose (the Sonnet-chat hint left the Models rule).
- Numbered steps stay only where the order matters. The large-task rule is now: what PLAN.md is for, what it holds, and when the task is done.
- A real limit is shown when it is set, with what to do about it: a budget is told to Main at once, as a ceiling and not a target. Compacting is described as upkeep, not a limit.
- Problems that cannot be fixed go on a `Muka problem:` line. Muka raises them in Alerts, and Main's also go to the webhook.
- Updates while working are one headline line; Muka notes the first long one of a prompt.
- The always-sent rules may be at most 4,128 characters (was 3,354; 20% under what they were before the helpers skill): the reasons and the new Updates rule cost about 770 characters.

## Consequences

- The wording is a hypothesis. No behaviour test was run; the blind comparison (old rules, new rules, no rules) still needs a terminal `claude` that is logged in.
- A model that writes "Muka problem:" for something trivial raises a false alert; one that forgets the line raises none. Both are visible in Alerts and cheap to tune.
- Tests that quote rule text were changed with the text. That is a change of behaviour on purpose, not a test bent to pass.
