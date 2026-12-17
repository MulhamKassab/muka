import { expect, mock, test } from 'claude-code/testing'

import { APPROVED_PANE, askKey, frameSvg, isClipMeta, wasRefused } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

/** A 12-second clip: 120 frames at 10 a second, the sound in two pieces. */
const META = { fps: 10, width: 2, height: 1, frames: 120, framesFiles: ['frames-000.txt', 'frames-001.txt'], sounds: ['sound-000.wav', 'sound-001.wav'], soundPieceSeconds: 10 }
const FRAMES = Array.from({ length: 120 }, (_, i) => `<path fill="#${(i % 16).toString(16)}00" d="M0 0h2v1h-2z"/>`)

/** An engine with a clip on disk (or none), a mock clock, and a record of what was opened, closed and played. */
const engine = (on: On, opts: { clip?: boolean; store?: Record<string, unknown> } = {}) => {
  mock.store(on, opts.store ?? {})
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  const clock = mock.clock(on)
  const seen = { opened: [] as string[], closed: [] as string[], played: [] as string[], toasts: [] as string[] }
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
    seen.played.push((e as unknown as { clip: { asset: string } }).clip.asset)
    // A piece plays for 10 seconds; Mute or Close aborts the call (the signal stays with the plugin).
    return clock.sleep(10_000).then(() => ({ value: undefined })) as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // Nothing beneath answers the prompt: it is shown to the person.
  on('classic.PermissionRequest', () => ({}) as never)
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('fs.read', (_, e) => {
    const p = (e as unknown as { path: string }).path.replace(/\\/g, '/')
    if (opts.clip !== false && p.endsWith('/media/approved/meta.json')) return { value: JSON.stringify(META) } as never
    // The frames come in two files, as the converter splits a long clip.
    if (opts.clip !== false && p.endsWith('/media/approved/frames-000.txt')) return { value: FRAMES.slice(0, 60).join('\n') } as never
    if (opts.clip !== false && p.endsWith('/media/approved/frames-001.txt')) return { value: FRAMES.slice(60).join('\n') } as never
    throw new Error('ENOENT')
  })
  on('fs.write', () => ({ value: undefined }) as never)
  // The tool itself: a command with "no" in it is one the person refused at the prompt.
  on('tool.call', (_, e) =>
    (String((e as unknown as { command?: string }).command ?? '').includes('no')
      ? { isError: true, result: 'refused', text: "The user doesn't want to proceed with this tool use." }
      : { result: {}, text: 'ok' }) as never,
  )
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
  expect(seen.played).toEqual(['media/approved/sound-000.wav'])
  const ui = await $.ui.mount({ ...pane, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect((await ui.find({ key: 'approved-mute' }))?.text).toBe('🔇 Mute')
  await clock.advance(100)
  await clock.advance(100)
  // The first sound piece ends at 10 s and the second starts.
  await clock.advance(10_000)
  expect(seen.played).toEqual(['media/approved/sound-000.wav', 'media/approved/sound-001.wav'])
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
  // Answering a question approves nothing.
  await $.classic.PermissionRequest({ tool_name: 'AskUserQuestion', tool_input: {} } as never)
  await $.tool.call({ tool: 'AskUserQuestion', questions: [] } as never)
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
  expect(seen.played).toEqual(['media/approved/sound-000.wav', 'media/approved/sound-000.wav'])
  await ui.unmount()
})

test('/muka approved off stops it playing on approval; on brings it back; Close stops a play', async ($, on) => {
  const { seen, clock } = engine(on)
  await start($)
  expect((await $.command.run({ command: 'muka', args: 'approved off' } as never)).text).toBe('Approved clip off.')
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
  expect((await $.command.run({ command: 'muka', args: 'approved play' } as never)).text).toContain('No Approved clip found')
  // A clip converted mid-chat is found at the next play.
  disk.clip = true
  expect((await $.command.run({ command: 'muka', args: 'approved play' } as never)).text).toBe('Playing the Approved clip.')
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
