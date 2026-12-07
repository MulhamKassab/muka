import { expect, mock, test } from 'claude-code/testing'

import { insideProject, memoryMatch, memoryNote, memoryScore, memoryWords, rememberTask } from './register'
import type { MemoryEntry } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const T0 = 1_800_000_000_000
const entry = (over: Partial<MemoryEntry> = {}): MemoryEntry => ({
  id: 'e1',
  at: T0,
  session: 'old',
  prompt: 'make the mailer retry three times when the signup message fails',
  words: memoryWords('make the mailer retry three times when the signup message fails'),
  changed: ['src/mailer.ts', 'src/mailer.test.ts'],
  read: ['queue.ts'],
  ...over,
})

test('memoryWords keeps the distinctive words: no filler, nothing short, each once', () => {
  expect(memoryWords('Please fix the Mailer: the mailer should RETRY on signup, ok?')).toEqual(['mailer', 'retry', 'signup'])
  expect(memoryWords('ok do it')).toEqual([])
  expect(memoryWords('open src/mailer.ts and README.md')).toEqual(['open', 'src', 'mailer.ts', 'readme.md'])
  expect(memoryWords('أصلح صفحة التسجيل في التطبيق')).toHaveLength(4)
  expect(memoryWords(Array.from({ length: 60 }, (_, i) => `word${i}`).join(' '))).toHaveLength(24)
})

test('a match needs four words in the prompt and three shared; a named file counts double', () => {
  const e = entry()
  // Clearly the same thing.
  expect(memoryScore(memoryWords('the signup mailer does not retry after a failure, look into the message queue'), e)).toBeGreaterThanOrEqual(0.6)
  // Two shared words are not enough, however short the prompt.
  expect(memoryScore(memoryWords('rename the mailer and the retry helper everywhere'), e)).toBe(0)
  // Too little said to match on.
  expect(memoryScore(memoryWords('mailer retry signup'), e)).toBe(0)
  expect(memoryScore(memoryWords('ok do it'), e)).toBe(0)
  // A file the task touched, named in the prompt, carries the match.
  expect(memoryScore(memoryWords('there is a bug in mailer.ts around the retry counter'), e)).toBeGreaterThanOrEqual(0.6)
  // An unrelated task.
  expect(memoryScore(memoryWords('design the pricing page with three plans and a comparison table'), e)).toBe(0)
})

test('memoryMatch gives the best entry, never this session\'s own and never one already given', () => {
  const a = entry({ id: 'a' })
  const b = entry({ id: 'b', at: T0 + 1 })
  const text = 'the signup mailer does not retry after a failure, look into the message queue'
  expect(memoryMatch(text, [a, b])?.entry.id).toBe('b')
  expect(memoryMatch(text, [a, b], { given: new Set(['b']) })?.entry.id).toBe('a')
  expect(memoryMatch(text, [a, b], { session: 'old' })).toBeUndefined()
  expect(memoryMatch('design the pricing page with three plans', [a, b])).toBeUndefined()
})

test('rememberTask replaces a near-identical task and keeps the last 60', () => {
  const first = entry({ id: 'a' })
  const again = entry({ id: 'b', at: T0 + 5, changed: ['src/mailer.ts'] })
  expect(rememberTask([first], again).map(e => e.id)).toEqual(['b'])
  const other = entry({ id: 'c', prompt: 'design the pricing page', words: memoryWords('design the pricing page with three plans') })
  expect(rememberTask([first], other).map(e => e.id)).toEqual(['a', 'c'])
  const many = Array.from({ length: 70 }, (_, i) => entry({ id: `m${i}`, words: [`only${i}`, `own${i}`, `words${i}`, `here${i}`] }))
  expect(many.reduce(rememberTask, [] as MemoryEntry[])).toHaveLength(60)
})

test('the note names the files and says they may have changed; insideProject keeps only project files', () => {
  const note = memoryNote(entry(), ['src/mailer.ts'], ['queue.ts'])
  expect(note).toContain('"make the mailer retry three times when the signup message fails"')
  expect(note).toContain('It changed: src/mailer.ts.')
  expect(note).toContain('It read: queue.ts.')
  expect(note).toContain('read before you rely on them')
  expect(insideProject('C:\\work\\Shop\\src\\a.ts', 'C:\\work\\Shop')).toBe('src/a.ts')
  expect(insideProject('C:/work/shop/src/a.ts', 'C:\\work\\Shop\\')).toBe('src/a.ts')
  expect(insideProject('C:\\work\\Shopping\\a.ts', 'C:\\work\\Shop')).toBeUndefined()
  expect(insideProject('C:\\Temp\\a.ts', 'C:\\work\\Shop')).toBeUndefined()
})

// ---------------------------------------------------------------------------
// Through the engine.

/** The test's store: what Muka kept. */
let kept = new Map<string, unknown>()

