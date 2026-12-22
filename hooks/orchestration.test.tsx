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

// end
