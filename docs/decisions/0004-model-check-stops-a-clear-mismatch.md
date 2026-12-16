# 0004: The model check stops a clear mismatch once, and hands over a prompt

- Date: 2026-12-16
- Status: accepted
- Reversibility: easy
- Enforced by: `hooks/caps.test.tsx`, `hooks/rules.test.tsx`
- Revisit when: the owner says "stay" to most stops, a stop lands on a task that was sized wrong, or the API prices of the four families change their order
- Revisit by: 2027-03-16

## Context

The main chat runs on whatever model the owner picked when the chat started. A small task on Fable costs about four times what it costs on Sonnet, and a large task on Sonnet or Haiku gets weaker planning and review than it needs. Until now Muka added one note per chat when Main sized a task S on Opus or Fable, and Main carried on: the line was easy to miss, and the cost was already spent. Nothing covered the other direction. The owner asked (16 December 2026) for the chat to stop, name the right model and effort, and give a prompt ready to paste, in both directions, and for the check to be careful.

A chat cannot change its own model, and switching with `/model` inside a chat re-reads the whole conversation at the new model's price, so the cheap way to move a fresh task is a new chat with a short prompt.

## Options

1. A rule in the always-sent text telling Main to stop. Costs characters the rules cap (4,128) no longer has, and leaves the stop to the model's memory of a rule.
2. Keep the note and make it louder. Still spends the turn on the wrong model.
3. Muka holds Main's first tool call after a mismatched size, once per chat, and the refusal tells Main what to write. **Chosen:** code decides when, the model writes the hand-over, and nothing is added to the always-sent rules.

## Decision

- **When it stops:** the size Main states, against the chat's model family:
  - S on Opus or Fable: stop, the fit is Sonnet at medium effort;
  - M on Haiku: stop, the fit is Sonnet at medium effort;
  - L on Haiku or Sonnet: stop, the fit is Opus at high effort.
  - M on Fable is one step over: the one-line note only, Opus at high effort.
- **Careful:** at most one stop per chat; never when no one can answer (a `-p` run); never in a helper; never after the owner replies "stay" (or "do it here") in that chat. A downward stop is waived by Main, in one line, when the task is risky: production data or a live database, money or payments, deleting data, or security, sign-in and secrets. A risky task is never handed to a cheaper model.
- **What Main writes when stopped:** one line with the size and the fit; how to switch (a new chat on that model and effort, not `/model` here); the prompt in one fenced block, written for a chat that knows nothing of this one (goal, folder and files, decisions and limits from this chat, what done looks like and how to test it, the size); and that "stay" keeps the work here.
- `/muka rule models off` turns the check off with the rest of the models rule.

## Consequences

- The stop is a judgement on a size Main gave; a wrong size gives a wrong stop. "Stay" and the once-per-chat limit keep the cost of a wrong stop to one short turn.
- The risky-task waiver is Main's judgement, not code: Muka cannot see what a task will touch before it runs.
- The refusal lands on Main's first tool call after the size line. A task answered in text alone is not stopped, which costs little because it is short.
- To undo: remove `modelFit`, `modelStopText`, the stop state and the hold in the tool hook from `hooks/register.tsx`, and bring back the S-only note.
