# Install or update Muka (steps for Claude)

The person pasted the short prompt from the README. Do these steps in order and show what each command prints. If a step fails, stop there and say what it printed and what to do next. Change nothing else on the computer.

`<home>` below is the person's home folder as a full path (for example `C:/Users/name` or `/Users/name`).

1. **Git.** Run `git --version`. If git is missing, stop and tell the person to install it from https://git-scm.com, then ask again. The repository is private: the person needs access to it and a git that is signed in to GitHub (for example with `gh auth login`). If the clone is refused, stop and say so.
2. **Pull the code.**
   - If `<home>/muka` exists: `git -C <home>/muka pull`.
   - Otherwise: `git clone https://github.com/MulhamKassab/muka <home>/muka`.
3. **Install or update the plugin.** Run `claude plugin marketplace list`.
   - If a marketplace named `muka` is listed (an update): `claude plugin marketplace update muka`, then `claude plugin update muka@muka`.
   - Otherwise (a first install): `claude plugin marketplace add <home>/muka`, then `claude plugin install muka@muka`.
   - **Modern Web Guidance** (Google Chrome's web best-practice guides, part of Muka): if `claude plugin marketplace list` has no `googlechrome`, run `claude plugin marketplace add GoogleChrome/modern-web-guidance`; then, if `claude plugin list` has no `modern-web-guidance@googlechrome`, run `claude plugin install modern-web-guidance@googlechrome`. On an update, run `claude plugin update modern-web-guidance@googlechrome` instead.
4. **Check.** Run `claude plugin list` and confirm `muka@muka` and `modern-web-guidance@googlechrome` are enabled. If another copy named `muka` is also enabled (for example `muka@local-mods`, a development copy), say so: two copies would both load.
5. **Hand over.** Claude can't type slash commands, so tell the person to type these, one at a time:
   - `/reload-plugins`: loads Muka in this chat (a new chat loads it anyway).
   - `/muka setup` (first install only): installs the helper agents, the status line and the settings. Anything it replaces is backed up first; `/muka setup undo` puts it back.
   - `/muka`: shows what is on.
   - `/muka rea setup` (optional): sets up REA, Reverse Engineer Anything, for Claude Code in the background (it needs Node.js 24.22.1 or newer, or 22.23.4+). A note says when it is done; then start a new chat.

## Commands, for the person

| Command | What it does |
|---|---|
| `/muka` | Status: what is on and off |
| `/muka on` / `/muka off` | The side panel |
| `/muka smart` / `/muka smart off` | The coordination rules (task sizes, plan then build, helper models, stop rules, question rules) |
| `/muka all on` / `/muka all off` | Panel and rules together |
| `/muka setup` / `/muka setup undo` | Install or undo the agents, status line and settings |
| `/muka budget 5` / `/muka budget off` | A spending cap per prompt (none by default) |
| `/muka guard on` / `/muka guard off` | Ask before shell commands delete files (off by default) |
| `/muka ping on` / `/muka ping off` | Sound, notification and phone push (on by default) |
| `/muka webhook <https address>` / `/muka webhook test` / `/muka webhook off` | Alerts to an address you choose (an ntfy topic, a Discord or Slack webhook) when a question waits or a long task finishes (off by default) |
| `/muka decisions` / `/muka decisions <folder>` | The decision records Architecture mode keeps in a project's `docs/decisions` folder, and which are due for a second look |
| `/muka memory on` / `/muka memory off` | Task memory: a later prompt about the same thing gets a short note naming the files an earlier one used (off by default) |
| `/muka wakes on` / `/muka wakes off` | The wake guard: a helper that has reported is not woken again by work it left running (on by default) |
| `/muka hold on` / `/muka hold off` | The verify hold: Main's finish is held once when changed code was not checked (off by default) |
| `/muka recap` | Today's finished prompts |
| `/muka report` | Efficiency over the last week, with suggestions |
| `/muka version` | The installed version |
| `/muka update` / `/muka update now` / `/muka update undo` | Compare the installed copy with GitHub; apply what changed, after a backup; put the files back |
| `/muka rea` / `/muka rea setup` / `/muka rea doctor` | REA, Reverse Engineer Anything: status, install or update, checks |
| `/muka nudges on` / `/muka nudges off` | Waste nudges to the agent (on by default) |
| `/muka models on` / `/muka models off` | The helper model guard (off by default) |
