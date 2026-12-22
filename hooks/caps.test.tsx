import { expect, mock, test } from 'claude-code/testing'

import {
  cacheDropCause,
  capCheck,
  capDeny,
  capSoftNote,
  isThinBrief,
  LONG_REPORT,
  LONG_REPORT_NOTE,
  mainModelNote,
  modelFit,
  MODEL_STOP,
  nextDepth,
  nextTrimMode,
  THIN_BRIEF_NOTE,
  READER_BRIEF,
  totalCap,
  effortNote,
  trimModeOf,
  trimThreshold,
} from './register'
import type { SubAgent } from '../types'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const T0 = 1_800_000_000_000
/** A brief that is not thin: the objective, the files, what is known, done-when, the output format. */
const BRIEF = 'Write the mailer in src/mailer.ts and its tests in src/mailer.test.ts. Known: the queue in src/queue.ts already works. Done when the tests pass. Reply with Changed, Tested and Open issues in at most 150 words.'

const sub = (over: Partial<SubAgent>): SubAgent => ({ id: 'a', type: 'builder', description: 'd', model: 'sonnet', status: 'running', startedAt: 0, steps: [], stepCount: 0, ...over })

// ---------------------------------------------------------------------------
// Pure.

test('capCheck: S 0, M 3, L 6 for Main, unsized 3 (6 with the size rule off); 3 running under Main, 2 under a helper; depth by level', () => {
  const base = { list: [] as SubAgent[], parentId: undefined, size: undefined, started: 0, maxDepth: 2, helpersOn: true, submastersOn: true }
  expect(totalCap('S')).toBe(0)
  expect(totalCap('M')).toBe(3)
  expect(totalCap('L')).toBe(6)
  expect(totalCap(undefined)).toBe(3)
  expect(totalCap(undefined, false)).toBe(6)
  expect(capCheck({ ...base, size: 'S' })?.kind).toBe('total')
  expect(capCheck({ ...base, size: 'M', started: 2 })).toBeUndefined()
  expect(capCheck({ ...base, size: 'M', started: 3 })?.kind).toBe('total')
  expect(capCheck({ ...base, size: 'L', started: 5 })).toBeUndefined()
  expect(capCheck({ ...base, started: 6 })?.kind).toBe('total')
  // No size: 3 while the size rule is on, with its own words; 6 while it is off.
  expect(capCheck({ ...base, started: 2 })).toBeUndefined()
  expect(capCheck({ ...base, started: 3 })?.text).toContain('the task has no size, so the limit is 3')
  expect(capCheck({ ...base, started: 3, sizeOn: false })).toBeUndefined()
  expect(capCheck({ ...base, started: 6, sizeOn: false })?.text).toContain('the limit for a task sized L or unsized is 6')
  // Running at once.
  const three = [sub({ id: 'a' }), sub({ id: 'b' }), sub({ id: 'c' })]
  expect(capCheck({ ...base, list: three.slice(0, 2) })).toBeUndefined()
  expect(capCheck({ ...base, list: three })?.kind).toBe('running')
  // A finished helper and a fork do not count.
  expect(capCheck({ ...base, list: [sub({ id: 'a', status: 'done' }), sub({ id: 'b', type: 'fork' }), sub({ id: 'c' })] })).toBeUndefined()
  // Under a helper: 2.
  const kids = [sub({ id: 'p' }), sub({ id: 'k1', parentId: 'p' }), sub({ id: 'k2', parentId: 'p' })]
  expect(capCheck({ ...base, list: kids, parentId: 'p' })?.kind).toBe('running')
  expect(capCheck({ ...base, list: kids.slice(0, 2), parentId: 'p' })).toBeUndefined()
  // A helper's own total: two started, even when both have finished; a fork is not counted.
  const done2 = [sub({ id: 'p' }), sub({ id: 'k1', parentId: 'p', status: 'done' }), sub({ id: 'k2', parentId: 'p', status: 'done' })]
  expect(capCheck({ ...base, list: done2, parentId: 'p' })?.text).toBe('sub-master cap: this helper has already started 2 helpers this prompt, the limit is 2')
  expect(capCheck({ ...base, list: done2, parentId: 'p', submastersOn: false })).toBeUndefined()
  expect(capCheck({ ...base, list: [done2[0]!, done2[1]!, sub({ id: 'f', parentId: 'p', type: 'fork', status: 'done' })], parentId: 'p' })).toBeUndefined()
  // Depth: level 3 is past 2; 3 allows it; 0 is no limit.
  const deep = [sub({ id: 'p' }), sub({ id: 'q', parentId: 'p' })]
  expect(capCheck({ ...base, list: deep, parentId: 'q' })?.kind).toBe('depth')
  expect(capCheck({ ...base, list: deep, parentId: 'q', maxDepth: 3 })).toBeUndefined()
  expect(capCheck({ ...base, list: deep, parentId: 'q', maxDepth: 0 })).toBeUndefined()
  // The rule off: its caps are not checked.
  expect(capCheck({ ...base, size: 'S', helpersOn: false })).toBeUndefined()
  expect(capCheck({ ...base, list: deep, parentId: 'q', submastersOn: false })).toBeUndefined()
  // The texts.
  const hit = capCheck({ ...base, size: 'S' })!
  expect(capDeny(hit)).toBe('Muka: helper cap for this prompt: 0 started, the limit for a task sized S is 0. Do it yourself, or say a new size.')
  expect(capSoftNote(hit)).toContain('It started, but start no more: do it yourself, or say a new size.')
})

