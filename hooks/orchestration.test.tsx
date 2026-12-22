// The orchestration rules held in code (docs/decisions/0007): each rests on something Muka sees.
import { expect, mock, test } from 'claude-code/testing'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

type Seen = { toasts: string[]; prompts: string[]; instructions: (string | undefined)[] }

/** A faked engine; `repos` are the folders that hold .git. */
const engine = (on: On, opts: { store?: Record<string, unknown>; repos?: string[] } = {}): Seen => {
  const seen: Seen = { toasts: [], prompts: [], instructions: [] }
  mock.store(on, opts.store ?? {})
  mock.env(on, {})
  mock.clock(on)
  let spawned = 0
  const repos = new Set((opts.repos ?? []).map(r => `${r}/.git`.toLowerCase()))
  on('fs.exists', (_, e) => ({ value: repos.has(String((e as unknown as { path: string }).path).replace(/\\/g, '/').toLowerCase()) }) as never)
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_, e) => {
    seen.toasts.push(String((e as unknown as { text: string }).text))
    return { value: undefined } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  on('agent.spawn', (_, e) => {
    seen.prompts.push(e.prompt)
    return { model: 'claude-sonnet-5-5', agentId: `agent-${++spawned}` }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('session.compact', (_, e) => {
    seen.instructions.push(e.instructions)
    return { messages: e.messages }
  })
  on('classic.Stop', () => ({}) as never)
  on('session.end', () => ({ sessionId: 's1' }) as never)
  // The tool's answer: a failure for a command that says "fail".
  on('tool.call', (_, e) =>
    (String((e as unknown as { command?: string }).command ?? '').includes('fail') ? { isError: true, result: 'boom', text: 'boom' } : { result: {}, text: 'ok' }) as never,
  )
  return seen
}

const start = async ($: Engine, cwd = 'C:\\work') => {
  await $.session.start({ cwd, surface: 'terminal', isInteractive: true } as never)
  await $.turn.start({ turnId: 't1', text: 'do the thing' } as never)
}

const call = async ($: Engine, args: Record<string, unknown>): Promise<string[]> => ((await $.tool.call(args as never)) as { context?: string[] }).context ?? []
const edit = ($: Engine, file: string, agentId?: string) => call($, { tool: 'Edit', file_path: file, old_string: 'a', new_string: 'b', ...(agentId ? { agentId } : {}) })
const finish = ($: Engine, turnId = 't1') => $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId, reason: 'answer' } as never)
const spawn = ($: Engine, subagentType: string, description = 'piece') =>
  $.agent.spawn({ subagentType, description, prompt: BRIEF, model: 'sonnet', effort: 'medium' } as never)
const BRIEF = 'Write the mailer in src/mailer.ts and its tests in src/mailer.test.ts. Known: the queue in src/queue.ts already works. Done when the tests pass. Reply with Changed, Tested and Open issues in at most 150 words.'

const FLAG = '♻️ Main finished without verifying its changes'

test('O0: a file in a git repository counts as a change to verify, though the chat started elsewhere', async ($, on) => {
  const seen = engine(on, { repos: ['C:/Users/me/proj'] })
  await start($, 'C:\\Users\\me\\empty')
  await edit($, 'C:\\Users\\me\\notes\\a.ts')
  await finish($)
  expect(seen.toasts).not.toContain(FLAG)
  await $.turn.start({ turnId: 't2', text: 'now the project' } as never)
  await edit($, 'C:\\Users\\me\\proj\\src\\a.ts')
  await finish($, 't2')
  expect(seen.toasts).toContain(FLAG)
})

/** Main's step says `answer`: how the plugin learns a task's size. */
const say = async ($: Engine) => {
  for await (const chunk of $.turn.step({ turnId: 's', index: 0, model: 'claude-opus-5-5', messageCount: 1 } as never)) void chunk
}
const stepEngine = (on: On, sizes: string[] = []) =>
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: `Size: ${sizes.shift() ?? 'L'}`, toolUses: [], stopReason: 'end_turn', usage: null } as never
  })

const hasSteps = (ctx: string[]) => ctx.some(c => c.includes('## Large tasks: plan, then build'))

test('O1: Main sizing a task L brings the full steps once, on its next tool result', async ($, on) => {
  engine(on)
  stepEngine(on)
  await start($)
  await say($)
  expect(hasSteps(await call($, { tool: 'Grep', pattern: 'a' }))).toBe(true)
  // Once per conversation, and a large prompt after it brings no second copy.
  await $.turn.start({ turnId: 't2', text: 'again' } as never)
  await say($)
  expect(hasSteps(await call($, { tool: 'Grep', pattern: 'b' }))).toBe(false)
  const big = (await $.prompt.submit({ text: 'refactor the whole project' } as never)) as { context?: string[] }
  expect(hasSteps(big.context ?? [])).toBe(false)
})

