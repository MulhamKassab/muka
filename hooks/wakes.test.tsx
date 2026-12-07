import { expect, mock, test } from 'claude-code/testing'

import { WAKE_DENY, isTaskWake, wakeNote, wakingChildren } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const T0 = 1_800_000_000_000
const BRIEF =
  'Make the mailer in src/mailer.ts send the welcome message when someone signs up, retry three times when it fails, and log every attempt so we can see what happened later. Done when npm test passes. Reply in three lines.'
/** What the engine hands a helper when background work it started ends. */
const TASK_WAKE = `[SYSTEM NOTIFICATION - NOT USER INPUT]
This is an automated background-task event, NOT a message from the user.

<task-notification>
<task-id>b1</task-id>
<status>completed</status>
<summary>Monitor "timer 2" stream ended</summary>
<event>tick</event>
</task-notification>`

test('a task wake is told from a message by the notification it carries', () => {
  expect(isTaskWake(TASK_WAKE)).toBe(true)
  expect(isTaskWake('Coordinator: one change on w1-c, please.')).toBe(false)
  expect(isTaskWake('')).toBe(false)
  expect(isTaskWake(undefined)).toBe(false)
})

// ---------------------------------------------------------------------------
// Through the engine.

const engine = (on: On, store: Record<string, unknown> = {}) => {
  const files = new Map<string, string>()
  const seen: { prompt: string; resume?: string }[] = []
  mock.store(on, store)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on, { now: T0 })
  on('session.id', () => ({ value: 'sess-wake-1' }) as never)
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  let spawned = 0
  on('agent.spawn', (_, e) => {
    const resume = (e as { resume?: { agentId?: string } }).resume?.agentId
    seen.push({ prompt: e.prompt, ...(resume ? { resume } : {}) })
    return { model: 'claude-sonnet-5-5', agentId: resume ?? `agent-${++spawned}` }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('fs.write', (_, e) => {
    files.set(e.path.replace(/\\/g, '/'), e.text)
    return { value: undefined } as never
  })
  on('fs.exists', () => ({ value: false }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  return { files, seen }
}

const PATH = 'C:/Users/tester/.claude/muka/live/sess-wake-1.json'
type Helper = { id: string; status: string; startedAt: number; stepCount: number; effort?: string; wakes?: number; wakesSkipped?: number; description: string }
const start = async ($: Engine) => {
  await $.session.start({ cwd: 'C:\\work\\Demo', surface: 'terminal', isInteractive: true } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
const ctxOf = (r: unknown): string[] => (r as { context?: string[] }).context ?? []
const spawn = ($: Engine, over: Record<string, unknown> = {}) =>
  $.agent.spawn({ subagentType: 'builder', description: 'Build the mailer', prompt: BRIEF, model: 'sonnet', ...over } as never) as Promise<{ deny?: string; agentId?: string }>
const wake = ($: Engine, agentId: string, prompt: string, over: Record<string, unknown> = {}) =>
  $.agent.spawn({ subagentType: 'builder', description: 'Build the mailer', prompt, resume: { agentId }, ...over } as never) as Promise<{ deny?: string; agentId?: string }>
/** A step the helper takes. */
const step = ($: Engine, agentId: string, tool = 'Read') => $.tool.call({ tool, agentId, file_path: 'a.ts' } as never)
/** The helper's turn ends with an answer. */
const rest = ($: Engine, agentId: string) =>
  $.turn.complete({ answer: 'done', durationMs: 10, isAborted: false, turnId: `t-${agentId}`, reason: 'answer', agentId } as never)
/** Main's next tool result's notes. */
const notes = async ($: Engine): Promise<string[]> => ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'a' } as never))
/** The helpers as the status file lists them (Main's turn end writes it). */
const helpers = async ($: Engine, files: Map<string, string>): Promise<Helper[]> => {
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 'm', reason: 'answer' } as never)
  return (JSON.parse(files.get(PATH) ?? '{"helpers":[]}') as { helpers: Helper[] }).helpers
}

test('a woken helper is the same helper: its record, steps and start time are kept', async ($, on) => {
  const { files, seen } = engine(on)
  await start($)
  const { agentId } = await spawn($)
  expect(agentId).toBe('agent-1')
  for (let i = 0; i < 3; i++) await step($, 'agent-1')
  await rest($, 'agent-1')
  const before = (await helpers($, files))[0]!
  expect(before.status).toBe('done')
  expect(before.stepCount).toBe(3)

  // Its starter sends a follow-up: the engine resumes it under the same id.
  expect((await wake($, 'agent-1', 'One more change, please.')).agentId).toBe('agent-1')
  // The resume reaches the engine as it came: nothing is added to a wake's message.
  expect(seen[seen.length - 1]).toEqual({ prompt: 'One more change, please.', resume: 'agent-1' })
  await step($, 'agent-1')
  const after = await helpers($, files)
  expect(after).toHaveLength(1)
  expect(after[0]!.status).toBe('running')
  expect(after[0]!.startedAt).toBe(before.startedAt)
  expect(after[0]!.stepCount).toBe(4)
  expect(after[0]!.wakes).toBe(1)
})