test('thin briefs: code-writing helpers need 200 characters and a file-like token; an Explore, 100 characters', () => {
  expect(isThinBrief('builder', 'do A')).toBe(true)
  expect(isThinBrief('builder', BRIEF)).toBe(false)
  // Long enough, but no path and no file name.
  expect(isThinBrief('builder', 'Make the mailer send the welcome message when someone signs up, retry three times when it fails, and log every attempt so we can see what happened later. Reply in 150 words, e.g. Changed.')).toBe(true)
  expect(isThinBrief('builder', `${'x'.repeat(190)} see mailer.ts`)).toBe(false)
  expect(isThinBrief('general-purpose', 'short')).toBe(true)
  expect(isThinBrief('Explore', 'x'.repeat(99))).toBe(true)
  expect(isThinBrief('Explore', 'x'.repeat(100))).toBe(false)
  // The researcher reads and writes one findings file: the same floor as an Explore, and no file name asked for.
  expect(isThinBrief('researcher', 'x'.repeat(99))).toBe(true)
  expect(isThinBrief('researcher', 'x'.repeat(100))).toBe(false)
  // Readers other than Explore and forks are not checked.
  expect(isThinBrief('reviewer', 'p')).toBe(false)
  // web-fetch only reads a page: a URL and a question are a whole brief.
  expect(isThinBrief('web-fetch', 'Read https://example.com and say what it sells.')).toBe(false)
  expect(isThinBrief('fork', 'p')).toBe(false)
})

test('a brief that says no files are involved is not thin for naming none', () => {
  const noFiles =
    'Objective: start one background timer and hand back at once, for a check of the wake guard. Files: none. Do not read or change any files. Known: the report only arrives through the handback. Done when it is handed back within seconds. Output: one sentence.'
  expect(noFiles.length).toBeGreaterThan(200)
  expect(isThinBrief('general-purpose', noFiles)).toBe(false)
  expect(isThinBrief('builder', `${'Run the whole suite and tell me what fails, in 150 words. '.repeat(4)}No files to change.`)).toBe(false)
  expect(isThinBrief('general-purpose', `${'Research which queue fits this job and say why in 150 words. '.repeat(4)}Do not touch any files.`)).toBe(false)
  // Saying so does not excuse a short brief, and a long one that neither names a file nor says there are none is still thin.
  expect(isThinBrief('general-purpose', 'Files: none. Do it.')).toBe(true)
  expect(isThinBrief('general-purpose', 'Make the mailer send the welcome message when someone signs up, retry three times when it fails, and log every attempt so we can see what happened later. Reply in 150 words, e.g. Changed.')).toBe(true)
})

test('trim modes: the stored boolean maps to on/off, nothing to auto; the button cycles auto, on, off; the thresholds', () => {
  expect(trimModeOf(true)).toBe('on')
  expect(trimModeOf(false)).toBe('off')
  expect(trimModeOf(undefined)).toBe('auto')
  expect(trimModeOf('off')).toBe('off')
  expect(trimModeOf('nonsense')).toBe('auto')
  expect(nextTrimMode('auto')).toBe('on')
  expect(nextTrimMode('on')).toBe('off')
  expect(nextTrimMode('off')).toBe('auto')
  expect(nextDepth(2)).toBe(3)
  expect(nextDepth(3)).toBe('off')
  expect(nextDepth(0)).toBe(2)
  // auto: 20,000 always; the threshold from 40% context, or for a helper.
  expect(trimThreshold('auto', 12_000, true, 10)).toBe(20_000)
  expect(trimThreshold('auto', 12_000, true, undefined)).toBe(20_000)
  expect(trimThreshold('auto', 12_000, true, 39)).toBe(20_000)
  expect(trimThreshold('auto', 12_000, true, 40)).toBe(12_000)
  expect(trimThreshold('auto', 12_000, false, 0)).toBe(12_000)
  expect(trimThreshold('auto', 40_000, true, 90)).toBe(20_000)
  expect(trimThreshold('on', 12_000, true, 0)).toBe(12_000)
  expect(trimThreshold('off', 12_000, true, 99)).toBeUndefined()
})

test('the cache-drop cause names an effort change after a model change and before the tool list', () => {
  const seen = { gapMs: 0, ttlMin: 60, modelChanged: false, compacted: false, changed: false }
  expect(cacheDropCause({ ...seen, effortChanged: true })).toBe('effort changed')
  expect(cacheDropCause({ ...seen, effortChanged: true, modelChanged: true })).toBe('the model changed')
  expect(cacheDropCause({ ...seen, effortChanged: true, tools: 'figma' })).toBe('effort changed')
  expect(cacheDropCause({ ...seen, compacted: true })).toBe('the context was compacted')
})

// ---------------------------------------------------------------------------
// Through the engine.

