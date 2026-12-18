import { expect, mock, test } from 'claude-code/testing'

import { APPROVED_PANE, askKey, frameSvg, isClipMeta, pickClip, wasRefused } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

/** A 12-second clip: 120 frames at 10 a second, the sound in two pieces. */
const META = { fps: 10, width: 2, height: 1, frames: 120, framesFiles: ['frames-000.txt', 'frames-001.txt'], sounds: ['sound-000.wav', 'sound-001.wav'], soundPieceSeconds: 10 }
const FRAMES = Array.from({ length: 120 }, (_, i) => `<path fill="#${(i % 16).toString(16)}00" d="M0 0h2v1h-2z"/>`)

/**
 * An engine with clips on disk, a mock clock, and a record of what was opened,
 * closed and played. approved and denied name the clip folders in each pool
 * (approved: just "alpha" unless given); legacy puts one clip right in
 * media/approved/, as before pools.
 */
const engine = (on: On, opts: { clip?: boolean; approved?: string[]; denied?: string[]; legacy?: boolean; store?: Record<string, unknown> } = {}) => {
  mock.store(on, opts.store ?? {})
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  const clock = mock.clock(on)
  const seen = { opened: [] as string[], closed: [] as string[], played: [] as string[], toasts: [] as string[], asked: [] as string[] }
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', (_, e) => {
    const id = (e as unknown as { id: string }).id
    if (id === APPROVED_PANE) seen.opened.push(id)
    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    seen.closed.push((e as unknown as { id: string }).id)
    return { value: undefined } as never
  })
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_, e) => {
    seen.toasts.push(String((e as unknown as { text: string }).text))
    return { value: undefined } as never
  })
  on('audio.play', (_, e) => {
    const asset = (e as unknown as { clip: { asset: string } }).clip.asset
    // A question also pings; only the clips' own sound is recorded.
    if (asset.startsWith('media/')) seen.played.push(asset)
    // A piece plays for 10 seconds; Mute or Close aborts the call (the signal stays with the plugin).
    return clock.sleep(10_000).then(() => ({ value: undefined })) as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // Nothing beneath answers the prompt: it is shown to the person.
  on('classic.PermissionRequest', () => ({}) as never)
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  const pools = () => ({ approved: opts.clip === false ? [] : (opts.approved ?? (opts.legacy ? [] : ['alpha'])), denied: opts.denied ?? [] })
  const entry = (name: string, kind: 'dir' | 'file') => ({ name, kind, size: 0, mtimeMs: 0, isLink: false })
  on('fs.list', (_, e) => {
    const p = String((e as unknown as { path?: string }).path ?? '').replace(/\\/g, '/')
    const m = /\/media\/(approved|denied)$/.exec(p)
    if (!m) throw new Error('ENOENT')
    const dirs = pools()[m[1] as 'approved' | 'denied'].map(n => entry(n, 'dir'))
    const loose = m[1] === 'approved' && opts.legacy && opts.clip !== false ? [entry('meta.json', 'file')] : []
    return { value: [...dirs, ...loose] } as never
  })
  on('fs.read', (_, e) => {
    const p = (e as unknown as { path: string }).path.replace(/\\/g, '/')
    const m = /\/media\/(approved|denied)(?:\/([\w-]+))?\/(meta\.json|frames-00[01]\.txt)$/.exec(p)
    const pool = m ? pools()[m[1] as 'approved' | 'denied'] : []
    const here = m && (m[2] === undefined ? m[1] === 'approved' && opts.legacy && opts.clip !== false : pool.includes(m[2]))
    if (!m || !here) throw new Error('ENOENT')
    if (m[3] === 'meta.json') return { value: JSON.stringify(META) } as never
    // The frames come in two files, as the converter splits a long clip.
    return { value: (m[3] === 'frames-000.txt' ? FRAMES.slice(0, 60) : FRAMES.slice(60)).join('\n') } as never
  })
  on('fs.write', () => ({ value: undefined }) as never)
  // The tool itself: a command with "no" in it is one the person refused at the prompt.
  // A question's own words say how it ends: refused, aborted, left unanswered or broken.
  on('tool.call', (_, e) => {
    const c = e as unknown as { tool: string; command?: string; questions?: { question: string; header?: string }[] }
    const refused = { isError: true, result: 'refused', text: "The user doesn't want to proceed with this tool use." }
    if (c.tool === 'AskUserQuestion') {
      const q = c.questions?.[0]
      seen.asked.push(q?.header ?? '')
      const text = q?.question ?? ''
      if (text.includes('refused')) return refused as never
      if (text.includes('aborted')) return { isError: true, result: 'aborted', text: 'Tool permission request aborted' } as never
      if (text.includes('broken')) return { isError: true, result: 'broken', text: 'InputValidationError: questions' } as never
      const answers = text.includes('silent') ? {} : { [text]: 'Yes' }
      return { result: { questions: c.questions, answers }, text: 'ok' } as never
    }
    // "interrupt": the prompt was cut off before you answered it.
    if (c.command === 'interrupt') return { isError: true, result: 'aborted', text: 'Tool permission request aborted' } as never
    return (String(c.command ?? '').includes('no') ? refused : { result: {}, text: 'ok' }) as never
  })
  return { seen, clock }
}

const start = ($: Engine) => $.session.start({ cwd: 'C:\\work', surface: 'terminal', isInteractive: true } as never)
const pane = { plugin: 'muka', component: 'Pane', requestId: APPROVED_PANE, props: { title: 'Approved', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as const

// ---------------------------------------------------------------------------
// Pure.

test('isClipMeta takes a converter meta.json and refuses odd ones', () => {
  expect(isClipMeta(META)).toBe(true)
  expect(isClipMeta({ ...META, sounds: undefined })).toBe(true)
  expect(isClipMeta({ ...META, framesFiles: [] })).toBe(false)
  expect(isClipMeta({ ...META, framesFiles: ['../frames.txt'] })).toBe(false)
  expect(isClipMeta({ ...META, fps: 0 })).toBe(false)
  expect(isClipMeta({ ...META, width: 1000 })).toBe(false)
  expect(isClipMeta({ ...META, sounds: ['../../secret.wav'] })).toBe(false)
  expect(isClipMeta({ ...META, sounds: ['sound.mp3'] })).toBe(false)
  expect(isClipMeta(null)).toBe(false)
})

test('pickClip picks at random and never the same folder twice in a row when there is a choice', () => {
  expect(pickClip([], undefined)).toBeUndefined()
  expect(pickClip(['a'], 'a')).toBe('a')
  expect(pickClip(['a', 'b', 'c'], undefined, () => 0)).toBe('a')
  expect(pickClip(['a', 'b', 'c'], undefined, () => 0.99)).toBe('c')
  expect(pickClip(['a', 'b', 'c'], 'a', () => 0)).toBe('b')
  let last: string | undefined
  for (let i = 0; i < 50; i++) {
    const next = pickClip(['a', 'b', 'c'], last)
    expect(next).not.toBe(last)
    last = next
  }
})

test('frameSvg scales the pixels up and keeps them crisp; wasRefused and askKey', () => {
  const svg = frameSvg(FRAMES[0]!, 96, 54)
  expect(svg).toContain('viewBox="0 0 96 54"')
  expect(svg).toContain('width="384" height="216"')
  expect(svg).toContain('shape-rendering="crispEdges"')
  expect(wasRefused({ deny: 'no' })).toBe(true)
  expect(wasRefused({ isError: true, text: "The user doesn't want to proceed with this tool use." })).toBe(true)
  expect(wasRefused({ isError: true, text: 'exit code 1' })).toBe(false)
  // A command's own failure that only mentions these words still ran: you approved it.
  expect(wasRefused({ isError: true, text: ' ! [rejected]        main -> main (fetch first)' })).toBe(false)
  expect(wasRefused({ isError: true, text: 'cat: /root/x: Permission denied' })).toBe(false)
  expect(wasRefused({ isError: true, text: 'Permission to use Bash has been denied.' })).toBe(true)
  expect(wasRefused({ result: {}, text: 'ok' })).toBe(false)
  // A prompt interrupted before you answered it did not run either.
  expect(wasRefused({ isError: true, text: 'Tool permission request aborted' })).toBe(true)
  expect(wasRefused({ isError: true, text: 'log: Tool permission request aborted' })).toBe(false)
  expect(askKey(undefined, 'Bash')).toBe('main|Bash')
  expect(askKey('a1', 'Bash')).toBe('a1|Bash')
})

// ---------------------------------------------------------------------------
// In a session.

test('an approved permission prompt plays the clip: the panel opens, the frames step on, the sound pieces play in turn, and it closes at the end', async ($, on) => {
  const { seen, clock } = engine(on)
  await start($)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'npm test' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  await clock.advance(0)
  expect(seen.opened).toEqual([APPROVED_PANE])
  expect(seen.played).toEqual(['media/approved/alpha/sound-000.wav'])
  const ui = await $.ui.mount({ ...pane, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect((await ui.find({ key: 'approved-mute' }))?.text).toBe('🔇 Mute')
  await clock.advance(100)
  await clock.advance(100)
  // The first sound piece ends at 10 s and the second starts.
  await clock.advance(10_000)
  expect(seen.played).toEqual(['media/approved/alpha/sound-000.wav', 'media/approved/alpha/sound-001.wav'])
  expect(seen.closed).not.toContain(APPROVED_PANE)
  // Past the last frame (12 s) and the hold, the panel closes itself.
  await clock.advance(2_000)
  await clock.advance(1_500)
  expect(seen.closed).toContain(APPROVED_PANE)
  await ui.unmount()
})

test('no prompt, no clip; a refused prompt plays nothing; an agent\'s prompt counts for that agent\'s call only', async ($, on) => {
  const { seen, clock } = engine(on)
  await start($)
  await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'say no' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'say no' } as never)
  await $.classic.PermissionRequest({ tool_name: 'Edit', agent_id: 'a1', tool_input: {} } as never)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\work\\a.ts', old_string: 'a', new_string: 'b' } as never)
  await clock.advance(0)
  expect(seen.opened).toEqual([])
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\work\\a.ts', old_string: 'a', new_string: 'b', agentId: 'a1' } as never)
  await clock.advance(0)
  expect(seen.opened).toEqual([APPROVED_PANE])
})

test('Mute stops the sound and is remembered; Unmute plays the clip again from the top', async ($, on) => {
  const { seen, clock } = engine(on)
  await start($)
  await $.command.run({ command: 'muka', args: 'approved play' } as never)
  await clock.advance(0)
  expect(seen.played).toHaveLength(1)
  const ui = await $.ui.mount({ ...pane, surface: 'desktop' })
  await ui.press({ key: 'approved-mute' })
  // The second sound piece never starts.
  await clock.advance(10_000)
  expect(seen.played).toHaveLength(1)
  expect((await ui.find({ key: 'approved-mute' }))?.text).toBe('🔈 Unmute (plays again)')
  // The next approval stays silent.
  await $.classic.PermissionRequest({ tool_name: 'Read', tool_input: {} } as never)
  await $.tool.call({ tool: 'Read', file_path: 'C:\\work\\a.ts' } as never)
  await clock.advance(0)
  expect(seen.played).toHaveLength(1)
  await ui.press({ key: 'approved-mute' })
  await clock.advance(0)
  expect(seen.played).toEqual(['media/approved/alpha/sound-000.wav', 'media/approved/alpha/sound-000.wav'])
  await ui.unmount()
})

test('/muka approved off stops it playing on approval; on brings it back; Close stops a play', async ($, on) => {
  const { seen, clock } = engine(on)
  await start($)
  expect((await $.command.run({ command: 'muka', args: 'approved off' } as never)).text).toBe('Approved clips off.')
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await clock.advance(0)
  expect(seen.opened).toEqual([])
  expect((await $.command.run({ command: 'muka', args: 'approved on' } as never)).text).toContain('each time you approve')
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await clock.advance(0)
  expect(seen.opened).toEqual([APPROVED_PANE])
  const ui = await $.ui.mount({ ...pane, surface: 'desktop' })
  await ui.press({ key: 'approved-close' })
  await clock.advance(10_000)
  expect(seen.played).toHaveLength(1)
  expect(seen.closed).toContain(APPROVED_PANE)
  await ui.unmount()
})

test('with no clip on disk an approval says once how to make one and plays nothing; a clip converted later is found', async ($, on) => {
  const disk = { clip: false }
  const { seen, clock } = engine(on, disk)
  await start($)
  for (let i = 0; i < 2; i++) {
    await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
    await clock.advance(0)
  }
  expect(seen.opened).toEqual([])
  expect(seen.toasts).toHaveLength(1)
  expect(seen.toasts[0]).toContain('node tools/approved-clip.mjs')
  expect((await $.command.run({ command: 'muka', args: 'approved play' } as never)).text).toContain('No clip found in media/approved')
  // A clip converted mid-chat is found at the next play.
  disk.clip = true
  expect((await $.command.run({ command: 'muka', args: 'approved play' } as never)).text).toBe('Playing alpha (approved).')
})

test('a terminal, which has no Svg, shows APPROVED in text with the same buttons', async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await $.command.run({ command: 'muka', args: 'approved play' } as never)
  await clock.advance(0)
  const ui = await $.ui.mount({ ...pane, surface: 'terminal' })
  expect(await ui.findAll({ type: 'Text', text: /APPROVED/ })).toHaveLength(1)
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect((await ui.find({ key: 'approved-mute' }))?.text).toBe('🔇 Mute')
  await ui.unmount()
})

test('each approval picks a clip from the pool at random, never the same one twice in a row; a refusal plays a denied clip', async ($, on) => {
  const { seen, clock } = engine(on, { approved: ['alpha', 'beta', 'gamma'], denied: ['nope'] })
  await start($)
  const firsts: string[] = []
  for (let i = 0; i < 6; i++) {
    await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
    await clock.advance(0)
    firsts.push(seen.played[seen.played.length - 1]!)
  }
  for (const p of firsts) expect(p).toMatch(/^media\/approved\/(alpha|beta|gamma)\/sound-000\.wav$/)
  for (let i = 1; i < firsts.length; i++) expect(firsts[i]).not.toBe(firsts[i - 1])
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
  await $.tool.call({ tool: 'Bash', command: 'say no' } as never)
  await clock.advance(0)
  expect(seen.played[seen.played.length - 1]).toBe('media/denied/nope/sound-000.wav')
  const ui = await $.ui.mount({ ...pane, surface: 'terminal' })
  expect(await ui.findAll({ type: 'Text', text: /DENIED/ })).toHaveLength(1)
  await ui.unmount()
  expect((await $.command.run({ command: 'muka', args: 'approved denied' } as never)).text).toBe('Playing nope (denied).')
})

test('a clip right in media/approved/, from before pools, still plays', async ($, on) => {
  const { seen, clock } = engine(on, { legacy: true })
  await start($)
  await $.command.run({ command: 'muka', args: 'approved play' } as never)
  await clock.advance(0)
  expect(seen.played).toEqual(['media/approved/sound-000.wav'])
})

const ask = ($: Engine, question: string, over: Record<string, unknown> = {}) =>
  $.tool.call({ tool: 'AskUserQuestion', questions: [{ question, header: 'Pick', options: [{ label: 'Yes' }, { label: 'No' }] }], ...over } as never)

test('answering a question plays one approved clip', async ($, on) => {
  const { seen, clock } = engine(on, { denied: ['nope'] })
  await start($)
  // The question's own dialog is an ask too: it must not make a second clip.
  await $.classic.PermissionRequest({ tool_name: 'AskUserQuestion', tool_input: {} } as never)
  await ask($, 'Which one?')
  await clock.advance(0)
  expect(seen.opened).toEqual([APPROVED_PANE])
  expect(seen.played).toEqual(['media/approved/alpha/sound-000.wav'])
})

test('a question refused, aborted or left unanswered plays a denied clip; one that failed to show plays nothing', async ($, on) => {
  const { seen, clock } = engine(on, { denied: ['nope'] })
  await start($)
  await ask($, 'broken')
  await clock.advance(0)
  expect(seen.played).toEqual([])
  for (const how of ['refused', 'aborted', 'silent']) {
    const before = seen.played.length
    await ask($, how)
    await clock.advance(0)
    expect(seen.played.slice(before)).toEqual(['media/denied/nope/sound-000.wav'])
  }
})

test('a question plays nothing with the clips off, or when a helper asked it', async ($, on) => {
  const { seen, clock } = engine(on, { denied: ['nope'] })
  await start($)
  await ask($, 'Which one?', { agentId: 'a1' })
  await $.command.run({ command: 'muka', args: 'approved off' } as never)
  await ask($, 'Which one?')
  await ask($, 'refused')
  await clock.advance(0)
  expect(seen.opened).toEqual([])
  expect(seen.played).toEqual([])
})

test('the delete guard\'s own question plays nothing', async ($, on) => {
  const { seen, clock } = engine(on, { denied: ['nope'], store: { guard: true } })
  await start($)
  // The mock answers "Yes", which is not the guard's allow: the delete is blocked.
  await $.tool.call({ tool: 'Bash', command: 'rm old.log' } as never)
  await clock.advance(0)
  expect(seen.asked).toEqual(['Blast radius'])
  expect(seen.played).toEqual([])
})

test('an interrupted permission prompt plays a denied clip', async ($, on) => {
  const { seen, clock } = engine(on, { denied: ['nope'] })
  await start($)
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'interrupt' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'interrupt' } as never)
  await clock.advance(0)
  expect(seen.played).toEqual(['media/denied/nope/sound-000.wav'])
})

