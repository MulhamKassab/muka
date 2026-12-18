# 0005: The Approved clip plays in a panel, as pixel frames and WAV pieces

- Date: 2026-12-17
- Status: accepted
- Reversibility: easy
- Enforced by: `hooks/approved.test.tsx`, `tools/tests/approved-clip.test.mjs`
- Revisit when: the engine gets a video element, the desktop app plays more than WAV clips of 1 MiB, or a permission prompt gets an event of its own for the person's answer
- Revisit by: 2027-03-17

## Context

The owner asked (17 December 2026) for Muka to show a video, with sound and a mute button, when they approve a prompt. A mod has no video, iframe or YouTube element: it draws Box, Text, Button and, on the desktop app, Svg (each source at most 131,072 characters). `$.audio.play` plays the plugin's own file; on Windows the desktop app is handed the clip, which must be a PCM WAV of at most 1 MiB. No event says "the person clicked Allow": `classic.PermissionRequest` fires when a prompt is about to be shown, and the call it was for comes back through `tool.call` once it is settled.

## Options

1. Open the video on YouTube in the browser on approval. Real video, but it leaves the app, and the owner chose a player inside Muka.
2. Sound only, with a Mute button. No picture.
3. **Chosen:** a converter (`tools/approved-clip.mjs`, ffmpeg) turns a video into small pixel frames (96x54, 10 a second), each drawn as one SVG with one path per colour,, written in files under 3 MiB (a mod reads at most 4 MiB at once), and the sound into 10-second WAV pieces under 1 MiB each. Muka plays them in a panel with Mute and Close.

## Decision

- **When it plays:** a `classic.PermissionRequest` that no hook answered marks the prompt as shown, keyed by agent and tool. When that agent's call of that tool comes back through Muka's `tool.call` hook and was not refused, the clip plays. A prompt interrupted before you answered it counts as refused (18 December). A delete the guard asked about and you allowed plays it too. Every approval plays it; a new one starts it over.
- **Questions trigger it too** (added 18 December): when Claude's own `AskUserQuestion` comes back, an answer plays an approved clip and a dismissed or unanswered one a denied clip. Only the main agent's questions count, and the guard's question does not.
- **A pool, picked at random** (added the same day, on the owner's ask for "different videos and memes ... random for every choice"): each clip is a folder under `media/approved/` or `media/denied/`. Every approval lists the approved folders again and plays one at random, never the one played last when there is a choice; a refused prompt plays one from the denied pool, and nothing when that pool is empty. A clip right in `media/approved/`, from before pools, still counts. Only the clip playing is held in memory: a long one is tens of MB of frames.
- **More pools** (added 18 December, on the owner's ask for "as many pools as possible"): `approved` and `denied` are two of eleven in a table (`CLIP_POOLS`), each with its own folder `media/<pool>/`, a switch (the store's `clipPools`; the Approved clips switch above them all) and a default. They ride on hooks Muka already has, since the engine allows one unmatched hook of a kind: `turn.complete` (finished, helper), the main `tool.call` (failed, shipped, only when no permission prompt was shown for the call, so an approval plays its approved clip and nothing else), Muka's own notices (alert, budget), `prompt.submit` (sent), `session.start` (start) and the question hook (question). The chatty ones (helper, question, sent, start) are off by default; an empty pool plays nothing and says nothing.
- **A Clips view** (added 18 December, on the owner's ask to see which memes there are and play them): the Menu's 🎞 Clips button opens a list of every clip folder in both pools, read from each `meta.json` (the frames stay on disk), with a button each that plays that clip now, whether or not the switch is on, plus random-approved, random-denied and stop buttons.
- **Mute** stops the sound at once and is remembered (`approvedMuted` in the store). Unmute plays the same clip again from the top, so sound and picture stay together.
- **The clip is local:** `media/` is in `.gitignore`. The repository ships the player and the converter, never a video.
- **On the terminal**, which draws no Svg, the panel shows "APPROVED" (or "DENIED") in text with the same buttons; Windows terminals play no sound.
- The code lives in `register.tsx`: the validator cannot follow `$` into a second module, and the engine allows one unmatched `session.start`, `tool.call` and `ui.close` hook per plugin, so the player's pieces are called from Muka's own.

## Consequences

- Picture quality is low by design: 96x54 squares in 4-bit colour.
- A prompt shown and then answered by something other than the person (a timeout) still counts if the call ran.
- Two prompts for the same tool by the same agent at once are matched in order, not by call id, since the event carries none.
- A plugin reload clears the marks of prompts still open.