const engine = (on: On, store: Record<string, unknown> = {}) => {
  const files = new Map<string, string>()
  const prompts: string[] = []
  const said = { size: '', chunks: [] as unknown[] }
  mock.store(on, store)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on, { now: T0 })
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
    prompts.push(e.prompt)
    return { model: 'claude-sonnet-5-5', agentId: `agent-${++spawned}` }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.step', async function* (_, e) {
    // The response as it streams (text, then a tool call), when a test sets it.
    for (const chunk of said.chunks) yield chunk as never
    return { turnId: e.turnId, index: e.index, answer: said.size ? `Size: ${said.size}` : '', toolUses: [], stopReason: 'end_turn', usage: null } as never
  })
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('fs.write', (_, e) => {
    files.set(e.path.replace(/\\/g, '/'), e.text)
    return { value: undefined } as never
  })
  on('fs.exists', () => ({ value: false }) as never)
  on('tool.call', (_, e) => {
    const c = e as unknown as { tool: string; size?: number }
    const n = c.size ?? 0
    if (c.tool === 'Bash') {
      const stdout = Array.from({ length: Math.ceil(n / 37) + 1 }, (__, i) => `row ${String(i).padStart(5, '0')} ok payload payload payload`).join('\n')
      return { result: { stdout, stderr: '', interrupted: false }, text: stdout } as never
    }
    return { result: {}, text: 'ok' } as never
  })
  return { files, prompts, said }
}

const start = async ($: Engine) => {
  await $.session.start({ cwd: 'C:\\work', surface: 'terminal', isInteractive: true } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
const ctxOf = (r: unknown): string[] => (r as { context?: string[] }).context ?? []
const stdoutOf = (r: unknown): string => String((r as { result: { stdout: string } }).result.stdout)
const spawn = ($: Engine, subagentType: string, over: Record<string, unknown> = {}) =>
  $.agent.spawn({ subagentType, description: 'd', prompt: BRIEF, model: 'sonnet', ...over } as never) as Promise<{ deny?: string; agentId?: string }>
/** Main's next tool call, as it came back (a refusal carries `deny`). */
const callOf = ($: Engine) => $.tool.call({ tool: 'Grep', pattern: 'a' } as never) as Promise<{ deny?: string; context?: string[] }>
/** Main's next tool result's notes. */
const notes = async ($: Engine): Promise<string[]> => ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'a' } as never))
/** A helper stopped: it no longer runs, and it is not "finished" either. */
const stop = ($: Engine, agentId: string) =>
  $.turn.complete({ answer: 'x', durationMs: 10, isAborted: true, turnId: 'x', reason: 'aborted', agentId } as never)
/** The size Claude gave, as turn.step reads it from Main's text. */
const sized = async ($: Engine, said: { size: string }, size: string) => {
  said.size = size
  for await (const chunk of $.turn.step({ turnId: 's', index: 0, model: size, messageCount: 1 } as never)) void chunk
}

test('soft caps: a helper over the per-prompt total still starts, with one note per prompt; S 0, M 3, unsized 6', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'one small thing' } as never)
  await sized($, said, 'S')
  expect((await spawn($, 'builder')).agentId).toBe('agent-1')
  expect(await notes($)).toEqual([capSoftNote(capCheck({ list: [], parentId: undefined, size: 'S', started: 0, maxDepth: 2, helpersOn: true, submastersOn: true })!)])
  // One note per prompt.
  await stop($, 'agent-1')
  expect((await spawn($, 'builder')).agentId).toBe('agent-2')
  expect(await notes($)).toEqual([])
  expect((await muka($, 'caps')).text).toMatch(/Helpers per prompt: 0 for a task sized S.*started this prompt: 2/)
  await stop($, 'agent-2')

  // M: three are fine, the fourth is noted.
  await $.turn.start({ turnId: 'b', text: 'a medium thing' } as never)
  await sized($, said, 'M')
  for (const id of ['agent-3', 'agent-4', 'agent-5']) {
    expect((await spawn($, 'builder')).agentId).toBe(id)
    await stop($, id)
  }
  expect(await notes($)).toEqual([])
  expect((await spawn($, 'builder')).agentId).toBe('agent-6')
  expect((await notes($))[0]).toContain('helper cap for this prompt: 3 started, the limit for a task sized M is 3')
  await stop($, 'agent-6')

  // Unsized: the limit is 6.
  await $.turn.start({ turnId: 'c', text: 'no size said' } as never)
  for (let i = 0; i < 6; i++) await stop($, (await spawn($, 'builder')).agentId!)
  expect(await notes($)).toEqual([])
  await spawn($, 'builder')
  expect((await notes($))[0]).toContain('the limit for a task sized L or unsized is 6')
  // The hits are counted under the helpers rule.
  expect((await muka($, 'rules')).text).toMatch(/helpers: Helpers: which, when, how many · checked: [1-9]/)
})

test('hard caps: a helper over the total is refused with what to do instead; a fork and the rule off are exempt', async ($, on) => {
  const { prompts, said } = engine(on)
  await start($)
  await muka($, 'rule size off')
  expect((await muka($, 'caps hard on')).text).toMatch(/^Muka hard caps on/)
  await $.turn.start({ turnId: 'a', text: 'one small thing' } as never)
  await sized($, said, 'S')
  const refused = await spawn($, 'builder')
  expect(refused.deny).toBe('Muka: helper cap for this prompt: 0 started, the limit for a task sized S is 0. Do it yourself, or say a new size.')
  expect(refused.agentId).toBeUndefined()
  expect(prompts).toEqual([])
  expect((await muka($, 'caps')).text).toMatch(/^Muka caps: hard/)
  // The refusal is listed under the rule's alerts and counted.
  expect((await muka($, 'rules')).text).toMatch(/helpers: Helpers: which, when, how many · checked: 1/)
  // A fork is a clone of its starter: never counted.
  expect((await spawn($, 'fork')).deny).toBeUndefined()
  // The helpers rule off: its caps are off.
  await muka($, 'rule helpers off')
  expect((await spawn($, 'builder')).deny).toBeUndefined()
  // M: the fourth is refused.
  await muka($, 'rule helpers on')
  await $.turn.start({ turnId: 'b', text: 'a medium thing' } as never)
  await sized($, said, 'M')
  for (let i = 0; i < 3; i++) await stop($, (await spawn($, 'builder')).agentId!)
  expect((await spawn($, 'builder')).deny).toContain('the limit for a task sized M is 3')
  // Off again: soft.
  await muka($, 'caps hard off')
  expect((await spawn($, 'builder')).deny).toBeUndefined()
})

