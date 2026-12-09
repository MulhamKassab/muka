#!/usr/bin/env node
// Coverage check for an analysis written with Muka's analysis skill. Read-only.
//
//   node coverage.cjs <analysis.md>      (or pipe the text in: node coverage.cjs -)
//   node coverage.cjs <analysis.md> --json
//
// It reads three kinds of line, each starting with its id:
//   R1, R2 ...   functional requirements
//   Q1, Q2 ...   quality requirements
//   AC1, AC2 ... acceptance criteria, naming the ids they check: "AC1 (R1, Q2): ..."
// and any table whose last column is headed Outcome (or Result): a decision table.
//
// Problems (exit 1): a requirement no criterion checks, a criterion tied to nothing
// or to an id that does not exist, an id used twice, a quality requirement with no
// number, a placeholder, and in a decision table a missing outcome, two rows that
// overlap with different outcomes, or a combination no row covers.
// Warnings (exit 0): a vague word in a line with no number.
// Exit 2: nothing to check, or the file could not be read.

'use strict'

const ID_AT_START = /^\s*(?:>\s*)*(?:\|\s*)?(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?(?:\*\*|__|`)?\s*((?:AC|R|Q)\d+(?:\.\d+)*)(?![A-Za-z0-9])/
const REF = /(?<![A-Za-z0-9])[RQ]\d+(?:\.\d+)*(?![A-Za-z0-9])/g
// A placeholder in angle brackets starts with a letter: "p95 < 300 ms for > 1000 rows" and <br> are not one.
const PLACEHOLDER = /\b(?:TBD|TBC|TODO|FIXME)\b|\?\?\?|<(?!\/?(?:br|b|i|em|strong|code|sub|sup|kbd|u|s|span|a|p|li|ul|ol|td|tr|th)\b)[A-Za-z][^<>\n]{0,39}>|\[\s*\.\.\.\s*\]/
const VAGUE =
  /\b(?:fast|quick|quickly|slow|easy|easily|simple|simply|intuitive|user[- ]friendly|appropriate|appropriately|reasonable|reasonably|adequate|sufficient|efficient|efficiently|robust|scalable|flexible|seamless|smooth|soon|timely|promptly|many|few|several|large|minimal|optimal|as needed|if possible|when necessary|and so on|etc)\b/i
const WILD = /^(?:|-|—|\*|any|n\/a)$/i
const NO_OUTCOME = /^(?:|-|—|\?+|tbd|tbc|todo)$/i
const OUTCOME_HEAD = /^(?:(?:expected|required)\s+)?(?:outcome|result|then)s?(?:\s*\(.*\))?$/i
const MAX_COMBOS = 256

const cellsOf = line =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(c => c.replace(/\*\*|__|`/g, '').trim())

const isRule = line => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && (line.includes('|') || /-{3,}/.test(line))

/** Every decision table in the text: its line, its condition headers and its rows. */
const tablesOf = lines => {
  const tables = []
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].includes('|') || !isRule(lines[i + 1])) continue
    const head = cellsOf(lines[i])
    if (head.length < 2 || !OUTCOME_HEAD.test(head[head.length - 1])) continue
    const rows = []
    let j = i + 2
    for (; j < lines.length && lines[j].includes('|') && lines[j].trim() !== ''; j++) {
      const cells = cellsOf(lines[j])
      while (cells.length < head.length) cells.push('')
      rows.push({ line: j + 1, when: cells.slice(0, head.length - 1), outcome: cells[head.length - 1] })
    }
    tables.push({ line: i + 1, conditions: head.slice(0, -1), rows })
    i = j - 1
  }
  return tables
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase()
const overlap = (a, b) => a.every((v, k) => WILD.test(v) || WILD.test(b[k]) || same(v, b[k]))

const checkTable = (t, problems) => {
  const at = `decision table at line ${t.line}`
  for (const r of t.rows) if (NO_OUTCOME.test(r.outcome)) problems.push({ kind: 'gap', line: r.line, text: `${at}: no outcome for ${describe(t, r.when)}` })
  const filled = t.rows.filter(r => !NO_OUTCOME.test(r.outcome))
  for (let a = 0; a < filled.length; a++)
    for (let b = a + 1; b < filled.length; b++)
      if (overlap(filled[a].when, filled[b].when) && !same(filled[a].outcome, filled[b].outcome))
        problems.push({ kind: 'conflict', line: filled[b].line, text: `${at}: lines ${filled[a].line} and ${filled[b].line} cover the same case with different outcomes ("${filled[a].outcome}" and "${filled[b].outcome}")` })
  // Every combination of the values the table itself uses should have a row.
  const values = t.conditions.map((_, k) => [...new Map(t.rows.map(r => r.when[k]).filter(v => !WILD.test(v)).map(v => [v.toLowerCase(), v])).values()])
  if (values.some(v => v.length === 0)) return
  const total = values.reduce((n, v) => n * v.length, 1)
  if (total > MAX_COMBOS) {
    problems.push({ kind: 'too-large', line: t.line, text: `${at}: ${total} combinations is more than this check walks (${MAX_COMBOS}); split the table` })
    return
  }
  const missing = []
  const walk = (k, combo) => {
    if (k === values.length) {
      if (!t.rows.some(r => overlap(r.when, combo))) missing.push(combo)
      return
    }
    for (const v of values[k]) walk(k + 1, [...combo, v])
  }
  walk(0, [])
  for (const combo of missing.slice(0, 8)) problems.push({ kind: 'uncovered-case', line: t.line, text: `${at}: no row for ${describe(t, combo)}` })
  if (missing.length > 8) problems.push({ kind: 'uncovered-case', line: t.line, text: `${at}: and ${missing.length - 8} more combinations with no row` })
}

