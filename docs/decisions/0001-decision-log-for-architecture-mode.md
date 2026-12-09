# 0001: A decision log that Muka reads, for Architecture mode

- Date: 2026-12-07
- Status: accepted
- Reversibility: costly
- Enforced by: `hooks/decisions.test.tsx`
- Revisit when: a project's own record format is not read correctly, or the missing-record note fires on work that needed no record more than once a week
- Revisit by: 2027-03-01

## Context

Architecture mode told the model to write a decision down, but nothing read the result: a later chat did not know a decision existed, a structural change with no record went unnoticed, and a review did not compare the work with what was decided. The owner's chats open in an empty folder and work on apps elsewhere, so the chat's folder does not say which project is being changed.

## Options

1. **Keep it in the skill's text only.** No code. Nothing checks that a record exists or is read again.
2. **Muka's own store** (a list per project in the plugin's store). Easy to read, but the records are invisible to git, to other tools and to a person reading the project.
3. **Markdown files in the project, read by Muka** (picked). One file per decision in the project's own docs. Muka only reads them.

## Decision

- **Place:** one file per decision in `docs/decisions/NNNN-short-title.md`. A project that already keeps records in `docs/adr`, `docs/adrs`, `doc/adr`, `docs/architecture/decisions`, `adr` or `decisions` keeps its folder; Muka reads the first of these that exists.
- **Format:** a `# NNNN: Title` heading, then lines `Date`, `Status`, `Reversibility` (costly or one-way), `Revisit when`, and an optional `Revisit by: YYYY-MM-DD`, then Context / Decision / Consequences. The reader also accepts a heading followed by its value (`## Status` then `Accepted`), and lists a file it cannot read by its name.
- **Owner of the data:** the project's repository. Muka never writes, renames or deletes a record; the model writes them through the skill.
- **Which project:** the nearest folder above a touched file that holds `.git`, cached per folder. The chat's folder is used only when it is itself inside a repository.
- **Due:** only a record with a `Revisit by` date that has passed, and a status that is still in force. A "Revisit when" signal in words is listed, never judged.
- **The log note:** with Architecture mode on, once per project per chat (again after a compaction): how many records, where, and which are due.
- **The missing-record note:** a schema, migration, hosting, infrastructure or build-config file changed (or a migration command or a table change ran) in a prompt, in a project whose records were neither read nor written in this chat: an alert at the end of the turn and a note on the next prompt, once per file per chat.
- **Review:** the reviewer agent checks the diff against the records that cover the changed area; Muka adds the records' folder to a reviewer's brief.
- **Not built:** the mode's existing file check (`files` on a mode, the "checked: N" count) is left as it is; an immediate "load the skill" note on a structural file was considered and left out.

## Consequences

- Easier: a new chat knows what was decided; a review can name the record a change breaks; the log travels with the repository.
- Harder: the reader must stay tolerant of other formats; a format change means old records still have to be read.
- Not covered: a structural change made by a tool Muka does not see as a file change, a migration command or a table change (for example a setting changed in a host's dashboard).
- Undo: `/muka mode architecture off` stops every note. Removing the feature leaves the record files in the projects, which are plain markdown.