test('running at once: 3 under Main and 2 under a helper; soft notes once, hard refuses', async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  for (let i = 0; i < 3; i++) await spawn($, 'builder')
  expect(await notes($)).toEqual([])
  const fourth = await spawn($, 'builder')
  expect(fourth.agentId).toBe('agent-4')
  expect(await notes($)).toEqual(['Muka: 3 helpers already running under Main, the limit is 3. It started, but start no more: wait for one to finish, or reuse one with SendMessage.'])
  await spawn($, 'builder')
  expect(await notes($)).toEqual([])
  // Hard.
  await muka($, 'caps hard on')
  expect((await spawn($, 'builder')).deny).toBe('Muka: 5 helpers already running under Main, the limit is 3. Wait for one to finish, or reuse one with SendMessage.')
  // Under a helper (agent-1): two at a time.
  await spawn($, 'builder', { parentAgentId: 'agent-1' })
  await spawn($, 'builder', { parentAgentId: 'agent-1' })
  expect((await spawn($, 'builder', { parentAgentId: 'agent-1' })).deny).toBe('Muka: 2 helpers already running under this helper, the limit is 2. Wait for one to finish, or reuse one with SendMessage.')
})

test('depth: two levels below the master by default; /muka depth <n|off> changes it and is kept; the submasters rule off lifts it', async ($, on) => {
  engine(on)
  await start($)
  expect((await muka($, 'depth')).text).toBe('Muka depth limit: 2 levels below the master. Use /muka depth <n> (1 or more) or /muka depth off.')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  await spawn($, 'builder')
  await spawn($, 'builder', { parentAgentId: 'agent-1' })
  // Level 3 under the default of 2: soft, one note to its starter (agent-2's parent is a helper: a steer note).
  expect((await spawn($, 'builder', { parentAgentId: 'agent-2' })).agentId).toBe('agent-3')
  expect((await muka($, 'caps')).text).toMatch(/Depth: 2 levels below the master/)
  await muka($, 'caps hard on')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-2' })).deny).toBe(
    'Muka: depth limit 2: this helper would sit at level 3. Do the piece yourself; the user can lift the limit with /muka depth <n|off>.',
  )
  // Raised to 3: level 3 passes, level 4 does not.
  expect((await muka($, 'depth 3')).text).toBe('Muka depth limit: helpers may sit 3 levels below the master.')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-2' })).deny).toBeUndefined()
  expect((await spawn($, 'builder', { parentAgentId: 'agent-3' })).deny).toContain('level 4')
  // No limit; the number is kept for the next chat.
  expect((await muka($, 'depth off')).text).toBe('Muka depth limit off: helpers may nest as deep as they like.')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-3' })).deny).toBeUndefined()
  expect((await muka($, 'depth 0')).text).toMatch(/^Muka depth limit: none\. Use \/muka depth/)
  expect((await muka($, 'depth sideways')).text).toMatch(/^Muka depth limit: none\./)
  await muka($, 'depth 1')
  await start($)
  expect((await muka($, 'depth')).text).toMatch(/^Muka depth limit: 1 level below the master/)
  expect((await muka($, 'caps')).text).toMatch(/^Muka caps: hard/)
  // The sub-masters rule off: no depth check.
  await muka($, 'rule submasters off')
  await spawn($, 'builder')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-9' })).deny).toBeUndefined()
  // The helpers hits and the sub-masters hits are counted apart.
  expect((await muka($, 'rules')).text).toMatch(/submasters: Sub-masters/)
  expect((await muka($, 'status')).text).toContain('- Helper caps: hard (refused); depth 1')
})

test('a thin brief brings one note per prompt; a full one brings none', async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  await stop($, (await spawn($, 'builder', { prompt: 'do A' })).agentId!)
  expect(await notes($)).toEqual([THIN_BRIEF_NOTE])
  expect(THIN_BRIEF_NOTE).toBe('Muka: that brief is thin: name the objective, the exact files, what is already known, done-when and the output format.')
  // Once per prompt.
  await stop($, (await spawn($, 'builder', { prompt: 'do B' })).agentId!)
  expect(await notes($)).toEqual([])
  // A new prompt: again, for an Explore under 100 characters; a 100-character one is fine.
  await $.turn.start({ turnId: 'b', text: 'next' } as never)
  await stop($, (await spawn($, 'Explore', { prompt: 'x'.repeat(100) })).agentId!)
  expect(await notes($)).toEqual([])
  await stop($, (await spawn($, 'Explore', { prompt: 'x'.repeat(99) })).agentId!)
  expect(await notes($)).toEqual([THIN_BRIEF_NOTE])
  // A builder brief long enough but with no file-like token.
  await $.turn.start({ turnId: 'c', text: 'next again' } as never)
  await stop($, (await spawn($, 'builder', { prompt: 'Make the mailer send the welcome message when someone signs up, retry three times when it fails, and log every attempt so we can see what happened later. Reply in 150 words.' })).agentId!)
  expect(await notes($)).toEqual([THIN_BRIEF_NOTE])
  // The helpers rule off: nothing said.
  await muka($, 'rule helpers off')
  await $.turn.start({ turnId: 'd', text: 'and again' } as never)
  await stop($, (await spawn($, 'builder', { prompt: 'do C' })).agentId!)
  expect(await notes($)).toEqual([])
})

