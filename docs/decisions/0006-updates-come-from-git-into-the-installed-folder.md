# 0006: Updates come from git into the installed folder

- Date: 2026-12-22
- Status: accepted
- Reversibility: costly
- Enforced by: `hooks/update.test.tsx`
- Revisit when: the engine offers its own update for a plugin in a plain folder, the repository becomes public, or releases get signed tags
- Revisit by: 2027-06-01

## Context

Muka carried version 1.0.0 on every build, and the only way to update a copy was by hand. The copy in daily use is a plain folder (`~/.claude/mods/muka`), with no `.git` of its own, so `git pull` and `claude plugin update` do nothing for it. The repository is private. Whatever an update writes runs unsandboxed in every chat.

The engine gives a plugin `$.process.run` and can read and write files. The terminal Claude Code on this PC (2.1.322), which runs the tests, has no call to copy or remove a file; the desktop app's engine (2.1.354) has both. git does the copying and removing, so the same code runs on either.

## Options

1. A bare git folder outside the plugin (`~/.claude/muka/update/repo.git`), used with `--work-tree` on the installed folder. **Chosen.** git compares, writes, backs up and removes, byte for byte, and the plugin folder gets no `.git`.
2. Turn the installed folder into a clone. Simple `git pull`, but it changes what the folder is, and a pull stops on local changes.
3. Download the files over the GitHub API. No git needed, but Muka would have to hold a token, compare files itself and could not remove any.

## Decision

- `/muka update` fetches `main` of `https://github.com/MulhamKassab/muka` and lists what differs. `/muka update now` backs up every file it will replace or remove to `~/.claude/backups/muka-update-<time>/`, then writes. `/muka update undo` puts them back. The Menu has the same two steps, the second behind a second press.
- The address is a constant in the code, never a setting or an argument.
- The owner name is checked before it enters git's credential helper, and every path git names is refused if it is absolute or holds `..`.
- The helper asks the GitHub CLI for the token and gives it to git. It never enters Muka.
- Only a plain folder is written. A git clone or a marketplace copy is checked, and Muka says what to run.
- A copy with a higher version than GitHub's is not replaced.
- An update that stopped part way is undone before another one may start: a second one would back up a mix of old and new files and take the place of the only record of the first.
- An undo is refused when the installed version is no longer the one that update installed, since putting old files back would mix two versions.

## Consequences

- git and a GitHub sign-in (`gh auth login`) are needed. When either fails, Muka says so and gives the steps by hand.
- A file edited by hand in the installed folder is replaced by an update. It is in the backup.
- A file the repository deleted is removed only when Muka knows what was installed before, so not on the very first update or check.
- Left out on purpose: no automatic check (the network is used only when asked), no release tags or signatures (whoever can push to `main` decides what runs), no choosing an older version.
- To undo this decision: remove the "Versions and updates" section, its Menu group and command words from `hooks/register.tsx`, and delete `~/.claude/muka/update`.
