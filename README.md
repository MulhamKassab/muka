# Muka

**A Claude Code mod.** Muka is a plugin for [Claude Code](https://docs.claude.com/en/docs/claude-code) that helps it work as a well-run team, and shows you what that team is doing and spending. The repository is private and all rights are reserved (see [License](#license)).

## What it is

- **The agents panel:** a panel beside the chat in the Claude desktop app shows the main agent and every helper it starts (what each is doing, its model, spend and context) and lets you steer them without interrupting. In the terminal and editors the same views are text. See [The panel](#the-panel-desktop-app).
- **Smart rules:** coordination rules added to every chat while `/muka smart` is on: task sizes, plan then build, which helper model to use, stop rules and question rules. `/muka smart off` turns them all off; `/muka rule <id> off` turns off one. See [Smart rules](#smart-rules).
- **Modes:** three skill packs you switch on when you need them: Design, Architecture and Analysis. A mode that is on tells Claude to load its skill before that kind of work; a mode that is off sends nothing, and its skill answers with one line saying it is off. See [Modes](#modes).
- **Setup:** `/muka setup` installs the helper agents, the `verify` skill, the status line and the settings in one go, backing up anything it replaces; `/muka setup undo` puts the backups back. See [Setup](#setup).

Muka makes no network calls of its own and only watches your agents unless you switch on one of its guards (details in [What Muka does on your computer](#what-muka-does-on-your-computer)).

It was first called Savvy, then Helm, then Orbit; those old command names are gone, so use `/muka`.

## Install

You need Claude Code and `git`. Muka installs as a Claude Code plugin from a local clone of this repository.

### With one prompt

Paste this into Claude Code. It installs Muka the first time and updates it later:

```text
Clone the private GitHub repo https://github.com/MulhamKassab/muka (you need access to it) into the muka folder in my home folder (or git pull if it's already there), then install it by following its INSTALL.md.
```

Claude follows [INSTALL.md](INSTALL.md), then tells you to type `/reload-plugins`, `/muka setup` and `/muka`.

### By hand

```bash
git clone https://github.com/MulhamKassab/muka ~/muka
```

```bash
claude plugin marketplace add ~/muka
```

```bash
claude plugin install muka@muka
```

Then, in Claude Code, type `/reload-plugins`, `/muka setup` and `/muka`.

### Updating

Muka has a version number (`/muka version`, and in `/muka status`); `CHANGELOG.md` says what each one changed.

Nothing is checked on its own. `/muka update`, or **Check for updates** in the Menu, compares the installed copy with `main` of this repository and lists what differs. It uses git, and your GitHub sign-in for the private repository (`gh auth login`).

- **A plain folder** (for example `~/.claude/mods/muka`): `/muka update now`, or **Update to …** in the Menu (press twice), backs up every file it will replace or remove to `~/.claude/backups/muka-update-<time>/`, then writes the new ones. Type `/reload-plugins` afterwards. `/muka update undo` puts the files back. An update that stopped part way has to be undone before the next one starts, and an undo is refused once another version has been installed over it.
- **A git clone:** `git -C <folder> pull`, then `/reload-plugins`.
- **A marketplace install** (the steps above): `git -C ~/muka pull`, `claude plugin marketplace update muka`, `claude plugin update muka@muka`, `/reload-plugins`.

To remove what setup installed, type `/muka setup undo`; `/muka all off` switches off the panel and the rules without uninstalling.

## Commands

| Command | What it does |
|---|---|
| `/muka` or `/muka status` | What is on and off |
| `/muka on` / `/muka off` | The side panel (on by default) |
| `/muka smart` / `/muka smart off` | The coordination rules (on by default) |
| `/muka rules` | Each rule, on or off, and how often its check fired this session |
| `/muka rule <id> on` / `/muka rule <id> off` | Switch one rule (`/muka rule all off` for every one) |
| `/muka modes` | Each mode, on or off, and its skill |
| `/muka decisions` / `/muka decisions <folder>` | The decision records of the projects this chat has touched (or of the folder you name): status, how hard to undo, when to look again, which are due, and what enforces each (or that it is kept by review only) |
| `/muka mode <id> on` / `/muka mode <id> off` | Switch one mode: `design`, `architecture` or `analysis` (`/muka mode all off` for every one; `/muka design on` and the like are shortcuts) |
| `/muka all on` / `/muka all off` | Panel and rules together |
| `/muka setup` / `/muka setup undo` | Install, or put back, the agents, the verify skill, status line and settings |
| `/muka budget 5` / `/muka budget off` | A spending cap per prompt (none by default) |
| `/muka guard on` / `/muka guard off` | Ask before shell commands delete files (off by default) |
| `/muka ping on` / `/muka ping off` | Sound, notification and phone push (on by default) |
| `/muka approved on` / `off` / `play` / `denied` | The Approved clips: each time you approve a permission prompt (or allow a delete the guard asked about), a small panel plays a meme clip picked at random, with its sound and a Mute button; when you refuse or interrupt one, a clip from the denied pool plays instead. Questions trigger it too: answering one Claude asks you plays an approved clip, dismissing it or leaving it unanswered a denied one. The panel's Menu (☰) has a 🎞 Clips button: it lists every clip in every pool, plays the one you press (switch on or off), and has a switch, a random button and a stop button. The Approved clips switch turns every pool off at once. On by default once a clip exists; `play` plays a random approved clip now, `denied` a denied one. Make a clip from a video you have with `node tools/approved-clip.mjs <video> --out media/approved/<name> [--start S --length S]` (needs ffmpeg; `--out media/denied/<name>` for the denied pool): it writes pixel frames and 10-second WAV pieces, which git does not track (`media/`) |
| `/muka clips` / `clips <pool> on` / `off` / `play <pool>` | The clip pools, each played at its own moment from `media/<pool>/<name>/` (a random clip each time): **approved** and **denied** (your answer to a prompt or question), **finished** (Main ends its turn), **failed** (a test, build or lint command Main ran fails), **shipped** (a git commit or push, or a pull request, goes through), **alert** (Muka raises an alert), **budget** (a budget step is reached), and four that are off until you switch them on: **helper** (a helper hands back its report), **question** (Claude asks you something), **sent** (you send a prompt), **start** (a chat starts). `/muka clips` lists them with their state and clip count; the Clips view in the Menu has the same switches. A pool with no clip plays nothing; make clips with `node tools/approved-clip.mjs <video> --out media/<pool>/<name>` |
| `/muka webhook <https address>` / `/muka webhook test` / `/muka webhook text on` / `/muka webhook off` | Alerts to an address you choose (an ntfy topic, a Discord or Slack webhook, any https endpoint) when a question has waited 15 seconds or a long task finishes. Off by default; an alert says only that it happened unless you turn `text` on. It has its own switch: `/muka ping off` does not stop it |
| `/muka memory on` / `/muka memory off` / `/muka memory` / `/muka memory search <words>` / `/muka memory clear` | Task memory: remembers each finished prompt's first words and the files it changed or read, per project, and gives a later prompt about the same thing one short note naming those files (off by default) |
| `/muka wakes on` / `/muka wakes off` | The wake guard: a helper that has reported is not woken again by a command, timer or monitor it left running (on by default; a message from its starter, or one of its own helpers finishing, still wakes it) |
| `/muka motion on` / `/muka motion off` | The panel's animations (on by default; also ✨ Motion on the Bridge) |
| `/muka recap` / `/muka recap yesterday` | The day's finished prompts |
| `/muka report` / `/muka report 14` | Efficiency over the last 7 (or up to 14) days, with suggestions |
| `/muka cache` / `/muka cache ttl 5` | The prompt cache: TTL, minutes left and the last turn's hit rate; set the TTL in minutes (60 by default) |
| `/muka version` | The installed version |
| `/muka update` / `/muka update now` / `/muka update undo` | Compare the installed copy with GitHub; apply what changed, after a backup; put the files back |
| `/muka audit` | Enabled plugins with no recorded use, and the most used ones (never changes your settings) |
| `/muka nudges on` / `/muka nudges off` | Tell the agent about waste as it happens (on by default) |
| `/muka models on` / `/muka models off` | Stop clear model waste for helpers (off by default) |
| `/muka rea` / `/muka rea setup` / `/muka rea doctor` | REA, Reverse Engineer Anything: status, install or update, checks |
| `/muka trim auto` / `/muka trim on` / `/muka trim off` / `/muka trim 12000` | Output trimming (auto by default); the number sets the threshold in characters (1,000 to 200,000) |
| `/muka caps` / `/muka caps hard on` / `/muka caps hard off` | The helper caps (numbers, soft or hard, this prompt's counts); hard refuses a helper over a cap |
| `/muka depth <n>` / `/muka depth off` | How deep helpers may nest below the master (2 by default; `off` is no limit) |
| `/muka context` | What filled Main's context: Muka's rules and notes, tool results by kind, the engine's total |
| `/muka handoff` | Main writes `.claude/handoff.md` so a fresh chat can continue |
| `/muka compact` | Hints Main to bring PLAN.md up to date and tell you it is a clean point for `/compact` |
| `/muka hold on` / `/muka hold off` | The verify hold: Main's finish is held once when changed code was not checked (off by default) |
| `/muka menu` | Opens the ☰ Menu tab: a button for every command |

## Smart rules

While smart is on, Muka adds the coordination rules to every new chat, the same way CLAUDE.md is read. Switching it on or off also sends the current chat a note, so the change applies from your next message. The rules (the helper, model and sub-master rules ride in the chat as a short paragraph each, with the full text in the `muka:helpers` skill, which ships with the plugin and which Claude loads before starting a helper; the verify rule is two lines pointing at the `verify` skill; the `verify` skill is installed by `/muka setup`):

- **Size every task first:** S (do it yourself, no helpers), M (at most 3 helpers, see the table below; you build), L (the team: at most 6 helpers, in waves of 3), careful mode (as L, plus your approval, tests first and the `checker`).
- **Plan first** for large tasks: a PLAN.md with the goal and limits, pieces (with what each needs first and a check that can fail) and interfaces; Claude builds piece by piece itself and hands a `builder` only a piece that can run beside its own work (at most 3 at once, 6 in all); one `reviewer` (Opus, high), no second round.
- **Helpers: which, when, how many:** a table of which helper to start for what, and how many (below). A helper starts cold and reads what it needs again, so it costs several times what doing the work yourself does; none is started where the table says none.
- **Model and effort per helper:** every Agent call names a model and an effort; the table gives the default for each case; after a real shortfall the effort is raised first, then the model; any other model only when you ask for it.
- **Sub-masters:** a helper starts its own helpers only for an L piece whose parts have their own files: at most 2, and at most two levels below the master unless you lift the limit (`/muka depth`); otherwise it does the piece itself. Reports of 150 words at every level.
- **Reports and the advisor:** reports of 150 words at most; the advisor once per large plan or when an error repeats (main session only).
- **Stop rules:** a stuck helper is steered or replaced; a budget, if you set one, is told to Claude when it is set (a ceiling, not a target), wraps up at 70% and stops at 100%.
- **Questions:** one option marked recommended; if you're away it goes ahead with it, except for deleting, spending or sending.
- **Updates while working:** one headline line per update, nothing retold from what helpers said; the detail goes in the final message, result first.
- **Problems:** what Claude or a helper cannot fix (a missing file, a failing credential or tool, a brief that contradicts the code) is said on a line starting `Muka problem:`. Muka raises it in ⚠️ Alerts with a toast, and Main's also goes to your webhook.

Each rule says what is wanted and why, without capitals for emphasis; the numbers in them are ones Muka holds in code or ones you chose (`docs/decisions/0002`).

Where Muka can see the fact a rule is about, it acts on it (`docs/decisions/0007`):

- **The plan:** Main saying `Size: L` brings the full large-task steps once; a builder started on an L task with no PLAN.md brings a note; builders and reviewers are told where the plan is, in words that hold only if their work is in it. A task sized S or M is not pointed at it, and a `/clear` forgets it.
- **Compaction:** the summary is asked to keep the plan's path, the pieces done and open and the running helpers, and Main is told after it where the plan is.
- **Helpers' work:** each finished code-writing helper brings Main a receipt (the files it changed, and whether a test, build or lint ran after the last change); two writers at work at once on one file bring a note.
- **Helper briefs:** every helper Muka briefs is told to finish its background work before it reports; reading helpers get three lines, code-writing ones the short rules.
- **Verify hold** (`/muka hold on`, off by default): Main's finish is held once per prompt when code files changed, nothing checked them since, and no helper is running.

### Which helper, when, how many

| Situation | Helper | Model, effort | How many |
|---|---|---|---|
| A change in up to 3 files with the location known; one question over fewer than 10 files; dependent steps; edits to the same file; anything that needs back-and-forth | none: do it yourself | | 0 |
| 10+ files to explore, or 2-3 independent questions | `Explore` | haiku, low | one per question, at most 3 at once |
| Web or docs research | `Explore` | haiku, low (sonnet if it must weigh sources) | 1-2 |
| Findings too long for a 150-word report (research to keep, a wide read) | `researcher`, which saves them to a file and reports the conclusion and the path (`Explore` cannot write files; `general-purpose` carries every tool and starts several times heavier) | sonnet, medium | 1-2 |
| On an L task only (on an M task Claude builds): a piece that can run beside Main's own work (its own files, interfaces fixed, nothing it needs still open, about 10+ tool calls) | `builder` | sonnet, medium | one per such piece, at most 3 at once, 6 in all |
| On an M or L task: a noisy run (full test suite, long logs) that should return a summary | `builder` as a runner | sonnet, low | 1 |
| A bug that survived two fix attempts | a fresh `builder` with a full brief | opus, high | 1 |
| The end of an L task | `reviewer` | opus, high | once |
| Only when you ask, or in careful mode | `checker` | | once |
| **Per prompt** | | | S 0, M at most 3, L at most 6 in waves of at most 3 |

A brief gives the objective, the exact files, what is already known, done-when and the output format; the report back is at most 150 words. Reuse a helper that already has the context (SendMessage) before starting a new one, and never poll a helper.

### Caps

Muka checks the numbers when a helper starts (a `fork` is exempt):

- **Per prompt**, for the helpers Main starts: S 0, M 3, L 6. A task with no size gets 3 while the size rule is on: the note asks Claude to say the size, and such a helper is never refused, even with hard caps. With the size rule off, a task with no size gets 6.
- **Running at once** under the same parent: 3 (2 when the parent is a helper).
- **A helper's own helpers** (a sub-master): 2 per prompt, finished ones counted.
- **Depth** (`/muka depth <n|off>`, 2 by default): helpers below the master. The helpers rule governs the first two caps and the sub-masters rule the depth; a rule that is off is not checked.

By default the caps are **soft**: the helper starts, and its starter hears one note per cap kind per prompt (and Alerts lists it). With `/muka caps hard on` (store key `capsHard`; 🚧 Hard caps in the Menu) the helper is refused instead, with `Muka: <which cap>. <what to do instead>.` `/muka caps` prints the numbers, whether they are hard or soft, and this prompt's counts. Hits are counted under the `helpers` and `submasters` rules (`/muka rules`).

Two more checks, under the `helpers` rule, each at most once per prompt: a **thin brief** (a code-writing helper's brief under 200 characters or with no file path or file name in it, or an `Explore` brief under 100 characters) brings `Muka: that brief is thin: ...` to whoever started it; a **long report** (a helper's answer over 8,000 characters) adds an Alerts line (`long report from builder: ~Nk tokens`) and tells Main to ask helpers for reports of at most 150 words.

Every chat gets a short core of the rules; the full large-task steps join only when a prompt looks large (long, a list of parts, or words like "refactor" or "one by one") or when Main sizes the task L, once per conversation and again after a compaction.

## Rule controller

The rules are a registry of nine separate rules. Each one can be switched on or off by itself; a rule that is off is neither sent to Claude nor checked. `/muka smart off` (🧠 Rules on the Bridge) still pauses all of them at once.

| Id | Rule | How Muka checks it |
|---|---|---|
| `size` | Size every task first (S: no helpers; M: at most 3; L: the team, at most 6; careful mode) | If Main's third tool call of a prompt comes with no "Size:" line, one note asks for it (the line is read as Main's text streams, so a size said in the same message as its tool calls counts); a helper started on a task sized S, or a fourth on one sized M, brings one note quoting the rule |
| `large` | Large tasks: plan, then build (sent with a prompt that looks large or when Main says `Size: L`; every chat gets a one-paragraph summary) | The steps are sent once; builders and reviewers are pointed at PLAN.md; a builder started on an L task with no plan brings one note per prompt |
| `helpers` | Helpers: which, when, how many (the table above, the brief, the 150-word report, the advisor, stop rules, Muka notes) | Starting a helper of a type while a finished one of that type from this prompt exists brings one note per type (continue it with SendMessage); a helper over a cap, a thin brief and a long report bring one note per prompt (see Caps); `/muka caps hard on` refuses a helper over a cap. Two writers on one file bring one note per file; a finished code-writing helper brings Main a receipt of what it changed and whether it checked it |
| `models` | Models: name `model` and `effort` on every Agent call; the defaults per case are in the helper table, on a real shortfall the effort goes up first, then the model, any other model only when you ask. | A helper started without a model is marked **DEFAULT** (amber) in the agents console, and whoever started it is told at its next step; a helper started with a model but no effort brings one note per prompt; an `Explore` started on Opus or Fable brings a note that reading runs on Haiku (the model is left alone; the model guard moves it when on); the **model check** (decision 0004): when Main sizes a task and the size clearly does not fit the chat's model (S on Opus or Fable, M on Haiku: Sonnet at medium effort fits; L on Haiku or Sonnet: Opus at high effort fits), Muka refuses Main's first tool call once, and Main ends the turn with the size, the model and effort that fit, how to switch (a new chat, not `/model`, which re-reads the whole chat at the new price) and a prompt to paste that a fresh chat can start from. It is careful: one stop per chat at most; never in a helper or in a run with no one to answer; never for a risky task going to a cheaper model (production data, payments, deleting data, security: Main says so in one line and carries on); and replying "stay" (or saying "keep this model") keeps the work here for the rest of the chat. M on Fable, one step over, brings one note per session instead |
| `submasters` | Sub-masters: a helper starts helpers only for an L piece whose parts have their own files, at most 2 and two levels deep (also the brief added to a helper that writes code) | The depth cap and a helper's own total of 2 (see Caps) |
| `verify` | Verify before done: targeted tests while working, the full suite once at the end, build, linter and app; a `reviewer` only on L tasks; a failing test is fixed in the code (a wrong test is changed openly); say what ran | A turn that changed files in the chat's folder or in any git repository and ran no test, build, lint or app check is flagged in Alerts with a toast, and your next prompt carries a note asking Claude to verify first (edits under a temp or scratchpad folder, or outside both, never count). With `/muka hold on`, Main's finish is also held once when code files (not `.md`, `.mdx`, `.txt`, `.rst`) were left unchecked |
| `context` | Context: compaction is upkeep, so keep PLAN.md current; a fresh chat for an unrelated task; big reading to a helper | At 50% full Main is told, once per climb, to finish the piece, bring PLAN.md up to date and tell you it is a clean point for `/compact` (a model cannot type it; the 70% waste nudge stays); across a compaction the plan's path and the running helpers are kept; a prompt-cache drop is also counted here (see Caching) |
| `recover` | Recover: after two failed fixes of the same problem, go back to the last good state and try another way; what cannot be fixed is said on a `Muka problem:` line | The second identical failure of a call brings this note (even with the waste nudges off); a `Muka problem:` line in Main's final message or a helper's report is raised in ⚠️ Alerts with a toast (Main's also goes to the webhook, without its words unless `/muka webhook text on`) |
| `questions` | Questions: one option marked recommended; go ahead with it when you're away, except for deleting, spending or sending | Not checked |
| `updates` | Updates while working: one headline line per update, nothing retold from helpers, the detail in the final message | A message from Main between tool calls longer than 300 characters brings one note per prompt |

Every check that fires is counted for the session and listed under ♻️ in ⚠️ Alerts.

To switch a rule: `/muka rule verify off`, `/muka rule verify on`, or `/muka rule all on|off`; or open the 🧠 **Rules** tab in the panel, which shows each rule as a row (ON/OFF and "checked: n") with a button per rule plus **All on** and **All off**. The choice is kept across chats (store key `rulesOff`), and switching tells the current chat at once in one short note. A small chat gets no more rule text than before the rules were split.

## Modes

A mode is a skill pack you switch on for the kind of work in front of you and off again when it is done. All three are off by default, the choice is kept across chats (store key `modesOn`), and they are separate from the rules: `/muka smart off` does not touch them.

| Id | Mode | Skill | What it makes Claude do |
|---|---|---|---|
| `design` | 🎨 Design | `muka:design` | Before designing, building or changing an interface: read the project's own design system first, design the states before the polish, keep motion to a small budget, look at the result in the browser or a screenshot at phone and desktop widths, and measure the number floors with the skill's `floors.js` |
| `architecture` | 🏛 Architecture | `muka:architecture` | Before deciding how a system or feature is structured: size the decision by how hard it is to undo, read what exists, state the forces, compare at least two options, say how it fails, and write a costly or one-way decision down as a record that names what enforces it |
| `analysis` | 🔎 Analysis | `muka:analysis` | Before proposing or building: analyse the need or the existing system (actors, today's flow, data, rules, requirements, open questions), with evidence, and check with the skill's `coverage.cjs` that every requirement has a criterion and every table of conditions is complete |

Switch one with `/muka mode design on` (or `/muka design on`), the Modes row on the Bridge, the Modes group in the ☰ Menu, or the checkboxes on the 🧠 Rules tab, which now lists the rules and the modes together. `/muka modes` prints the list.

While a mode is on:

- **A short note** rides the first prompt of each conversation (and again after a compaction) telling Claude to load the mode's skill before that kind of work. Switching a mode on in the middle of a chat sends the note at once; switching it off sends one line saying so, if this chat had been told it was on. The note travels with the prompt, not in the rules block, so the prompt cache is not disturbed.
- **Helpers hear it too:** every helper that writes code gets one line per active mode with its brief.
- **Design is checked:** an interface file (`.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`, `.scss`, `.sass`, `.less`, `.astro`) edited by an agent that has not loaded `muka:design` brings one note per prompt, an Alerts line, and a count in `/muka modes`.
- **Architecture keeps a decision log:** see [The decision log](#the-decision-log) below.

While a mode is off, nothing is sent, and if Claude loads the skill anyway it gets one line saying the mode is off instead of the skill's text.

The skills ship inside the plugin (`skills/design`, `skills/architecture`, `skills/analysis`), so they are there whenever Muka is enabled and need no `/muka setup`. They are plain text with no hooks and no network steps. Two carry one small script each, with no dependencies, so that a check can fail instead of being answered by reading (`docs/decisions/0003`):

- **`skills/design/floors.js`** runs inside the page through whatever browser tool the chat has. It measures the number floors (sideways overflow, text size, contrast, target size, input size on a phone, image sizes, heading order, names and labels of controls, zoom) and lists what it could not measure. It fails a page on which it found nothing to measure.
- **`skills/analysis/coverage.cjs`** runs with node on an analysis (`node coverage.cjs analysis.md`, or the text piped in). It fails on a requirement with no acceptance criterion, a criterion tied to no requirement, a quality requirement with no number, a placeholder, and a decision table with a missing outcome, two rows that disagree, or a case no row covers.

Their tests run with `node --test tools/tests/`; a full `bash tools/test-batches.sh` includes them. The page checks of `floors.js` need a real browser: `tools/tests/floors-fixture.html` has one known break of each floor and lists what the script must report.

**Where these checks come from.** They were written for Muka on 9 December 2026. The idea behind each was studied in a public project first: a detector the agent runs on its own interface ([Impeccable](https://github.com/pbakaus/impeccable), and axe-core's published rules), a two-way check between requirements and what tests them ([spec-kit](https://github.com/github/spec-kit)), conflicts and gaps found from a table of conditions (a [Kiro](https://kiro.dev/blog/deep-spec-analysis/) write-up), and a decision record that names what enforces it ([adr-kit](https://github.com/rvdbreemen/adr-kit)). Only the ideas were kept; none of their code, rules, formats or wording is used.

**Where the design skill comes from.** It was written from scratch for Muka on 30 November 2026. Before writing it, the ideas in six public design skills were studied: [Taste Skill](https://github.com/Leonxlnx/taste-skill), [Emil Kowalski's design engineering skill](https://github.com/emilkowalski/skills), [Vercel's web interface guidelines](https://github.com/vercel-labs/web-interface-guidelines), [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), [Anti UI Slop](https://github.com/uizze/uizze) and [ThinkUI](https://github.com/Dionisselami/thinkui). Ideas and plain numbers (a contrast ratio, a target size) were kept; none of their wording, hooks, scripts, data files or paid services is included. The text was compared word by word with the skill files read from those six projects (about 123,000 words): it shares no run of six or more words with any of them. That is a check for copied wording, not a legal opinion. The architecture, analysis, helpers and verify skills are Muka's own and draw on no outside skill.

### The decision log

With Architecture mode on, a decision is sized by how hard it is to undo. An easy one gets a sentence in the reply. A costly or one-way one (a data model, a migration, the host, sign-in, money, personal data) gets a record: one short markdown file in the project's own `docs/decisions` folder, named `0004-short-title.md`, with `Date`, `Status`, `Reversibility`, `Revisit when`, an optional `Revisit by` date, and an optional `Enforced by` line naming the test, lint rule or command that fails when the decision is broken (or `review only`). A project that already keeps records in `docs/adr`, `docs/adrs`, `doc/adr`, `docs/architecture/decisions`, `adr` or `decisions` keeps its folder.

Muka reads those files and never writes, renames or deletes one:

- **Which project:** the nearest folder above a touched file that holds `.git`, so it works when the chat's folder is not the project.
- **The log line:** the first time a chat reads or edits a file of a project that keeps records, Claude gets one line: how many there are, where, and which are due. Once per project per chat, and again after a compaction.
- **Due** means the record's `Revisit by` date has passed and its status is still in force. A record with no date is never reported as due; its "Revisit when" signal is listed, not judged.
- **A structural change with no record:** when a prompt changes a data-model, migration, hosting, infrastructure or build-config file, or runs a migration command or a table change, and no record of that project was read or written in this chat, the end of the turn brings a toast and an Alerts line, and the next prompt carries a short note asking for the record (or one line saying it is easy to undo). Once per file per chat.
- **What enforces a record:** a costly or one-way record in force that names nothing under `Enforced by` is listed as kept by review only, and a named file that is gone is listed as missing. With Architecture mode on, the first edit in a chat of a file a record names is held once: Claude is told which record it enforces, that adding to it is ordinary work, and that loosening it needs your yes; the same call again goes through. Both the hold and the change are listed in ⚠️ Alerts. It is a speed bump and a trail, not a lock: Muka cannot tell a tightened test from a loosened one.
- **Review:** the `reviewer` agent checks the diff against the records that cover the changed area, including whether a changed file still enforces its record, and Muka adds the records' folder to a reviewer's or checker's brief.
- **`/muka decisions`** lists the records of every project this chat has touched; `/muka decisions <folder>` lists any project's. It works with the mode off.

Not seen: a structural change made where Muka cannot see it (a setting in a host's dashboard, a tool that is neither a file edit, a shell command nor a database call), and an enforcing file rewritten or deleted by a shell command (the hold covers Edit, Write and NotebookEdit; `/muka decisions` shows a deleted one as missing). At most the 60 newest records of a folder are read, and none larger than 64 KB.

## Caching

The prompt cache keeps what a chat has already read, so a turn pays for the new text only. It lapses after a while without a request (about an hour on the long cache, five minutes on the short one), and then the next turn pays for everything again. Muka helps in four ways:

- **A stable rules block:** the `mukaRules` context block is byte-identical in every chat while the same rules are on. The sizing tune (when Claude keeps sizing too small) no longer rides in it; it goes once per conversation with the first real prompt instead.
- **The cache clock:** Muka notes when Main's last request ended. The header shows a chip, `CACHE WARM · 42m` (green; amber under 10 minutes) or `CACHE COLD` (past the TTL), and nothing before the first turn. When idle with under 5 minutes left, the pulse line says `cache expires in Nm: a pause now costs a full re-read`. `/muka cache` shows the TTL, the minutes left and the last turn's hit rate; `/muka cache ttl 5` sets the TTL in minutes (store key `cacheTtlMin`, 60 by default).
- **The drop alert:** when a turn read at least 20,000 input tokens and its cache rate fell 30 points or more below the previous turn's, Alerts shows `cache dropped NN% → MM%: <cause>`: an idle gap longer than the TTL, the model changed, the effort changed, the context was compacted, a rule or setting toggled or plugins reloaded, else unknown. It is counted under the `context` rule.
- **`/muka audit`:** every plugin you leave enabled adds tool definitions and skill names to the front of every chat. Muka counts per day (store keys `use:`, 14 days) how often each tool server (`mcp__<server>__`), plugin skill (`<plugin>:<skill>`) and agent type was used. `/muka audit` lists the enabled plugins with no recorded use, the most used ones, and how to turn one off (`claude plugin disable <name>`). It only reads your settings and never changes them. A plugin that only adds commands or hooks shows no use here.

## Saving tokens

- **Output trimming (`/muka trim auto|on|off`, auto by default):** a successful `Bash` or `PowerShell` result is trimmed by mode. **auto** trims one over 20,000 characters always, and one over the threshold (12,000; `/muka trim <chars>`) once Main's context is at 40% or more (a helper's results always use the threshold); **on** trims over the threshold at any context; **off** never. A trimmed result reaches the model as its first ~3,000 characters, every line that looks like an error (`error`, `fail`, `exception`, `warn`, `traceback`, `fatal`, `denied`, `not found`; at most 60, each clipped, deduped), its last ~3,000 characters, and one line saying how much was cut and where the full text is. A stored `true` or `false` from an older version reads as on or off. The Menu and Bridge Trim button cycles auto, on, off. The full text is saved under `~/.claude/muka-outputs/output-01.txt` to `output-30.txt` (the oldest is overwritten; the engine gives plugins no way to delete a file). Muka answers from its `tool.call` hook with `{ result }` in the tool's own output shape (`stdout`, `stderr`, ...), which the engine checks against the tool's schema. `Read`, `Grep`, `Edit`, agents and MCP tools are never trimmed, nor failed or backgrounded commands. Each trim adds an Alerts line (`trimmed Bash output: ~Nk tokens saved`), counts toward the prompt's `trimSavedTokens` in the log, and shows in `/muka report` as `Saved by Muka`.
- **Context breakdown (🧮 Context tab, `/muka context`):** a stacked bar and rows for what Muka can measure of Main's context this conversation: its rules and notes, and tool results by kind (Read, Bash/PowerShell, Grep/Glob, MCP, agents' reports, other), against the engine's own total. The rest is shown as `other (system prompt, tools, conversation)`: Muka does not see inside it. Counts are characters / 4, restart in a new chat, and reset when the context is compacted.
- **Handoff (`/muka handoff`, 📝 Handoff on the Bridge and the Menu):** a note asks Main to write a handoff (goal, done, left, decisions, files, how to verify, 300 words) to `<project>/.claude/handoff.md` and to tell you to start a new chat and say "continue from .claude/handoff.md". Muka suggests it once, in Alerts and the pulse, when Main's chat passes 4 hours of turn time or 300 steps.
- **Compact hint (`/muka compact`, 🗜 Compact hint in the Menu):** when a plan step finishes while the context is over 40%, Main is told to bring PLAN.md up to date and tell you it is a clean place to `/compact` (at most one hint every 20 minutes; off with nudges and the context rule off).
- **Cache causes and the tool list:** the engine exposes no cache-miss cause to plugins (nothing like `last_miss_cause` is in its types), so the drop alert's cause stays Muka's best guess, and `/muka cache` shows the last drop and says so; if a turn ever carries `last_miss_cause`, Muka uses it. When a tool server joins or leaves between Main's turns (read from the engine's tool list), Alerts shows `tool list changed: <server> (this can reset the cache)` and that becomes the likeliest cause of the next drop.

## The Menu

The ☰ **Menu** tab (right after the Bridge, on every surface; `/muka menu` opens it) has a button for every command, in groups:

- **Switches** (primary while on, the state in the label): Panel rules, Nudges, Model guard, Delete guard, Pings, Approved clip, Motion, Trim (cycles auto, on, off), Hard caps, Depth (cycles 2, 3, no limit), and Budget cycle (off, $2, $5, $10).
- **Modes:** Design, Architecture and Analysis, each a switch (see [Modes](#modes)).
- **Views:** Rules, Context, Report, Alerts, Changes, Activity.
- **Actions:** Wrap up all, Stop helpers, Verify, Handoff, Compact hint.
- **Info:** Status, Cache, Caps, Audit, Recap today, Recap yesterday, Rules list, Modes list. Their text prints in a result area under the buttons (with a Clear button).
- **Tools:** REA status, REA setup, REA doctor, Setup, Setup undo. REA setup and Setup undo need a second press within 10 seconds (the label reads `Press again to confirm`).
- **Updates** (the title shows the version): Check for updates. When it finds a newer copy that Muka may write, **Update to …** appears, and needs the same second press.

The Bridge's Controls also carry a ✂️ Trim toggle and its Actions a 📝 Handoff button.

## Smarter work

Muka does more than show the agents: it keeps them efficient.

- **Waste nudges:** the agent is told at once, on the result that showed it, when it reads a file again that nothing has changed, runs the same failing command a second time, takes a result of more than ~5k tokens whole, or fills its context past 70%. The big-result advice fits the tool: search or a line range for files and commands, a narrower request or a helper for connector, browser and web results; a skill's text brings none. Each one is listed under ♻️ in ⚠️ Alerts with its rough token cost.
- **Model guard (off by default):** with `/muka models on`, Muka stops only clear waste: Explore never on Opus or Fable (it runs on Haiku), and code never written on Haiku (Sonnet instead). Marked ⤵ in the Orbit.
- **Helper brief:** every helper that writes code gets a short version of the rules with its task (about 200 tokens), so it can act as a sub-master and pick models for its own helpers.
- **Report:** `/muka report` sums the last week: spend by model, by helper and by task size, the cache rate, the waste caught, the costliest prompts, and suggestions drawn from those numbers.
- **Self-tuning sizes:** Muka compares the size Claude gave each task ("Size: M") with what it really took. When Claude keeps sizing too small (or calling small tasks L), the next chat's rules say so.

## Setup

`/muka setup` installs:

- **Agents** in `~/.claude/agents`: `Explore` (Haiku, read-only), `researcher` (Sonnet; reads, searches the web and writes one findings file), `builder` (Sonnet), `reviewer` (read-only; Sonnet by default, and the rules start it on Opus at high effort at the end of an L task), `checker` (Opus, read-only, only on request). Each one names the few tools it needs (files, search and the shell; the builder also skills and helpers of its own), so a helper starts small: it carries no browser, no connectors and no list of every connector tool, which it would otherwise re-read on every step.
- **Not installed by setup: the `muka:helpers` skill.** It ships inside the plugin (`skills/helpers`), so it is there whenever Muka is enabled (a copy an older setup left in `~/.claude/skills/muka-helpers` is no longer used and can be deleted). It holds the full text of the Helpers, Models and Sub-masters rules (which helper for what, how many, model and effort per case, the brief and the 150-word report, sub-master limits, advisor, stop rules, Muka notes). Claude loads it before starting any helper; the chat itself carries only the hard numbers (S 0 / M 3 / L 6, 3 per wave) and a pointer to it, which keeps the rules every chat starts with about 35% shorter.
- **The `verify` skill** in `~/.claude/skills/verify/SKILL.md`: used before calling work done or committing. It finds the project's test, build, lint and run commands (package.json, Makefile, pyproject and the like, and the CI workflows), runs them, starts a web or desktop app and walks the changed path with the browser or computer tools (with a screenshot), never edits a test to pass, and ends with what ran and what was not checked.
- **Status line** `~/.claude/statusline.js`: model, context, cost and usage limits.
- **Settings** merged into `~/.claude/settings.json`: Sonnet as the main model, a 60-second question timeout, the advisor model, push notifications, and `"autoCompactWindow": 200000` (the conversation compacts at 200,000 tokens instead of filling a larger window; Claude Code's `autoCompactWindow` setting, 100,000 or more, capped at the model's window). `autoCompactWindow` is added only when your settings have none: yours is never replaced, and setup's result says which. Your other settings are kept; `env`, plugins and marketplaces are merged key by key, and a plugin you turned off stays off.
- **[Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)**, Google Chrome's plugin of up-to-date web best practices (HTML, CSS, browser JavaScript, accessibility, performance): its marketplace and plugin are added to the settings, and the install prompt installs it.
- **[REA, Reverse Engineer Anything](https://github.com/morluto/rea)**: tools for understanding how an app or feature works without its source code (native binaries, JavaScript and Electron apps, .NET assemblies, websites), with the evidence behind each finding. `/muka rea setup` installs or updates it for Claude Code in the background (REA's own setup, `npx rea-agents setup --client claude_code --yes`; a note says when it is done), `/muka rea` shows whether it is set up, and `/muka rea doctor` runs its checks. It needs Node.js 24.22.1 or newer (or 22.23.4+). Native-binary analysis can use Hopper, Ghidra, IDA or Kuna if you have one; JavaScript and web analysis needs none.

Earlier versions also set `CLAUDE_CODE_SUBAGENT_MODEL=haiku`, which forced every helper onto Haiku and overrode the models the master picks; setup now takes that out if it still holds that value.

Everything it replaces is copied first to `~/.claude/backups/muka-setup-<time>/`; `/muka setup undo` puts it back. Files it added new stay in place. If `settings.json` can't be read, setup changes nothing.

**When setup is out of date.** At the start of a session Muka compares the installed agents, the `verify` skill and the status line script with the ones it ships. If any differs (or is missing while others are installed), `/muka status` gains a line naming them and ⚠️ Alerts gets one line; `/muka setup` updates them. A file you edited by hand reads as out of date too, and nothing is said when setup was never run.

## The panel (desktop app)

A row of icons opens each view: 🧭 Bridge, ☰ Menu, 📜 Activity, ⚠️ Alerts, 📝 Changes, 💲 Spend, 🧮 Context, 💡 Reflect and 🧠 Rules. Every view is a picture first, drawn as a dark HUD: black-green glass with faint scanlines, a green hairline, monospace type and neon colours (the same in light and dark themes).

- **🧭 Bridge**, one card:
  - The glowing MUKA with a blinking ● LIVE (or IDLE / STUCK) chip and the verified chip, the clock and spend on the right, a cyan prompt line (`> builder :: Edit mailer.ts_`), the plan bar (the current step pulsing violet) and `PLAN 2/4 · NOW: BUILD`.
  - The Orbit as a radar: rings, a crosshair and a turning sweep, Main in the centre, every helper and sub-helper as a numbered blip in a radial tree (sparks travel along links to working helpers; ✓ / ✗ marks on finished ones; a violet ring on a helper that started its own). Beside it, gauges as label, big number and thin bar: the week (or 5h) limit, context and cache.
  - The **agents console**, `AGENTS · 2 ACTIVE · 2 DONE`: one row per helper in tree order (sub-helpers indented), its number tile in its status colour, its name, a model·effort tag (`OPUS·HI`, `HAIKU·LO`; the model alone when the spawn gave no effort), what it is doing now (▸ step) or how it ended, and its cost. Working rows get a cyan outline; past 8 helpers each row is one line.
  - The pace line and the latest steps.

  Under the card, a chip per helper ("Tap a helper to open it"), numbered and in the same order as the Orbit's bubbles: `3 🔨 builder ▸` (▸ working, ✓ done, ✗ failed, ⚠ stuck; working ones are highlighted). Tapping a chip opens that helper's **control page**: a picture of the helper (a HUD target with its icon, halo and ping while it works; name, model, status, time, steps, estimated cost, what it is doing now, a mini lane of its last 20 steps with failures in red, and the helpers it started), then a message box and quick buttons (⏸ Wrap up, ⏹ Stop, 💬 Explain, 🔬 Smaller steps, 💲 Keep cheap, ✅ Verify), then back and parent buttons, its sub-helpers and its latest steps as text. A note to a working helper rides on its next step; for a finished helper, Muka asks Main to resume it with SendMessage and pass the note on. Each press toasts. Below the chips, three rows of buttons:
  - **Controls**, toggles that are highlighted while on, each doing what its `/muka` command does: 🧠 Rules (smart), ♻️ Nudges, 🛡 Model guard, 🗑 Delete guard, 🔔 Pings, ✨ Motion, and 💲 Budget, which cycles off, $2, $5, $10, off.
  - **Modes**, one toggle per mode: 🎨 Design, 🏛 Architecture, 🔎 Analysis (see [Modes](#modes)).
  - **Actions**, each with a toast: ⏸ Wrap up all (a wrap-up note to Main and every running helper), ⏹ Stop helpers (a stop-and-report note to every running helper), ✅ Verify (asks Main to run the tests, build and linter, and look at anything visible), and 📊 Report (the last 7 days, as `/muka report` prints it, with a button back to the Bridge).
  - **Verified badge:** next to LIVE/IDLE, a green ✓ VERIFIED chip shows once tests, a build, the linter or a look at the running app followed your last file change, and an amber ⚠ UNVERIFIED chip shows while a change has not been checked. It resets with each new prompt. While idle with unverified changes, the pulse reads "⚠ changes not verified yet".
- **Muka Score** (a card under the Bridge): one number, 0 to 100, with a grade (S+ from 95, S from 90, A from 80, B from 65, else C), for how this prompt is going. Four pillars: cache use of Main's last turn (30%), reliability (30%: helpers that failed or were stopped and steps that errored, against all of them), model discipline (20%: helpers that named a model and are not an Explore on Opus or Fable) and context headroom (20%). A pillar with no reading yet is left out and the rest are weighted up to make 100%; with none, the card shows "—" and no grade.
- **📜 Activity:** a lane per agent with a dot per step (failures in red), a **Tools · this prompt** card (the ten most used tools: how many times, how many errors, who used them; red when one errored; this prompt only, the last 200 steps) and the latest steps. In the terminal the same is up to five text lines.
- **⚠️ Alerts:** tiles for failed, denied, risky, outside the project, stuck and warnings, and the latest events.
- **📝 Changes:** a bar per changed file (red outside the project), a **Files by helper** card (how many files each agent changed), ± to see its diff, and deletes.
- **💲 Spend:** spend by model against the budget, and per agent (at API prices; a Haiku request whose prompt is over 100K tokens is priced at five times the table, and a cache write kept for one hour at twice the input price, as the API bills them).
- **💡 Reflect:** the last turn as tiles, and an AI review on demand.

The pictures move: the radar sweeps, the LIVE dot and the prompt cursor blink, working helpers pulse and ping, links to them flow, Main breathes while it works, sparks travel to working helpers, and the current plan step pulses. The motion carries on smoothly when the numbers update. The ✨ Motion toggle on the Bridge (or `/muka motion off`) stops them, and a system "reduce motion" setting always keeps them still.

### On a phone

The Claude phone app gets the same cards as the desktop (the pictures scale to the screen width), including the Score. The 🎯 Steer tab stays on the phone, because the app may not offer a text box to a mod: every action also has a button (the quick notes in Steer, and Wrap up all, Stop helpers and Verify on the Bridge). The panel opens from the app's Mods sheet. Not yet checked on a real iPhone: it is tested only with the plugin test kit's phone surface.

If the phone shows the session but not Muka, run `/muka phone` from the phone. It lists the screens attached to the session, opens the panel as your own request (a panel Muka opens by itself can wait undrawn on a screen that does not place panes), and says whether it was placed.

In the terminal and editors the same views are text.

The line under the message box is Muka's **pulse**. It shows the most urgent thing when something needs you (a stuck agent, failures, the budget, a full context). Otherwise it shows who is working, the spend and the context while work runs, and a one-line recap of the last task when idle.

### Phone app

Muka also writes a read-only status file per session, `~/.claude/muka/live/<sessionId>.json` (format v1: the prompt, cost, plan, helpers, activity, tools, changes and alerts, clipped, with no diffs or file contents). The companion web app in `companion/` (see `companion/README.md`) reads it and serves a Home Screen page over Tailscale. `/muka live on|off` switches the file (on by default); off writes nothing.

## Delete guard

Off by default. With `/muka guard on`, before a `Bash` or `PowerShell` command deletes files, Muka shows what it would remove and asks **Delete them** or **Block it**. Anything but Delete them blocks it, including a question that closes on its own. It reads common delete commands (`rm`, `del`, `Remove-Item`, `git clean -f`, `find -delete` and others), including ones wrapped in `sudo`, `bash -c`, `powershell -c` or `$(...)`. It also decodes `powershell -EncodedCommand` (and `-enc`, `-e`) and reads it the same way; one it cannot decode adds an Alerts line instead. Python and Node one-liners that delete (`python -c "shutil.rmtree(...)"`, `os.remove`, `Path(...).unlink()`, `node -e "fs.rmSync(...)"` and the like) are asked about too. It cannot see deletes inside scripts or programs it runs, and it is a safety net, not a sandbox.

Apart from the delete guard, the model guard, the wake guard, pings, the webhook, setup and the notes it and you send, Muka only watches: it never changes or blocks an agent's work.

## What Muka does on your computer

Muka runs inside Claude Code as a plugin. Everything it does:

- **Network:** none by default. There are two exceptions. The first is an update check: only when you press Check for updates or Update, or type `/muka update`, git fetches `https://github.com/MulhamKassab/muka`, signed in with the token the GitHub CLI hands it (Muka never sees it). The second is the webhook, and only after you set it with `/muka webhook <https address>`: Muka then sends one short https request to that address when a question has waited 15 seconds, a long task finishes, or Main reports a problem it could not fix. The request says only "A question is waiting", "A task finished after …" or "A problem was reported". With `/muka webhook text on` it also carries the project folder's name and the first words of the question, prompt or problem, with secrets masked. `/muka webhook off` stops it. The address is kept in Claude Code's plugin store and is shown by its host name only.
- **Programs it runs:** `npx rea-agents …`, only when you type `/muka rea setup` or `/muka rea doctor`; and `git` (which runs `gh auth token`), only when you check for or apply an update, or undo one. They run in your home folder, so nothing in a project decides what runs.
- **Files it writes:** when output trimming applies (auto or on), the full text of each trimmed output to `~/.claude/muka-outputs` (100 files shared by all your chats, rotating; the text is whole, so a command that prints a secret leaves it there until its file is used again). One small status file per chat in `~/.claude/muka/live` for Muka Phone (the first 120 characters of the last prompt and the latest steps and file names, with secrets masked); `/muka live off` stops it, and old files stay until you delete them. And only during `/muka setup` and `/muka setup undo`: the helper agents in `~/.claude/agents`, the verify skill in `~/.claude/skills/verify`, `~/.claude/statusline.js`, `~/.claude/settings.json`, and backups of whatever they replace in `~/.claude/backups`. An update keeps its git folder in `~/.claude/muka/update`; `/muka update now` writes the plugin folder and a backup in `~/.claude/backups/muka-update-<time>/`. Its own state (panel views, the prompt log for `/muka recap` and `/muka report`, kept 14 days, and, while task memory is on, the last 60 remembered tasks per project) lives in Claude Code's plugin store.
- **Files it reads:** your settings during setup, `~/.claude.json` and `~/.claude/skills` for `/muka rea`, and the files the agents change (to show their diffs).
- **Model calls:** one, the 💡 Reflect review, and only when you press it.
- **What it changes in a conversation:** the rules block at the start of a chat (while smart is on), a short note per mode you switched on (and one line in place of a mode skill's text while that mode is off), short notes added after tool results (waste nudges, budget warnings, your steering notes), a short brief added to the task of a helper that writes code (three lines for a reading helper), the plan's path added to a builder's or reviewer's task, a line added to what a compaction's summary is asked to keep, a finish held once when you turn the verify hold on, one short note naming files from an earlier task while task memory is on, a skipped wake of a helper that has already reported (the wake guard, `/muka wakes off` stops it), a helper's model when you turn the model guard on, and a refused shell command when you turn the delete guard on and answer Block.
- **Notifications:** sounds, desktop notifications and phone pushes go through Claude Code's own notification features (`/muka ping off` stops them).

Is it cheaper? Unproven yet. `/muka report` measures spend by model, helper and task size from your own prompts; give it a week, and compare a week with `/muka smart off`.

## Checking a change

Two checks, both from the plugin folder:

- `bash tools/test-batches.sh` runs every test file, three at a time, and ends with one total line. Running all the files at once (`claude plugin test .`) can time out at random on a slow computer. Name files to run only those: `bash tools/test-batches.sh wakes.test.tsx`. A test that fails only with "timed out after 5000 ms" and passes when its file is run again is the computer being slow, not a fault.
- `claude plugin validate .` reads the plugin the way Claude Code will.

## License

Proprietary: all rights reserved. Nobody may use, copy, change or share Muka without written permission from Mulham Kassab. See [LICENSE](LICENSE).

Versions published under the MIT License, up to and including commit `07d0bf3` of 30 November 2026, stay under MIT, for those versions only. Everything after that commit is proprietary.