test('a helper report over 8,000 characters brings a notice and one note to Main per prompt', async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  const { agentId } = await spawn($, 'builder')
  const finish = (answer: string) => $.turn.complete({ answer, durationMs: 10, isAborted: false, turnId: 'a', reason: 'answer', agentId } as never)
  // Exactly 8,000: not long.
  await finish('x'.repeat(LONG_REPORT))
  expect(await notes($)).toEqual([])
  await finish('x'.repeat(LONG_REPORT + 1))
  expect(await notes($)).toEqual([LONG_REPORT_NOTE])
  expect(LONG_REPORT_NOTE).toBe('Muka: ask helpers for reports of at most 150 words; long reports fill your context.')
  // Once per prompt, though the notice keeps coming.
  await finish('x'.repeat(40_000))
  expect(await notes($)).toEqual([])
  expect((await muka($, 'rules')).text).toMatch(/helpers: Helpers: which, when, how many · checked: [2-9]/)
  // The notice names the type and the size (about 10k tokens for 40,000 characters).
  const ui = await $.ui.mount({ plugin: 'muka', component: 'Pane', requestId: 'muka', surface: 'terminal', props: { title: 'Muka', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never)
  await ui.press({ key: 'tab-notes' })
  expect((await ui.findAll({ type: 'Text', text: /long report from builder: ~2k tokens/ })).length).toBe(1)
  expect((await ui.findAll({ type: 'Text', text: /long report from builder: ~10k tokens/ })).length).toBe(1)
  await ui.unmount()
  // The rule off: nothing.
  await muka($, 'rule helpers off')
  await $.turn.start({ turnId: 'b', text: 'again' } as never)
  await finish('x'.repeat(40_000))
  expect(await notes($)).toEqual([])
})

// ---------------------------------------------------------------------------
// Trim modes.

test('trim auto (the default): over 20,000 always; over the threshold from 40% context, and for a helper; below, whole', async ($, on) => {
  const { files } = engine(on)
  await start($)
  const ctx = (percent: number) => $.session.measure({ context: { tokens: percent * 1000, window: 100_000, percent }, rateLimits: [], changed: ['context'] } as never)
  expect((await muka($, 'trim')).text).toMatch(/^Muka output trimming is auto: a shell result over 20000 characters is trimmed; over 12000 once Main's context is 40% full/)
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  // Context 10%: 15,000 whole, 25,000 trimmed.
  await ctx(10)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 15_000 } as never)).length).toBeGreaterThanOrEqual(15_000)
  expect(files.size).toBe(0)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 25_000 } as never)).length).toBeLessThan(9_000)
  expect(files.size).toBe(1)
  // 39%: still only the 20,000 rule.
  await ctx(39)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 15_000 } as never)).length).toBeGreaterThanOrEqual(15_000)
  // 40%: the threshold of 12,000; under it, whole.
  await ctx(40)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 15_000 } as never)).length).toBeLessThan(9_000)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 11_000 } as never)).length).toBeGreaterThanOrEqual(11_000)
  // A helper: the threshold whatever Main holds.
  await ctx(5)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 15_000, agentId: 'agent-1' } as never)).length).toBeLessThan(9_000)
  // A custom threshold applies from 40%.
  await muka($, 'trim 14000')
  await ctx(45)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 13_000 } as never)).length).toBeGreaterThanOrEqual(13_000)
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 16_000 } as never)).length).toBeLessThan(9_000)
})

test('trim: /muka trim auto|on|off set and keep the mode; a stored boolean migrates; on and off ignore the context', async ($, on) => {
  engine(on, { trim: true })
  await start($)
  expect((await muka($, 'trim')).text).toMatch(/^Muka output trimming is on, over 12000 characters/)
  expect((await muka($, 'trim auto')).text).toMatch(/^Muka output trimming auto: a Bash or PowerShell result over 20000 characters/)
  expect((await muka($, 'status')).text).toContain('- Output trimming: auto: a shell result over 20000 characters is trimmed; over 12000')
  // Kept as the word, for the next chat.
  await start($)
  expect((await muka($, 'trim')).text).toMatch(/^Muka output trimming is auto/)
  await muka($, 'trim off')
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 30_000 } as never)).length).toBeGreaterThanOrEqual(30_000)
  await start($)
  expect((await muka($, 'trim')).text).toMatch(/^Muka output trimming is off, over 12000 characters when on/)
  // On: the threshold at any context.
  await muka($, 'trim on')
  expect(stdoutOf(await $.tool.call({ tool: 'Bash', command: 'a', size: 15_000 } as never)).length).toBeLessThan(9_000)
})

test('trim: a stored false is off and a stored true is on; nothing stored is auto', async ($, on) => {
  engine(on, { trim: false })
  await start($)
  expect((await muka($, 'trim')).text).toMatch(/^Muka output trimming is off/)
})