// ---------------------------------------------------------------------------
// The Clips view: the Menu's 🎞 Clips button lists every clip and plays the one pressed.

const MAIN = { plugin: 'muka', component: 'Pane', requestId: 'muka', props: { title: 'Muka', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } } as const
const mountMain = async ($: Engine) => {
  const ui = await $.ui.mount({ ...MAIN, surface: 'desktop' } as never)
  await ui.press({ key: 'tab-menu' })
  return ui
}

test('the Menu has a Clips button that opens a list of every approved and denied clip, and back', async ($, on) => {
  engine(on, { approved: ['alpha', 'beta'], denied: ['nope'] })
  await start($)
  const ui = await mountMain($)
  await ui.press({ key: 'menu-view-clips' })
  expect(await ui.find({ type: 'Text', text: '✅ Approved (2)' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '⛔ Denied (1)' })).toBeDefined()
  expect((await ui.find({ key: 'clip-approved-alpha' }))?.props.label).toBe('▶ alpha · 12.0 s')
  expect(await ui.find({ key: 'clip-approved-beta' })).toBeDefined()
  expect(await ui.find({ key: 'clip-denied-nope' })).toBeDefined()
  await ui.press({ key: 'clips-back' })
  expect(await ui.find({ key: 'menu-view-clips' })).toBeDefined()
  await ui.unmount()
})