const engine = (on: On, store: Record<string, unknown> = {}, session = 'sess-1', missing: string[] = []) => {
  const toasts: string[] = []
  kept = new Map<string, unknown>(Object.entries(store))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined } as never
  })
  on('store.delete', (_, e) => {
    kept.delete(e.key)
    return { value: undefined } as never
  })
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on, { now: T0 })
  on('session.id', () => ({ value: session }) as never)
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as unknown as { text?: string }).text ?? ''))
    return { value: undefined } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('fs.write', () => ({ value: undefined }) as never)
  on('fs.exists', (_, e) => ({ value: !missing.some(m => String((e as unknown as { path: string }).path).replace(/\\/g, '/').endsWith(m)) }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  return { toasts }
}
const start = async ($: Engine) => {
  await $.session.start({ cwd: 'C:\\work\\Shop', surface: 'terminal', isInteractive: true } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
const ctxOf = (r: unknown): string[] => (r as { context?: string[] }).context ?? []
const submit = async ($: Engine, text: string): Promise<string[]> => ctxOf(await $.prompt.submit({ text } as never))
/** A prompt of Main's that edits one file and reads another, then ends. */
const work = async ($: Engine, text: string) => {
  await $.turn.start({ turnId: 't', text } as never)
  await $.tool.call({ tool: 'Read', file_path: 'C:\\work\\Shop\\src\\queue.ts' } as never)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\work\\Shop\\src\\mailer.ts', old_string: 'a', new_string: 'b' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't', reason: 'answer' } as never)
}
/** A stored value, as the test's own store holds it. */
const stored = async (_: Engine, key: string): Promise<unknown> => kept.get(key)
const KEY = 'mem:c:/work/shop'
const PROMPT = 'make the mailer retry three times when the signup message fails'
const LATER = 'the signup mailer does not retry after a failure, look into the message queue'

test('off by default: nothing is remembered and no prompt gets a note', async ($, on) => {
  engine(on, { [KEY]: [entry()] })
  await start($)
  expect((await muka($, '')).text).toContain('- Task memory: off')
  expect(await submit($, LATER)).toEqual([])
  await work($, PROMPT)
  expect(((await stored($, KEY)) as MemoryEntry[]).map(e => e.id)).toEqual(['e1'])
})

test('on: a finished prompt that changed a file is remembered, with the secret in its words masked', async ($, on) => {
  engine(on, { memory: true })
  await start($)
  await work($, `${PROMPT} using token=abc123secret`)
  const list = (await stored($, KEY)) as MemoryEntry[]
  expect(list).toHaveLength(1)
  expect(list[0]!.changed).toEqual(['src/mailer.ts'])
  expect(list[0]!.read).toEqual(['queue.ts'])
  expect(list[0]!.session).toBe('sess-1')
  expect(JSON.stringify(list)).not.toContain('abc123secret')
  // A prompt that changed nothing and read little is not worth remembering.
  await $.turn.start({ turnId: 'u', text: 'what does the pricing page component render today' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 'u', reason: 'answer' } as never)
  expect((await stored($, KEY)) as MemoryEntry[]).toHaveLength(1)
  // The session that did the task gets no note about it: the work is still in its context.
  expect((await submit($, LATER)).filter(t => t.includes('task memory'))).toEqual([])
  expect((await muka($, 'memory')).text).toContain('Remembered for this project: 1 task')
})

test('a later chat about the same thing gets one note, once; an unrelated or short prompt gets none', async ($, on) => {
  const { toasts } = engine(on, { memory: true, [KEY]: [entry()] }, 'sess-2', ['src/mailer.test.ts'])
  await start($)
  expect(await submit($, 'ok do it')).toEqual([])
  expect(await submit($, 'design the pricing page with three plans and a comparison table')).toEqual([])
  const got = await submit($, LATER)
  expect(got).toHaveLength(1)
  expect(got[0]).toContain('Muka task memory')
  expect(got[0]).toContain(`"${PROMPT}"`)
  // The file that is gone is left out.
  expect(got[0]).toContain('It changed: src/mailer.ts.')
  expect(got[0]).not.toContain('mailer.test.ts')
  expect(toasts.some(t => t.includes('Muka memory'))).toBe(true)
  expect(((await stored($, KEY)) as MemoryEntry[])[0]!.hits).toBe(1)
  // Said again in the same chat: the note is not repeated.
  expect(await submit($, LATER)).toEqual([])
  expect((await muka($, 'memory')).text).toContain('Notes given in this chat: 1')
})

test('/muka memory on|off, search and clear', async ($, on) => {
  engine(on, { [KEY]: [entry()] }, 'sess-3')
  await start($)
  expect((await muka($, 'memory on')).text).toMatch(/task memory on/)
  expect(await stored($, 'memory')).toBe(true)
  expect((await muka($, 'memory search mailer retry')).text).toContain(`"${PROMPT}"`)
  expect((await muka($, 'memory search pricing')).text).toMatch(/nothing remembered/)
  expect((await muka($, 'memory clear')).text).toMatch(/cleared for this project/)
  expect(await stored($, KEY)).toEqual([])
  expect(await submit($, LATER)).toEqual([])
  expect((await muka($, 'memory off')).text).toMatch(/task memory off/)
  expect(await stored($, 'memory')).toBe(false)
})