test('a drop in the cache rate after an effort change is told as "effort changed"', async ($, on) => {
  engine(on)
  let n = 0
  await start($)
  const turn = async (effort: string, usage: Record<string, number | string>) => {
    const id = `t${++n}`
    await $.turn.start({ turnId: id, text: 'go' } as never)
    for await (const chunk of $.turn.step({ turnId: id, index: 0, model: 'opus', messageCount: 1, effort } as never)) void chunk
    await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: id, reason: 'answer', usage } as never)
  }
  const HIGH = { model: 'claude-opus-5-5', input_tokens: 1000, output_tokens: 10, cache_read_input_tokens: 39_000, cache_creation_input_tokens: 0 }
  const LOW = { model: 'claude-opus-5-5', input_tokens: 36_000, output_tokens: 10, cache_read_input_tokens: 4000, cache_creation_input_tokens: 0 }
  await turn('high', HIGH)
  await turn('low', LOW)
  expect((await muka($, 'cache')).text).toContain('Cause: effort changed')
  // The same effort: another cause (unknown).
  await turn('low', HIGH)
  await turn('low', LOW)
  expect((await muka($, 'cache')).text).toContain('Cause: unknown')
})

test('model check: S on Opus stops Main\'s first call once per chat, the retry runs, later tasks get one note, and no "denied" alert', async ($, on) => {
  const { said } = engine(on)
  await start($)
  const step = async (model: string, size: string, effort = 'high') => {
    said.size = size
    for await (const chunk of $.turn.step({ turnId: 's', index: 0, model, messageCount: 1, effort } as never)) void chunk
  }
  // Fits: nothing.
  await $.turn.start({ turnId: 'a', text: 'rename a variable' } as never)
  await step('claude-sonnet-5-5', 'S')
  expect(await callOf($)).not.toHaveProperty('deny')
  await $.turn.start({ turnId: 'b', text: 'a medium thing' } as never)
  await step('claude-opus-5-5', 'M')
  expect((await callOf($)).deny).toBeUndefined()
  // S on Opus: the first call is refused with the hand-over, the retry runs.
  await $.turn.start({ turnId: 'c', text: 'fix a typo' } as never)
  await step('claude-opus-5-5', 'S')
  const stopped = await callOf($)
  expect(stopped.deny).toContain(`${MODEL_STOP}: you sized this task S and this chat runs on Opus at high effort.`)
  expect((await callOf($)).deny).toBeUndefined()
  // Once per chat: the next mismatch is a one-line note.
  await $.turn.start({ turnId: 'd', text: 'another typo' } as never)
  await step('claude-opus-5-5', 'S')
  expect(await notes($)).toEqual([mainModelNote(modelFit('S', 'claude-opus-5-5')!)])
  // Alerts: the stop is listed, and no generic "was denied" line.
  const ui = await $.ui.mount({ plugin: 'muka', component: 'Pane', requestId: 'muka', surface: 'terminal', props: { title: 'Muka', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never)
  await ui.press({ key: 'tab-notes' })
  expect(await ui.find({ type: 'Text', text: /stopped: task sized S on opus, it fits sonnet at medium effort/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /was denied: Muka model check/ }).catch(() => undefined)).toBeUndefined()
  await ui.unmount()
  // The models rule off: no stop, no note.
  await start($)
  await muka($, 'rule models off')
  await $.turn.start({ turnId: 'e', text: 'one more typo' } as never)
  await step('claude-opus-5-5', 'S')
  const off = await callOf($)
  expect(off.deny).toBeUndefined()
  expect(off.context ?? []).toEqual([])
})

test('model check: the other way, L on Sonnet stops for Opus; a helper is never stopped', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await $.turn.start({ turnId: 'a', text: 'rebuild the whole app' } as never)
  said.size = 'L'
  for await (const chunk of $.turn.step({ turnId: 's', index: 0, model: 'claude-sonnet-5-5', messageCount: 1, effort: 'medium' } as never)) void chunk
  // A helper's call goes through; Main's is the one stopped.
  const helper = (await spawn($, 'builder')).agentId!
  expect(((await $.tool.call({ tool: 'Grep', pattern: 'a', agentId: helper } as never)) as { deny?: string }).deny).toBeUndefined()
  const stopped = await callOf($)
  expect(stopped.deny).toContain('L work needs Opus at high effort')
  expect(stopped.deny).toContain('reply "stay" to do it here on Sonnet instead')
})

test('model check: "stay" after a stop keeps the work here with no further stop or note; no one to ask means a note, not a stop', async ($, on) => {
  const { said } = engine(on)
  await start($)
  const step = async (size: string) => {
    said.size = size
    for await (const chunk of $.turn.step({ turnId: 's', index: 0, model: 'claude-fable-5-2', messageCount: 1 } as never)) void chunk
  }
  await $.turn.start({ turnId: 'a', text: 'fix a typo' } as never)
  await step('S')
  expect((await callOf($)).deny).toContain(MODEL_STOP)
  await $.prompt.submit({ text: 'stay' } as never)
  await $.turn.start({ turnId: 'b', text: 'stay' } as never)
  await step('S')
  const kept = await callOf($)
  expect(kept.deny).toBeUndefined()
  expect(kept.context ?? []).toEqual([])
  // Only the reply right after the stop counts: in a new chat, a later short "stay" with no stop before it changes nothing.
  await start($)
  await $.prompt.submit({ text: 'stay' } as never)
  await $.turn.start({ turnId: 'b2', text: 'fix a typo' } as never)
  await step('S')
  expect((await callOf($)).deny).toContain(MODEL_STOP)
  // A run with no one to answer (claude -p): the hand-over would go nowhere, so a note.
  await $.session.start({ cwd: 'C:\\work', surface: 'terminal', isInteractive: false } as never)
  await $.turn.start({ turnId: 'c', text: 'fix a typo' } as never)
  await step('S')
  const unasked = await callOf($)
  expect(unasked.deny).toBeUndefined()
  expect(unasked.context).toEqual([mainModelNote(modelFit('S', 'claude-fable-5-2')!)])
})

// ---------------------------------------------------------------------------
// The size, read while the response streams: a step's tool calls run before the step ends.

const TEXT = (text: string) => ({ kind: 'text', index: 0, text })
const TOOL = { kind: 'tool', index: 1, id: 't1', name: 'Grep' }
/** One streamed step of Main's; `during` runs when the tool call begins, before the step ends. */
const streamed = async ($: Engine, model: string, during: () => Promise<void>): Promise<unknown[]> => {
  const seen: unknown[] = []
  for await (const chunk of $.turn.step({ turnId: 's', index: 0, model, messageCount: 1 } as never)) {
    seen.push(chunk)
    if ((chunk as { kind?: string }).kind === 'tool') await during()
  }
  return seen
}

test('the size said in a step counts for that step\'s own tool calls: no "not sized" note, and every chunk passes unchanged', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await $.turn.start({ turnId: 'a', text: 'a medium thing' } as never)
  said.size = 'M'
  said.chunks = [TEXT('Size'), TEXT(': M (two files and their tests).'), TOOL]
  const during: string[] = []
  const seen = await streamed($, 'claude-opus-5-5', async () => {
    for (let i = 0; i < 4; i++) during.push(...(await notes($)))
  })
  expect(during).toEqual([])
  expect(seen).toEqual(said.chunks)
  expect((await muka($, 'caps')).text).toContain('for a task sized M')
})