test('pressing a clip plays that clip, even with the Approved clips switched off', async ($, on) => {
  const { seen, clock } = engine(on, { approved: ['alpha', 'beta'], denied: ['nope'] })
  await start($)
  await $.command.run({ command: 'muka', args: 'approved off' } as never)
  const ui = await mountMain($)
  await ui.press({ key: 'menu-view-clips' })
  await ui.press({ key: 'clip-approved-beta' })
  await clock.advance(0)
  expect(seen.opened).toEqual([APPROVED_PANE])
  expect(seen.played).toEqual(['media/approved/beta/sound-000.wav'])
  await ui.press({ key: 'clip-denied-nope' })
  await clock.advance(0)
  expect(seen.played).toEqual(['media/approved/beta/sound-000.wav', 'media/denied/nope/sound-000.wav'])
  // Stop ends the clip and closes its panel.
  await ui.press({ key: 'clips-stop' })
  expect(seen.closed).toContain(APPROVED_PANE)
  await ui.unmount()
})

test('the random buttons play from their pool, and an empty pool shows how to add a clip instead', async ($, on) => {
  const { seen, clock } = engine(on, { approved: ['alpha'], denied: [] })
  await start($)
  const ui = await mountMain($)
  await ui.press({ key: 'menu-view-clips' })
  expect(await ui.find({ type: 'Text', text: '⛔ Denied (0)' })).toBeDefined()
  expect(await ui.find({ key: 'clips-random-denied' })).toBeUndefined()
  expect(String((await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n'))).toContain('--out media/denied/<name>')
  await ui.press({ key: 'clips-random-approved' })
  await clock.advance(0)
  expect(seen.played).toEqual(['media/approved/alpha/sound-000.wav'])
  await ui.unmount()
})
