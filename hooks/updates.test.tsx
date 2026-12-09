import { expect, mock, test } from 'claude-code/testing'

import { budgetNote, helperBrief, isLongUpdate, problemLines, RULES, UPDATE_MAX, UPDATE_NOTE } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const T0 = 1_800_000_000_000
const NTFY = 'https://ntfy.sh/muka-test-topic'
const BRIEF = 'Write the mailer in src/mailer.ts and its tests in src/mailer.test.ts. Known: the queue in src/queue.ts already works. Done when the tests pass. Reply with Changed, Tested and Open issues in at most 150 words.'
const LONG = 'I looked at the mailer and the queue and here is everything I saw, line by line. '.repeat(6)

// ---------------------------------------------------------------------------
// Pure checks.

test('a long update is text over the limit in a step that goes on to call tools', () => {
  const text = 'x'.repeat(UPDATE_MAX + 1)
  expect(isLongUpdate({ answer: text, toolUses: [{}], stopReason: 'tool_use' })).toBe(true)
  expect(isLongUpdate({ answer: text, toolUses: [], stopReason: 'tool_use' })).toBe(true)
  // The final message of a turn may be as long as it needs.
  expect(isLongUpdate({ answer: text, toolUses: [], stopReason: 'end_turn' })).toBe(false)
  // A headline is fine, and so is a step with no text.
  expect(isLongUpdate({ answer: 'Reading the mailer.', toolUses: [{}], stopReason: 'tool_use' })).toBe(false)
  expect(isLongUpdate({ answer: `  ${'x'.repeat(UPDATE_MAX)}  `, toolUses: [{}] })).toBe(false)
  expect(isLongUpdate({ toolUses: [{}] })).toBe(false)
})

test('problem lines: only lines that start with "Muka problem:", cleaned, at most three', () => {
  expect(problemLines('All done.\nMuka problem: the staging key in .env.local is rejected (401)\nTests pass.')).toEqual(['the staging key in .env.local is rejected (401)'])
  expect(problemLines('- **Muka problem:** src/queue.ts is missing')).toEqual(['src/queue.ts is missing'])
  // An ordinary "Problem:" heading in an explanation is not a report, and neither is the marker mid-line or empty.
  expect(problemLines('**Problem:** the cache was stale.\nFix: clear it.')).toEqual([])
  expect(problemLines('Write a line starting `Muka problem:` when stuck.')).toEqual([])
  expect(problemLines('Muka problem:   ')).toEqual([])
  expect(problemLines(['a', 'b', 'c', 'd'].map(x => `Muka problem: ${x}`).join('\n'))).toEqual(['a', 'b', 'c'])
  expect(problemLines(`Muka problem: ${'y'.repeat(400)}`)[0]!.length).toBeLessThanOrEqual(200)
})

test('the rule texts: reasons instead of capitals, the problem line and the headline in the helper brief', () => {
  const text = (id: string) => RULES.find(r => r.id === id)!.text
  // No rule shouts.
  for (const r of RULES) expect(r.text).not.toMatch(/\b(MUST|NEVER|ALWAYS|CRITICAL|IMPORTANT)\b/)
  expect(text('size')).toContain('Muka sets the helper cap from it')
  expect(text('verify')).toContain('Fix a failing test in the code, not in the test, which would hide the bug')
  expect(text('verify')).toContain('pins behaviour you were asked to change, is changed openly')
  expect(text('context')).toContain('it is upkeep, not a reason to stop')
  expect(text('recover')).toContain('say it in one line starting `Muka problem:`')
  expect(text('updates')).toContain('each update is one line')
  expect(text('updates')).toContain('Do not paste or retell what helpers said')
  // The large-task rule says what the plan is for and when the task is done, not six numbered steps.
  expect(text('large')).not.toMatch(/^\d\. \*\*/m)
  expect(text('large')).toContain('The task is done when')
  const brief = helperBrief(1)
  expect(brief).toContain('what you cannot fix as a `Muka problem:` line')
  expect(brief).toContain('updates to one headline')
  expect(budgetNote(5)).toBe('Muka: the user set a budget of $5.00 for each task in this chat. It is a ceiling, not a target: use what the work needs, and Muka tells you at 70% and at 100%.')
})