test('a size letter at the end of the text so far is not read yet ("Size: Small" is no size), and the text is whole when a tool call begins', async ($, on) => {
  const { said } = engine(on)
  await start($)
  // "Size: S" then "mall change": no size, so the third call brings the note.
  await $.turn.start({ turnId: 'a', text: 'a thing' } as never)
  said.chunks = [TEXT('Size: S'), TEXT('mall change.'), TOOL]
  const first: string[] = []
  await streamed($, 'claude-sonnet-5-5', async () => {
    for (let i = 0; i < 3; i++) first.push(...(await notes($)))
  })
  expect(first).toHaveLength(1)
  expect(first[0]).toContain('you have not sized this task yet')
  // "Size: L" as the last words before the tool call: read when the call begins.
  await $.turn.start({ turnId: 'b', text: 'a large thing' } as never)
  said.chunks = [TEXT('Size: L'), TOOL]
  const second: string[] = []
  await streamed($, 'claude-sonnet-5-5', async () => {
    for (let i = 0; i < 3; i++) second.push(...(await notes($)))
  })
  // No size note; the full large-task steps come once, for a task Main sized L itself.
  expect(second).toHaveLength(1)
  expect(second[0]).toContain('you sized this task L. The full steps')
  expect((await muka($, 'caps')).text).toContain('for a task sized L')
})

test('model check, streamed: S on Opus stops that step\'s own tool call; an unused stop does not cross into the next prompt', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await $.turn.start({ turnId: 'a', text: 'fix a typo' } as never)
  said.chunks = [TEXT('Size: S (one typo).\n'), TOOL]
  const during: (string | undefined)[] = []
  await streamed($, 'claude-opus-5-5', async () => {
    during.push((await callOf($)).deny)
  })
  expect(during).toHaveLength(1)
  expect(during[0]).toContain(MODEL_STOP)
  // A new session: an S answer with no tool call leaves the stop unused; the next prompt (sized M) must not get it.
  await start($)
  said.chunks = []
  said.size = 'S'
  await $.turn.start({ turnId: 'b', text: 'what is this?' } as never)
  for await (const chunk of $.turn.step({ turnId: 'b', index: 0, model: 'claude-opus-5-5', messageCount: 1 } as never)) void chunk
  await $.turn.start({ turnId: 'c', text: 'a medium thing' } as never)
  said.size = 'M'
  for await (const chunk of $.turn.step({ turnId: 'c', index: 0, model: 'claude-opus-5-5', messageCount: 1 } as never)) void chunk
  expect((await callOf($)).deny).toBeUndefined()
  // Never used, so a later S task still stops, once.
  await $.turn.start({ turnId: 'd', text: 'another typo' } as never)
  said.size = 'S'
  for await (const chunk of $.turn.step({ turnId: 'd', index: 0, model: 'claude-opus-5-5', messageCount: 1 } as never)) void chunk
  expect((await callOf($)).deny).toContain(MODEL_STOP)
})

test('a response cut short (its stream closed after the first chunk) breaks nothing: the size heard so far counts and the next step runs', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await $.turn.start({ turnId: 'a', text: 'a medium thing' } as never)
  said.chunks = [TEXT('Size: M, then more text'), TEXT(' that never arrives.'), TOOL]
  for await (const chunk of $.turn.step({ turnId: 'a', index: 0, model: 'claude-sonnet-5-5', messageCount: 1 } as never)) {
    void chunk
    break
  }
  expect((await muka($, 'caps')).text).toContain('for a task sized M')
  // The next step streams whole.
  said.chunks = [TEXT('Carrying on.'), TOOL]
  expect(await streamed($, 'claude-sonnet-5-5', async () => undefined)).toEqual(said.chunks)
  expect(await notes($)).toEqual([])
})