test('a wake is not a new helper: no caps, no counts, no notes to its starter', async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'caps hard on')
  await $.turn.start({ turnId: 'a', text: 'build the thing' } as never)
  await spawn($)
  await rest($, 'agent-1')
  void (await notes($))
  // Six wakes of one helper: under hard caps a seventh new helper would be refused.
  for (let i = 0; i < 6; i++) {
    const woken = await wake($, 'agent-1', 'And one more.')
    expect(woken.deny).toBeUndefined()
    expect(woken.agentId).toBe('agent-1')
    await rest($, 'agent-1')
  }
  // Main hears nothing: no "started without a model", no "a finished one already has the context", no thin brief.
  expect(await notes($)).toEqual([])
  // A second real helper is still only the second.
  expect((await spawn($)).agentId).toBe('agent-2')
})

test('the wake guard: a helper that has reported is not woken by background work it left running', async ($, on) => {
  const { files } = engine(on)
  await start($)
  await spawn($)
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')

  const skipped = await wake($, 'agent-1', TASK_WAKE)
  expect(skipped.deny).toBe(WAKE_DENY)
  expect(skipped.agentId).toBeUndefined()
  // Main is told once, however many timers fire.
  expect(await notes($)).toEqual([wakeNote('builder')])
  expect((await wake($, 'agent-1', TASK_WAKE)).deny).toBe(WAKE_DENY)
  expect(await notes($)).toEqual([])
  const list = await helpers($, files)
  expect(list[0]!.status).toBe('done')
  expect(list[0]!.wakesSkipped).toBe(2)
})

test('the wake guard never parks a sub-master: its own helper finishing wakes it, once', async ($, on) => {
  const { files } = engine(on)
  await start($)
  await spawn($)
  // It starts a helper of its own in the background, then reports early.
  expect((await spawn($, { description: 'Check the templates', parentAgentId: 'agent-1' })).agentId).toBe('agent-2')
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')
  // A timer fires while its helper is still at work: let through, the helper's result is still to come.
  expect((await wake($, 'agent-1', TASK_WAKE)).agentId).toBe('agent-1')
  await rest($, 'agent-1')
  // Its helper finishes: that notification must reach it.
  await rest($, 'agent-2')
  const woken = await wake($, 'agent-1', TASK_WAKE)
  expect(woken.deny).toBeUndefined()
  expect(woken.agentId).toBe('agent-1')
  await rest($, 'agent-1')
  // The same finished helper does not open the door twice: a leftover timer is skipped again.
  expect((await wake($, 'agent-1', TASK_WAKE)).deny).toBe(WAKE_DENY)
  const list = await helpers($, files)
  expect(list.find(h => h.id === 'agent-1')!.wakesSkipped).toBe(1)
})

test('wakingChildren: a running helper, or one that finished after the report and has not woken it yet', () => {
  const base = { type: 'builder', description: 'd', model: 'sonnet', startedAt: 0, steps: [], stepCount: 0 }
  const list = [
    { ...base, id: 'p', status: 'done', endedAt: 50, reportedAt: 40 },
    { ...base, id: 'early', parentId: 'p', status: 'done', endedAt: 30 },
    { ...base, id: 'late', parentId: 'p', status: 'done', endedAt: 60 },
    { ...base, id: 'busy', parentId: 'p', status: 'running' },
    { ...base, id: 'other', parentId: 'q', status: 'running' },
  ] as never
  expect(wakingChildren(list, 'p', 40, new Set()).map(c => c.id)).toEqual(['late', 'busy'])
  expect(wakingChildren(list, 'p', 40, new Set(['late'])).map(c => c.id)).toEqual(['busy'])
  expect(wakingChildren(list, 'nobody', 0, new Set())).toEqual([])
})

test('the wake guard lets through: a message from the starter, a helper that has not reported, and everything when it is off', async ($, on) => {
  engine(on)
  await start($)
  await spawn($)
  // It rests without having reported (it waits for its own test run): the wake is its own work going on.
  await rest($, 'agent-1')
  expect((await wake($, 'agent-1', TASK_WAKE)).agentId).toBe('agent-1')
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')
  // A message from its starter wakes it, reported or not.
  expect((await wake($, 'agent-1', 'Coordinator: one change, please.')).agentId).toBe('agent-1')
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')
  // SendMessage just went out to it: a wake that also carries a task notice is still let through.
  await $.tool.call({ tool: 'SendMessage', to: 'agent-1', message: 'please recheck' } as never)
  expect((await wake($, 'agent-1', TASK_WAKE)).agentId).toBe('agent-1')
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')

  expect((await muka($, 'wakes off')).text).toMatch(/wake guard off/)
  expect((await wake($, 'agent-1', TASK_WAKE)).agentId).toBe('agent-1')
  expect((await muka($, '')).text).toContain('- Wake guard: off')
  expect((await muka($, 'wakes on')).text).toMatch(/wake guard on/)
})

test('a stored wakeGuard=false keeps the guard off in a new session', async ($, on) => {
  engine(on, { wakeGuard: false })
  await start($)
  await spawn($)
  await step($, 'agent-1', 'SubagentHandback')
  await rest($, 'agent-1')
  expect((await wake($, 'agent-1', TASK_WAKE)).agentId).toBe('agent-1')
})

test('the effort named on the Agent call reaches the helper record', async ($, on) => {
  const { files } = engine(on)
  await start($)
  await $.tool.call({ tool: 'Agent', tool_use_id: 'tu-1', subagent_type: 'builder', model: 'sonnet', effort: 'medium', description: 'd', prompt: BRIEF } as never)
  await spawn($, { tool_use_id: 'tu-1' })
  expect((await helpers($, files))[0]!.effort).toBe('medium')
})
