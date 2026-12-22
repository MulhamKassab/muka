# Changelog

## 1.1.0 - 2026-12-22

- Muka has version numbers. `/muka version` and `/muka status` show the installed one.
- `/muka update` compares the installed copy with GitHub. `/muka update now` applies it after a backup, and `/muka update undo` puts the files back. An update that stopped part way has to be undone before the next one starts.
- The Menu has an Updates group: Check for updates, then Update to the new version (press twice).
- Large tasks: Claude now builds piece by piece itself, and a `builder` gets only a piece that can run beside that work. The review is one round, for correctness. The rule is now called "plan, then build".
- Saying `Size: L` brings the full large-task steps, also on a short prompt.
- Across a compaction the summary keeps the plan's path and the running helpers, and Main is told where the plan is afterwards. A `/clear` forgets the plan.
- Builders and reviewers are told where PLAN.md is. A builder started on an L task with no plan brings a note.
- Main gets a receipt for each finished code-writing helper (the files it changed, and whether a check ran after the last change), and a note when two writers at work at once change one file.
- Every helper Muka briefs is told to finish its background work before it reports. Reading helpers get a three-line brief.
- An edit in any git repository counts as a change to verify, not only one inside the chat's start folder.
- `/muka hold on` (off by default): Main's finish is held once per prompt when changed code was not checked.
- Main is no longer told to run `/compact`, which a model cannot type. It brings PLAN.md up to date and tells you it is a clean point.
- The helper rule no longer says "about 4x": no source gave that number.
- After updating, run `/muka setup` once: the `reviewer` helper's file changed.

## 1.0.0

Every build from 15 November to 18 December 2026 carried this number.