// ---------------------------------------------------------------------------
// A task with no size, a sub-master's own total, and the effort check.

test('a task with no size: three helpers while the size rule is on, one note asking for the size, and never a refusal', async ($, on) => {
  const { said } = engine(on)
  await start($)
  await $.turn.start({ turnId: 'a', text: 'no size said' } as never)
  for (let i = 0; i < 3; i++) await stop($, (await spawn($, 'builder')).agentId!)
  expect(await notes($)).toEqual([])
  // The fourth starts, with the note.
  const fourth = await spawn($, 'builder')
  expect(fourth.agentId).toBe('agent-4')
  await stop($, 'agent-4')
  const told = await notes($)
  expect(told).toHaveLength(1)
  expect(told[0]).toContain('helper cap for this prompt: 3 started and the task has no size, so the limit is 3 (an L task may start 6)')
  expect(told[0]).toContain('say the size in one line (Size: M or L) before starting another')
  expect((await muka($, 'caps')).text).toContain('a task with no size yet')
  // Hard caps never refuse a task that has no size.
  await muka($, 'caps hard on')
  const fifth = await spawn($, 'builder')
  expect(fifth.deny).toBeUndefined()
  await stop($, fifth.agentId!)
  // The size said: L allows six, and the seventh is refused.
  await sized($, said, 'L')
  const sixth = await spawn($, 'builder')
  expect(sixth.deny).toBeUndefined()
  await stop($, sixth.agentId!)
  expect((await spawn($, 'builder')).deny).toContain('6 started, the limit for a task sized L is 6')
})

test("a sub-master's own total: two helpers per prompt, finished ones counted; hard refuses the third", async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  await spawn($, 'builder')
  for (let i = 0; i < 2; i++) await stop($, (await spawn($, 'builder', { parentAgentId: 'agent-1' })).agentId!)
  await muka($, 'caps hard on')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-1' })).deny).toBe(
    'Muka: sub-master cap: this helper has already started 2 helpers this prompt, the limit is 2. Do the rest of the piece yourself, or reuse one with SendMessage.',
  )
  expect((await muka($, 'caps')).text).toContain("A helper's own helpers: 2 per prompt")
  // The sub-masters rule off: its cap is not checked.
  await muka($, 'rule submasters off')
  expect((await spawn($, 'builder', { parentAgentId: 'agent-1' })).deny).toBeUndefined()
})

test('a helper started with a model but no effort brings one note per prompt; with both named, a fork, or the models rule off, none', async ($, on) => {
  engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  const agentCall = async (over: Record<string, unknown>): Promise<string[]> => [
    ...ctxOf(await $.tool.call({ tool: 'Agent', subagent_type: 'builder', description: 'd', prompt: BRIEF, ...over } as never)),
    ...(await notes($)),
  ]
  expect(await agentCall({ model: 'sonnet', effort: 'medium' })).toEqual([])
  expect(await agentCall({ subagent_type: 'fork', model: 'sonnet' })).toEqual([])
  expect(await agentCall({ model: 'sonnet' })).toEqual([effortNote('builder')])
  // Once per prompt.
  expect(await agentCall({ model: 'sonnet' })).toEqual([])
  expect((await muka($, 'rules')).text).toMatch(/models: Models · checked: [1-9]/)
  // A new prompt: told again; with the models rule off, not at all.
  await $.turn.start({ turnId: 'b', text: 'again' } as never)
  expect(await agentCall({ model: 'opus' })).toEqual([effortNote('builder')])
  await muka($, 'rule models off')
  await $.turn.start({ turnId: 'c', text: 'once more' } as never)
  expect(await agentCall({ model: 'opus' })).toEqual([])
})

test('web-fetch only reads: its brief goes as written (no sub-master rules) and brings no thin-brief note', async ($, on) => {
  const { prompts } = engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  const ask = 'Read https://example.com and say what it sells.'
  await spawn($, 'web-fetch', { prompt: ask, model: 'haiku' })
  expect(prompts.at(-1)).toBe(ask)
  expect(await notes($)).toEqual([])
  // A builder still gets the short rules.
  await spawn($, 'builder')
  expect(prompts.at(-1)).toContain("Muka (the user's coordination rules)")
})

test('the researcher reads and writes its findings: its brief goes as written, and a short one is called thin', async ($, on) => {
  const { prompts } = engine(on)
  await start($)
  await muka($, 'rule size off')
  await $.turn.start({ turnId: 'a', text: 'go' } as never)
  const ask = 'Read the docs of the three queue libraries we shortlisted, compare what each promises about delivery and what it costs to run, save the comparison and report the conclusion.'
  await spawn($, 'researcher', { prompt: ask, model: 'sonnet' })
  // It starts no helpers and writes no code: the short reader brief, no sub-master rules, no mode lines.
  expect(prompts.at(-1)).toBe(`${ask}\n\n${READER_BRIEF}`)
  expect(await notes($)).toEqual([])
  await spawn($, 'researcher', { prompt: 'compare the queues', model: 'sonnet' })
  expect(prompts.at(-1)).toBe(`compare the queues\n\n${READER_BRIEF}`)
  expect(await notes($)).toContain(THIN_BRIEF_NOTE)
})