const PLAN = 'C:/tmp/s/scratchpad/PLAN.md'
const writePlan = ($: Engine) => call($, { tool: 'Write', file_path: PLAN, content: '# Plan\n' })
const compact = ($: Engine, extra: Record<string, unknown> = {}) =>
  $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hello', toolUses: [] }], instructions: 'keep the names', ...extra } as never)
const measure = ($: Engine, percent: number) =>
  $.session.measure({ context: { tokens: percent * 2000, window: 200_000, percent }, rateLimits: [], changed: ['context'] } as never)
const compacted = (ctx: string[]) => ctx.filter(c => c.startsWith('Muka: the context was compacted.'))
const noPlan = (ctx: string[]) => ctx.filter(c => c.includes('Muka has seen no PLAN.md written for a large task'))

test('O2: a compaction is asked to keep the plan and the running helpers, and Main is told once where the plan is', async ($, on) => {
  const seen = engine(on)
  await start($)
  await writePlan($)
  await spawn($, 'builder', 'the mailer')
  await measure($, 45)
  await compact($)
  expect(seen.instructions[0]!.startsWith('keep the names\n\n')).toBe(true)
  expect(seen.instructions[0]).toContain(PLAN)
  expect(seen.instructions[0]).toContain('builder ("the mailer")')
  // The drop the next reading shows is the same compaction.
  await measure($, 10)
  const told = compacted(await call($, { tool: 'Grep', pattern: 'a' }))
  expect(told).toHaveLength(1)
  expect(told[0]).toContain(PLAN)
  expect(told[0]).toContain('Still running: builder ("the mailer")')
  // A compaction only the context percent shows is told too.
  await measure($, 60)
  await measure($, 15)
  expect(compacted(await call($, { tool: 'Grep', pattern: 'b' }))).toHaveLength(1)
})

test('O2: a helper\'s own compaction is left alone', async ($, on) => {
  const seen = engine(on)
  await start($)
  await writePlan($)
  await compact($, { agentId: 'agent-1' })
  expect(seen.instructions[0]).toBe('keep the names')
  expect(compacted(await call($, { tool: 'Grep', pattern: 'a' }))).toEqual([])
})

test('a PLAN.md written on a task sized M is not taken as the plan', async ($, on) => {
  const seen = engine(on)
  stepEngine(on, ['M'])
  await start($)
  await say($)
  await writePlan($)
  await spawn($, 'builder')
  expect(seen.prompts[0]).not.toContain('PLAN.md')
})

test('a task sized S is not pointed at the plan, and the large task that goes on after it still is', async ($, on) => {
  const seen = engine(on)
  stepEngine(on, ['L', 'S', 'L'])
  await start($)
  await say($)
  await writePlan($)
  await spawn($, 'builder')
  expect(seen.prompts[0]).toContain(PLAN)
  await $.turn.start({ turnId: 't2', text: 'a small thing' } as never)
  await say($)
  await spawn($, 'builder')
  expect(seen.prompts[1]).not.toContain('PLAN.md')
  // Back on the large task: the plan is still known, and nothing says there is none.
  await $.turn.start({ turnId: 't3', text: 'go on with the plan' } as never)
  await say($)
  await spawn($, 'builder')
  expect(seen.prompts[2]).toContain(PLAN)
  expect(noPlan(await call($, { tool: 'Grep', pattern: 'a' }))).toEqual([])
})

test('a compaction note still waiting loses the plan when the next task is sized S', async ($, on) => {
  engine(on)
  stepEngine(on, ['L', 'S'])
  await start($)
  await say($)
  await writePlan($)
  await call($, { tool: 'Grep', pattern: 'flush' })
  await compact($)
  await $.turn.start({ turnId: 't2', text: 'a small thing' } as never)
  await say($)
  const ctx = await call($, { tool: 'Grep', pattern: 'a' })
  expect(ctx.some(c => c.includes(PLAN))).toBe(false)
  expect(compacted(ctx)).toEqual([])
})

test('a /clear forgets the plan, and the empty context after it is not taken for a compaction', async ($, on) => {
  const seen = engine(on)
  stepEngine(on, ['L', 'L'])
  await start($)
  await say($)
  await writePlan($)
  await measure($, 60)
  await call($, { tool: 'Grep', pattern: 'flush' })
  await $.session.end({ reason: 'clear' } as never)
  await $.turn.start({ turnId: 't2', text: 'a new large task' } as never)
  await measure($, 5)
  await say($)
  await spawn($, 'builder')
  const ctx = await call($, { tool: 'Grep', pattern: 'a' })
  expect(compacted(ctx)).toEqual([])
  expect(ctx.some(c => c.includes(PLAN))).toBe(false)
  expect(seen.prompts[0]).not.toContain('PLAN.md')
  expect(noPlan(ctx)).toHaveLength(1)
  // Any other end of a session leaves the plan alone.
  await writePlan($)
  await $.session.end({ reason: 'other' } as never)
  await spawn($, 'builder')
  expect(seen.prompts[1]).toContain(PLAN)
})