const describe = (t, when) => t.conditions.map((c, k) => `${c} = ${WILD.test(when[k]) ? 'any' : when[k]}`).join(', ')

/** The whole check over the text of an analysis. Pure: no file is read here. */
const analyse = text => {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
  const requirements = new Map()
  const criteria = []
  const problems = []
  const warnings = []
  let fenced = false
  lines.forEach((raw, i) => {
    if (/^\s*(```|~~~)/.test(raw)) fenced = !fenced
    if (fenced) return
    const id = ID_AT_START.exec(raw)?.[1]
    if (!id) return
    const body = raw.slice(raw.indexOf(id) + id.length)
    const line = i + 1
    if (id.startsWith('AC')) {
      if (criteria.some(c => c.id === id)) problems.push({ kind: 'duplicate', line, text: `${id} is used twice` })
      criteria.push({ id, line, refs: [...new Set(body.match(REF) ?? [])] })
    } else {
      if (requirements.has(id)) problems.push({ kind: 'duplicate', line, text: `${id} is used twice (first at line ${requirements.get(id).line})` })
      else requirements.set(id, { id, line })
      if (id.startsWith('Q') && !/\d/.test(body.replace(REF, ''))) problems.push({ kind: 'no-number', line, text: `${id} is a quality requirement with no number: give one, or an assumption with a proposed number` })
    }
    const plain = body.replace(REF, '').replace(/\bAC\d+(?:\.\d+)*\b/g, '')
    const placeholder = PLACEHOLDER.exec(plain)?.[0]
    if (placeholder) problems.push({ kind: 'placeholder', line, text: `${id} still holds a placeholder (${placeholder})` })
    const vague = VAGUE.exec(plain)?.[0]
    if (vague && !/\d/.test(plain)) warnings.push({ kind: 'vague', line, text: `${id} says "${vague}" and gives no number` })
  })

  const cited = new Set(criteria.flatMap(c => c.refs))
  for (const r of requirements.values()) if (!cited.has(r.id)) problems.push({ kind: 'uncovered', line: r.line, text: `${r.id} has no acceptance criterion` })
  for (const c of criteria) {
    if (c.refs.length === 0) problems.push({ kind: 'unanchored', line: c.line, text: `${c.id} names no requirement: write the ids it checks, as in "${c.id} (R1): ..."` })
    for (const ref of c.refs) if (!requirements.has(ref)) problems.push({ kind: 'unknown-ref', line: c.line, text: `${c.id} names ${ref}, which is not defined` })
  }

  const tables = tablesOf(lines)
  for (const t of tables) checkTable(t, problems)

  const empty = requirements.size === 0 && tables.length === 0
  problems.sort((a, b) => a.line - b.line)
  return {
    requirements: requirements.size,
    criteria: criteria.length,
    tables: tables.length,
    empty,
    pass: !empty && problems.length === 0,
    problems,
    warnings,
  }
}

const report = (r, name) => {
  if (r.empty) return `${name}: nothing to check. Number the requirements R1, R2 (quality: Q1, Q2) and the acceptance criteria AC1 (R1): ..., each id at the start of its line.`
  const out = [`${name}: ${r.requirements} requirements, ${r.criteria} acceptance criteria, ${r.tables} decision ${r.tables === 1 ? 'table' : 'tables'}`]
  for (const p of r.problems) out.push(`  PROBLEM line ${p.line}: ${p.text}`)
  for (const w of r.warnings) out.push(`  warning line ${w.line}: ${w.text}`)
  out.push(r.pass ? `PASS${r.warnings.length > 0 ? ` with ${r.warnings.length} ${r.warnings.length === 1 ? 'warning' : 'warnings'}` : ''}` : `FAIL: ${r.problems.length} ${r.problems.length === 1 ? 'problem' : 'problems'}`)
  return out.join('\n')
}

module.exports = { analyse, report }

if (require.main === module) {
  const fs = require('fs')
  const args = process.argv.slice(2)
  const file = args.find(a => !a.startsWith('--'))
  let text
  try {
    text = fs.readFileSync(!file || file === '-' ? 0 : file, 'utf8')
  } catch (e) {
    console.error(`coverage: cannot read ${file ?? 'the piped text'}: ${e.message}`)
    process.exit(2)
  }
  const result = analyse(text)
  console.log(args.includes('--json') ? JSON.stringify(result, null, 1) : report(result, !file || file === '-' ? 'piped text' : file))
  process.exit(result.empty ? 2 : result.pass ? 0 : 1)
}