// ---------------------------------------------------------------------------
// Through the engine.

type Sent = { url: string; body?: unknown }
const engine = (on: On, store: Record<string, unknown> = {}) => {
  const toasts: string[] = []
  const sent: Sent[] = []
  const step = { answer: '', toolUses: [] as unknown[], stopReason: 'end_turn' }
  mock.store(on, store)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on, { now: T0 })
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as unknown as { text: unknown }).text))
    return { value: undefined } as never
  })
  on('ui.notify', () => ({ value: undefined }) as never)
  on('audio.play', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  let spawned = 0
  on('agent.spawn', () => ({ model: 'claude-sonnet-5-5', agentId: `agent-${++spawned}` }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: step.answer, toolUses: step.toolUses, stopReason: step.stopReason, usage: null } as never
  })
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('fs.write', () => ({ value: undefined }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  on('http.fetch', (_, e) => {
    const c = e as unknown as { url: string; init?: { body?: unknown } }
    sent.push({ url: c.url, body: c.init?.body })
    return { value: { status: 200, ok: true, headers: {}, text: '' } } as never
  })
  return { toasts, sent, step }
}
const start = async ($: Engine) => {
  await $.session.start({ cwd: 'C:\\work\\Shop', surface: 'terminal', isInteractive: true } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
const ctxOf = (r: unknown): string[] => (r as { context?: string[] }).context ?? []
/** Main's next tool result's notes. */
const notes = async ($: Engine): Promise<string[]> => ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'a' } as never))
/** One step of Main's: this text, then tool calls (or the end of the turn). */
const say = async ($: Engine, step: { answer: string; toolUses: unknown[]; stopReason: string }, answer: string, working = true) => {
  Object.assign(step, { answer, toolUses: working ? [{ name: 'Grep' }] : [], stopReason: working ? 'tool_use' : 'end_turn' })
  for await (const chunk of $.turn.step({ turnId: 's', index: 0, model: 'claude-sonnet-5-5', messageCount: 1 } as never)) void chunk
}

test('updates: the first long message between tool calls brings one note per prompt; a headline or a final message brings none', async ($, on) => {
  const { step } = engine(on)
  await start($)
  await say($, step, 'Size: M. Reading the mailer.')
  expect(await notes($)).toEqual([])
  await say($, step, LONG)
  expect(await notes($)).toEqual([UPDATE_NOTE])
  // Once per prompt.
  await say($, step, LONG)
  expect(await notes($)).toEqual([])
  expect((await muka($, 'rules')).text).toMatch(/updates: Updates while working · checked: 1/)
  // A new prompt: the long final message is not an update.
  await $.turn.start({ turnId: 't2', text: 'next one' } as never)
  await say($, step, `Size: S. ${LONG}`, false)
  expect(await notes($)).toEqual([])
  // The rule off: a long update passes.
  await muka($, 'rule updates off')
  await $.turn.start({ turnId: 't3', text: 'another' } as never)
  await say($, step, `Size: S. ${LONG}`)
  expect(await notes($)).toEqual([])
})