test('O3: a builder is pointed at its piece in the plan, a reviewer at the Done-when lines, an Explore at neither', async ($, on) => {
  const seen = engine(on)
  await start($)
  await spawn($, 'builder')
  expect(seen.prompts[0]).not.toContain('PLAN.md')
  await writePlan($)
  await spawn($, 'builder')
  await spawn($, 'reviewer')
  await spawn($, 'Explore')
  // Muka cannot tell a new large task from the same one continued, so both lines say "if".
  expect(seen.prompts[1]).toContain(`Main's plan is at ${PLAN}. If your piece is in it, its Goal, May touch, Must not touch and Done when are there`)
  expect(seen.prompts[2]).toContain(`Main's plan is at ${PLAN}: if this work is in it, review it against each piece's Done-when lines there.`)
  expect(seen.prompts[3]).not.toContain('PLAN.md')
})

test('O4: every helper is told to finish its background work before it reports; reading helpers get a short brief', async ($, on) => {
  const seen = engine(on)
  await start($)
  const readers = ['Explore', 'researcher', 'reviewer', 'checker', 'Plan']
  for (const type of ['builder', ...readers]) await spawn($, type)
  for (const prompt of seen.prompts) expect(prompt).toContain('wait for or stop every background command, timer and monitor you started')
  expect(seen.prompts[0]).toContain('You are a sub-master')
  for (const prompt of seen.prompts.slice(1)) {
    expect(prompt).not.toContain('You are a sub-master')
    expect(prompt).toContain('`Muka problem:`')
    expect(prompt.slice(BRIEF.length).trim().split('\n')).toHaveLength(3)
  }
})

test('O8: a builder on a task sized L with no plan brings one note per prompt', async ($, on) => {
  engine(on)
  stepEngine(on)
  await start($)
  await say($)
  await spawn($, 'Explore')
  expect(noPlan(await call($, { tool: 'Grep', pattern: 'a' }))).toEqual([])
  await spawn($, 'builder')
  await spawn($, 'builder')
  expect(noPlan(await call($, { tool: 'Grep', pattern: 'b' }))).toHaveLength(1)
  await $.turn.start({ turnId: 't2', text: 'planned now' } as never)
  await say($)
  await writePlan($)
  await spawn($, 'builder')
  expect(noPlan(await call($, { tool: 'Grep', pattern: 'c' }))).toEqual([])
})

const writers = (ctx: string[]) => ctx.filter(c => c.includes('Two writers on one file'))
const stopHelper = ($: Engine, agentId: string) => $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: agentId, reason: 'answer', agentId } as never)

test('O5: two helpers on one file is said once; Main fitting a finished helper\'s file is not', async ($, on) => {
  engine(on)
  await start($)
  await spawn($, 'builder', 'first')
  await spawn($, 'builder', 'second')
  await edit($, 'C:\\work\\a.ts', 'agent-1')
  await edit($, 'C:\\work\\a.ts', 'agent-1')
  await edit($, 'C:\\work\\a.ts', 'agent-2')
  await edit($, 'C:\\work\\a.ts', 'agent-2')
  const told = writers(await call($, { tool: 'Grep', pattern: 'a' }))
  expect(told).toHaveLength(1)
  expect(told[0]).toContain('two helpers at work at once changed a.ts')
  // Main changes a file a running helper changed.
  await edit($, 'C:\\work\\b.ts', 'agent-1')
  await edit($, 'C:\\work\\b.ts')
  const mine = writers(await call($, { tool: 'Grep', pattern: 'b' }))
  expect(mine).toHaveLength(1)
  expect(mine[0]).toContain('still running')
  // Finished: fitting its work is normal.
  await edit($, 'C:\\work\\c.ts', 'agent-2')
  await stopHelper($, 'agent-2')
  await edit($, 'C:\\work\\c.ts')
  expect(writers(await call($, { tool: 'Grep', pattern: 'c' }))).toEqual([])
})

/** Waits for the clock's next millisecond, so that two times in a row differ. */
const tick = () => {
  const t = Date.now()
  while (Date.now() === t) void 0
}

