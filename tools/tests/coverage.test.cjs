// Tests for skills/analysis/coverage.cjs. Run: node --test tools/tests/
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')
const path = require('node:path')

const SCRIPT = path.join(__dirname, '..', '..', 'skills', 'analysis', 'coverage.cjs')
const { analyse, report } = require(SCRIPT)
const kinds = r => r.problems.map(p => `${p.kind}@${p.line}`)

const GOOD = `## Functional requirements
- R1: When a member books a class, the system holds the seat for 10 minutes.
- R2: When the hold runs out, the system frees the seat.

## Quality requirements
- Q1: A booking is confirmed in under 2 seconds for 95 of 100 requests.

## Acceptance criteria
- AC1 (R1): a second member cannot book the held seat within 10 minutes.
- AC2 (R2, Q1): after 10 minutes the seat can be booked again, and the booking confirms in under 2 seconds.

| Member | Class full | Outcome |
|---|---|---|
| active | no | book |
| active | yes | wait list |
| lapsed | any | refuse |
`

test('a complete analysis passes, with its counts', () => {
  const r = analyse(GOOD)
  assert.deepEqual({ requirements: r.requirements, criteria: r.criteria, tables: r.tables, pass: r.pass, empty: r.empty }, { requirements: 3, criteria: 2, tables: 1, pass: true, empty: false })
  assert.deepEqual(r.problems, [])
  assert.equal(report(r, 'analysis.md'), 'analysis.md: 3 requirements, 2 acceptance criteria, 1 decision table\nPASS')
})

test('orphans both ways, an unknown id, a duplicate, a quality line with no number, a placeholder', () => {
  const r = analyse(
    [
      '1. **R1** When a member books, the system holds the seat.',
      '2. **R2** When the hold runs out, the system frees the seat.',
      '- R2: said twice.',
      '- Q1: Booking is fast.',
      '- Q2: The page loads in TBD seconds, under 3.',
      '- AC1 (R1, R9): the seat is held.',
      '- AC2: the page looks right.',
      '- AC3 (Q2): loads in under 3 seconds.',
    ].join('\n'),
  )
  assert.equal(r.pass, false)
  assert.deepEqual(kinds(r), ['uncovered@2', 'duplicate@3', 'no-number@4', 'uncovered@4', 'placeholder@5', 'unknown-ref@6', 'unanchored@7'])
  // A vague word with no number is a warning, not a failure.
  assert.deepEqual(r.warnings.map(w => w.text), ['Q1 says "fast" and gives no number'])
  assert.match(report(r, 'a.md'), /FAIL: 7 problems$/)
})

test('nothing numbered is not a pass', () => {
  const r = analyse('The system should be nice.\n\n- it books seats')
  assert.equal(r.empty, true)
  assert.equal(r.pass, false)
  assert.match(report(r, 'a.md'), /nothing to check/)
  // Ids inside a code fence are an example, not the analysis.
  assert.equal(analyse('```\n- R1: an example\n```').empty, true)
})

test('a decision table with a missing outcome, two rows that disagree, and a case no row covers', () => {
  const r = analyse(
    [
      '- R1: When a member books, the system answers by the table below.',
      '- AC1 (R1): each row of the table has a test.',
      '',
      '| Member | Class full | Outcome |',
      '| --- | --- | --- |',
      '| active | no | book |',
      '| active | no | refuse |',
      '| lapsed | no | ? |',
      '| any | yes | wait list |',
      '| guest | yes | refuse |',
    ].join('\n'),
  )
  assert.deepEqual(kinds(r), ['uncovered-case@4', 'conflict@7', 'gap@8', 'conflict@10'])
  assert.match(r.problems[0].text, /no row for Member = guest, Class full = no/)
  assert.match(r.problems[1].text, /lines 6 and 7 cover the same case with different outcomes \("book" and "refuse"\)/)
  // A table whose last column is not an outcome is left alone.
  assert.equal(analyse('- R1: x 1\n- AC1 (R1): y\n\n| Name | Role |\n|---|---|\n| a | b |').tables, 0)
})

test('from the command line: exit 0 on a pass, 1 on problems, 2 on nothing to check; text piped in is read', () => {
  assert.match(execFileSync('node', [SCRIPT, '-'], { input: GOOD, encoding: 'utf8' }), /PASS\s*$/)
  const bad = spawnSync('node', [SCRIPT, '-'], { input: '- R1: a rule with 1 number\n', encoding: 'utf8' })
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /PROBLEM line 1: R1 has no acceptance criterion/)
  assert.equal(spawnSync('node', [SCRIPT, '-'], { input: 'nothing here', encoding: 'utf8' }).status, 2)
  assert.equal(spawnSync('node', [SCRIPT, path.join(__dirname, 'no such file.md')], { encoding: 'utf8' }).status, 2)
  const json = JSON.parse(execFileSync('node', [SCRIPT, '-', '--json'], { input: GOOD, encoding: 'utf8' }))
  assert.equal(json.pass, true)
})

test('comparators and line breaks are not placeholders; ids are read behind a quote mark, a check box, underscores and with a dotted number', () => {
  const r = analyse(
    [
      '> R1: Lists of > 1000 rows load in pages of 50.',
      '- [ ] __R2__: An export holds one<br>row per order, in 1 file.',
      '- R3.1: A refund over 500 needs a manager.',
      '- R3.2: A refund of 500 or less needs 0 approvals.',
      '- Q1: p95 < 300 ms for lists of > 1000 rows.',
      '- AC1 (R1, __R2__, Q1): Given 1001 rows, the first page shows 50 within 300 ms.',
      '- AC2 (R3.1, R3.2): Given a refund of 501, a manager is asked.',
    ].join('\n'),
  )
  assert.deepEqual(kinds(r), [])
  assert.equal(r.pass, true)
  assert.equal(r.requirements, 5)
  // A real placeholder still fails, and so does a requirement behind a quote mark that nothing tests.
  assert.deepEqual(kinds(analyse('> R1: The limit is <limit> per day.\n- AC1 (R1): Given 3 tries, the 4th is refused.')), ['placeholder@1'])
  assert.deepEqual(kinds(analyse('> R1: Up to 3 tries a day.\n- [x] R2: A 4th try is refused.\n- AC1 (R2): Given 3 tries, the 4th is refused.')), ['uncovered@1'])
})

test('a decision table is read with a one-dash rule line and a longer Outcome heading', () => {
  const table = head => ['| Member | Seats | ' + head + ' |', '|-|-|-|', '| yes | free | book |', '| yes | full | TBD |', '| no | free | refuse |'].join('\n')
  for (const head of ['Outcome', 'Outcome (what happens)', 'Expected outcome', 'Results']) {
    const r = analyse(table(head))
    assert.equal(r.tables, 1, head)
    assert.deepEqual(kinds(r), ['uncovered-case@1', 'gap@4'], head)
    assert.equal(r.pass, false, head)
  }
  // A table about something else is left alone.
  assert.equal(analyse(table('Owner')).tables, 0)
})