test("problems: a Muka problem line in Main's final message is raised in Alerts and sent to the webhook, without its words by default", async ($, on) => {
  const { toasts, sent } = engine(on, { webhook: NTFY })
  await start($)
  await $.turn.start({ turnId: 't1', text: 'deploy the shop' } as never)
  await $.turn.complete({ answer: 'Built it.\nMuka problem: the deploy token is rejected (401), so nothing was deployed', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await new Promise(r => setTimeout(r, 0))
  expect(toasts.some(t => /Main reported a problem: the deploy token is rejected/.test(t))).toBe(true)
  expect(sent).toHaveLength(1)
  expect(sent[0]!.url).toBe(NTFY)
  expect(String(sent[0]!.body)).toMatch(/^A problem was reported/)
  expect(String(sent[0]!.body)).not.toMatch(/token|Shop/)
  expect((await muka($, 'rules')).text).toMatch(/recover: Recover · checked: 1/)

  // An answer with no such line, and a stopped turn, raise nothing.
  await $.turn.start({ turnId: 't2', text: 'next' } as never)
  await $.turn.complete({ answer: '**Problem:** the cache was stale. Fixed.', durationMs: 1000, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  await $.turn.start({ turnId: 't3', text: 'next' } as never)
  await $.turn.complete({ answer: 'Muka problem: half a thought', durationMs: 1000, isAborted: true, turnId: 't3', reason: 'aborted' } as never)
  await new Promise(r => setTimeout(r, 0))
  expect(sent).toHaveLength(1)
  expect(toasts.filter(t => /reported a problem/.test(t))).toHaveLength(1)
})

test("problems: a helper's report line is raised in Alerts and not sent to the webhook; the rule off raises nothing", async ($, on) => {
  const { toasts, sent } = engine(on, { webhook: NTFY })
  await start($)
  const made = (await $.agent.spawn({ subagentType: 'builder', description: 'mailer', prompt: BRIEF, model: 'sonnet', effort: 'medium' } as never)) as { agentId?: string }
  await $.turn.complete({ answer: 'Changed: nothing.\nMuka problem: src/queue.ts does not exist', durationMs: 10, isAborted: false, turnId: 'h1', reason: 'answer', agentId: made.agentId } as never)
  await new Promise(r => setTimeout(r, 0))
  expect(toasts.some(t => /builder reported a problem: src\/queue\.ts does not exist/.test(t))).toBe(true)
  expect(sent).toEqual([])

  await muka($, 'rule recover off')
  await $.turn.start({ turnId: 't2', text: 'next' } as never)
  await $.turn.complete({ answer: 'Muka problem: the key is rejected', durationMs: 1000, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  await new Promise(r => setTimeout(r, 0))
  expect(toasts.filter(t => /reported a problem/.test(t))).toHaveLength(1)
  expect(sent).toEqual([])
})

test('a budget the user set is told to Main once, and again when it changes; none set, nothing is said', async ($, on) => {
  engine(on, { budget: 5 })
  await start($)
  expect(ctxOf(await $.prompt.submit({ text: 'fix the header' } as never))).toContain(budgetNote(5))
  expect(ctxOf(await $.prompt.submit({ text: 'and the footer' } as never))).not.toContain(budgetNote(5))
  // A notice that is not the user's prompt does not use the one send up.
  await muka($, 'budget 10')
  expect(ctxOf(await $.prompt.submit({ text: '<task-notification>done</task-notification>' } as never))).toEqual([])
  expect(ctxOf(await $.prompt.submit({ text: 'now the menu' } as never))).toContain(budgetNote(10))
  // Off, then on again at the same amount: told again.
  await muka($, 'budget off')
  expect(ctxOf(await $.prompt.submit({ text: 'one more' } as never)).some(t => /budget of/.test(t))).toBe(false)
  await muka($, 'budget 10')
  expect(ctxOf(await $.prompt.submit({ text: 'last one' } as never))).toContain(budgetNote(10))
  // A compaction may have dropped the note: told again.
  await $.session.measure({ context: { tokens: 120_000, window: 200_000, percent: 60 }, rateLimits: [], changed: ['context'] } as never)
  await $.session.measure({ context: { tokens: 40_000, window: 200_000, percent: 20 }, rateLimits: [], changed: ['context'] } as never)
  expect(ctxOf(await $.prompt.submit({ text: 'after the compaction' } as never))).toContain(budgetNote(10))
})

test('no budget set: no budget note', async ($, on) => {
  engine(on)
  await start($)
  expect(ctxOf(await $.prompt.submit({ text: 'fix the header' } as never)).some(t => /budget/.test(t))).toBe(false)
})