test('O5: a helper that changes a file after another has finished is not two writers; one that overlapped it is', async ($, on) => {
  engine(on)
  await start($)
  // A fix after a review: the first builder is done before the second starts.
  await spawn($, 'builder', 'first')
  await edit($, 'C:\\work\\a.ts', 'agent-1')
  await stopHelper($, 'agent-1')
  tick()
  await spawn($, 'builder', 'the fix')
  await edit($, 'C:\\work\\a.ts', 'agent-2')
  expect(writers(await call($, { tool: 'Grep', pattern: 'a' }))).toEqual([])
  // Two at work at once: the third finishes while the second is still going, which then changes its file.
  await spawn($, 'builder', 'beside it')
  await edit($, 'C:\\work\\b.ts', 'agent-3')
  tick()
  await stopHelper($, 'agent-3')
  await edit($, 'C:\\work\\b.ts', 'agent-2')
  const told = writers(await call($, { tool: 'Grep', pattern: 'b' }))
  expect(told).toHaveLength(1)
  expect(told[0]).toContain('two helpers at work at once changed b.ts')
})

const receipts = (ctx: string[]) => ctx.filter(c => c.includes('finished having changed'))

test('O6: a finished helper brings a receipt of what it changed and whether it checked it', async ($, on) => {
  engine(on)
  await start($)
  await spawn($, 'builder', 'the mailer')
  await edit($, 'C:\\work\\a.ts', 'agent-1')
  await call($, { tool: 'Bash', command: 'npm test', agentId: 'agent-1' })
  await edit($, 'C:\\work\\b.ts', 'agent-1')
  await stopHelper($, 'agent-1')
  const [first] = receipts(await call($, { tool: 'Grep', pattern: 'a' }))
  expect(first).toContain('builder ("the mailer") finished having changed 2 files (a.ts, b.ts); no test, build or lint ran after its last change.')
  await spawn($, 'builder', 'checked')
  await edit($, 'C:\\work\\c.ts', 'agent-2')
  await call($, { tool: 'Bash', command: 'npm test', agentId: 'agent-2' })
  await stopHelper($, 'agent-2')
  expect(receipts(await call($, { tool: 'Grep', pattern: 'b' }))[0]).toContain('`npm test` ran after its last change.')
  await spawn($, 'builder', 'broken')
  await edit($, 'C:\\work\\d.ts', 'agent-3')
  await call($, { tool: 'Bash', command: 'npm test fail', agentId: 'agent-3' })
  await stopHelper($, 'agent-3')
  expect(receipts(await call($, { tool: 'Grep', pattern: 'c' }))[0]).toContain('`npm test fail` ran after its last change and failed.')
  // A helper that changed nothing, or with the helpers rule off: none.
  await spawn($, 'Explore')
  await stopHelper($, 'agent-4')
  await $.command.run({ command: 'muka', args: 'rule helpers off' } as never)
  await spawn($, 'builder')
  await edit($, 'C:\\work\\e.ts', 'agent-5')
  await stopHelper($, 'agent-5')
  expect(receipts(await call($, { tool: 'Grep', pattern: 'd' }))).toEqual([])
})

const stop = async ($: Engine, active = false) => (await $.classic.Stop({ stop_hook_active: active } as never)) as { block?: string }

test('O9: off by default; on, unchecked code holds the finish once per prompt', async ($, on) => {
  engine(on)
  await start($)
  await edit($, 'C:\\work\\a.ts')
  expect((await stop($)).block).toBeUndefined()
  await $.command.run({ command: 'muka', args: 'hold on' } as never)
  expect(((await $.command.run({ command: 'muka', args: '' } as never)) as { text: string }).text).toContain('Verify hold: on')
  const held = (await stop($)).block!
  expect(held).toContain('1 code file changed in this task and nothing checked it after the last change: a.ts.')
  expect(held).toContain('This hold comes once per prompt.')
  expect((await stop($)).block).toBeUndefined()
})

test('O9: checked code, documents, a running helper and the verify rule off hold nothing', async ($, on) => {
  engine(on, { store: { verifyHold: true } })
  await start($)
  await edit($, 'C:\\work\\README.md')
  expect((await stop($)).block).toBeUndefined()
  await edit($, 'C:\\work\\a.ts')
  await call($, { tool: 'Bash', command: 'npm test' })
  expect((await stop($)).block).toBeUndefined()
  await edit($, 'C:\\work\\a.ts')
  await spawn($, 'builder')
  expect((await stop($)).block).toBeUndefined()
  await stopHelper($, 'agent-1')
  await $.command.run({ command: 'muka', args: 'rule verify off' } as never)
  expect((await stop($)).block).toBeUndefined()
  await $.command.run({ command: 'muka', args: 'rule verify on' } as never)
  expect((await stop($)).block).toBeDefined()
})

test('O9: a stop that already follows a hook\'s block is never held', async ($, on) => {
  engine(on, { store: { verifyHold: true } })
  await start($)
  await edit($, 'C:\\work\\a.ts')
  expect((await stop($, true)).block).toBeUndefined()
  // The one hold is still there for a fresh stop.
  expect((await stop($)).block).toBeDefined()
})

// end
