import { expect, mock, test } from 'claude-code/testing'

import { DESIGN_CHECK_NOTE, MODES, MUKA_CORE, modeBrief, modeOffNote, modeOffStub, modesNote, READER_BRIEF } from './register'

/** A brief that is not thin: the objective, the files, what is known, done-when, the output format. */
const BRIEF = 'Write the mailer in src/mailer.ts and its tests in src/mailer.test.ts. Known: the queue in src/queue.ts already works. Done when the tests pass. Reply with Changed, Tested and Open issues in at most 150 words.'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const PANE = {
  plugin: 'muka',
  component: 'Pane',
  requestId: 'muka',
  props: { title: 'Muka', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

type Seen = { appended: string[]; prompts: string[]; stored: Record<string, unknown>; skillRead?: () => Promise<unknown> }

const engine = (on: On, store: Record<string, unknown> = {}): Seen => {
  const seen: Seen = { appended: [], prompts: [], stored: { ...store } }
  mock.env(on, {})
  mock.clock(on)
  // The store, kept here so a test can read what Muka saved.
  on('store.get', (_, e) => ({ value: seen.stored[e.key] }) as never)
  on('store.set', (_, e) => {
    seen.stored[e.key] = e.value
    return { value: undefined } as never
  })
  on('store.delete', (_, e) => {
    delete seen.stored[e.key]
    return { value: undefined } as never
  })
  on('store.keys', () => ({ value: Object.keys(seen.stored) }) as never)
  let spawned = 0
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.append', (_, e, next) => {
    seen.appended.push(String((e as never as { message: { content: { text: string }[] } }).message.content[0]?.text))
    return next(e)
  })
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  // With skillRead set, the engine expands a skill inside a Skill call and inside a helper's start (a preload).
  on('agent.spawn', async (_, e) => {
    if (seen.skillRead) await seen.skillRead()
    seen.prompts.push(e.prompt)
    return { model: 'claude-sonnet-5-5', agentId: `agent-${++spawned}` }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('tool.call', async (_, e) => {
    if (seen.skillRead && (e as { tool?: string }).tool === 'Skill') await seen.skillRead()
    return { result: {}, text: 'ok' } as never
  })
  return seen
}

const start = async ($: Engine, surface = 'terminal') => {
  await $.session.start({ cwd: 'C:\\work', surface, isInteractive: true } as never)
  await $.turn.start({ turnId: 't1', text: 'do the thing' } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
const ctxOf = (r: unknown): string[] => (r as { context?: string[] }).context ?? []
const prompt = ($: Engine, text = 'build the page') => $.prompt.submit({ text } as never)
const edit = ($: Engine, file: string, agentId?: string) =>
  $.tool.call({ tool: 'Edit', file_path: file, old_string: 'a', new_string: 'b', ...(agentId ? { agentId } : {}) } as never)
const newPrompt = ($: Engine, id: string) => $.turn.start({ turnId: id, text: 'next thing' } as never)

test('the registry: three modes with their skills, notes and briefs; the helper texts', () => {
  expect(MODES.map(m => m.id)).toEqual(['design', 'architecture', 'analysis'])
  expect(MODES.map(m => m.icon)).toEqual(['🎨', '🏛', '🔎'])
  expect(MODES.map(m => m.skill)).toEqual(['muka:design', 'muka:architecture', 'muka:analysis'])
  expect(MODES.filter(m => m.files).map(m => m.id)).toEqual(['design'])
  expect(MODES[0]!.note).toBe(
    'Design mode is on. Before you design, build or change any interface, load the `muka:design` skill and follow it: the project\'s own design system comes first, and you look at the result in the browser or a screenshot at phone and desktop widths before calling it done.',
  )
  expect(MODES[1]!.brief).toBe('Architecture mode is on: if your piece involves a structural decision, load the `muka:architecture` skill first and follow it.')
  expect(modesNote([])).toBe('')
  expect(modeBrief([])).toBe('')
  expect(modeOffNote([])).toBe('')
  expect(modesNote(['nope'])).toBe('')
  const note = modesNote(['analysis', 'design'])
  expect(note.startsWith('Muka modes (the user switched these on; /muka mode <id> off turns one off):\n- 🎨 Design mode is on.')).toBe(true)
  expect(note.split('\n')).toHaveLength(3)
  expect(note.split('\n')[2]).toBe(`- 🔎 ${MODES[2]!.note}`)
  expect(modeBrief(['design', 'architecture'])).toBe(`Muka modes:\n- ${MODES[0]!.brief}\n- ${MODES[1]!.brief}`)
  expect(modeOffNote(['design'])).toMatch(/^Muka: Design mode is now off/)
  expect(modeOffStub(MODES[0]!)).toContain('/muka mode design on')
  expect(DESIGN_CHECK_NOTE).toContain('muka:design')
  expect(MODES[0]!.files!.test('src/App.tsx')).toBe(true)
  expect(MODES[0]!.files!.test('src/App.ts')).toBe(false)
})

test('/muka mode design on stores modesOn and tells the chat; off tells it only because the note was sent', async ($, on) => {
  const seen = engine(on)
  await start($)
  const r = await muka($, 'mode design on')
  expect(r.text).toBe('Muka mode on: 🎨 Design.')
  expect(seen.stored.modesOn).toEqual(['design'])
  expect(seen.appended).toEqual([modesNote(['design'])])
  // Unchanged: no second note.
  await muka($, 'mode design on')
  expect(seen.appended).toHaveLength(1)
  await muka($, 'mode design off')
  expect(seen.stored.modesOn).toEqual([])
  expect(seen.appended.at(-1)).toBe(modeOffNote(['design']))
  // Flips with no on|off; the shortcuts work; arch is architecture.
  await muka($, 'arch')
  expect(seen.stored.modesOn).toEqual(['architecture'])
  await muka($, 'analysis on')
  expect(seen.stored.modesOn).toEqual(['architecture', 'analysis'])
  await muka($, 'mode all off')
  expect(seen.stored.modesOn).toEqual([])
  await muka($, 'mode all')
  expect(seen.stored.modesOn).toEqual(['design', 'architecture', 'analysis'])
  expect((await muka($, 'mode nope on')).text).toBe('Muka has no mode nope. The modes: design, architecture, analysis.')
  expect((await muka($, 'mode design maybe')).text).toBe('Use /muka mode design on or /muka mode design off.')
})

test('the off note goes only for a mode whose on note reached this chat', async ($, on) => {
  const seen = engine(on, { modesOn: ['design'] })
  await start($)
  // On in the store but never sent yet: switching it off says nothing.
  await muka($, 'mode design off')
  expect(seen.appended).toEqual([])
  // Switched on and sent through the first prompt: the off note follows.
  await muka($, 'mode analysis on')
  expect(seen.appended).toHaveLength(1)
  await muka($, 'mode analysis off')
  expect(seen.appended).toHaveLength(2)
  expect(seen.appended[1]).toBe(modeOffNote(['analysis']))
})

test('the note rides the first prompt once per conversation, and again after a compaction', async ($, on) => {
  engine(on, { modesOn: ['design', 'analysis'] })
  await start($)
  const first = ctxOf(await prompt($))
  expect(first).toContain(modesNote(['design', 'analysis']))
  expect(ctxOf(await prompt($, 'and more'))).toEqual([])
  await $.session.measure({ context: { tokens: 160_000, window: 200_000, percent: 80 }, rateLimits: [], changed: ['context'] } as never)
  await $.session.measure({ context: { tokens: 20_000, window: 200_000, percent: 10 }, rateLimits: [], changed: ['context'] } as never)
  expect(ctxOf(await prompt($, 'after the compaction'))).toContain(modesNote(['design', 'analysis']))
  // A new conversation gets it again; with no mode on, nothing.
  await start($)
  expect(ctxOf(await prompt($))).toContain(modesNote(['design', 'analysis']))
  await muka($, 'mode all off')
  await start($)
  expect(ctxOf(await prompt($)).some(c => c.startsWith('Muka modes'))).toBe(false)
})

test('modes ignore /muka smart: the note rides with the rules off, and the mukaRules block is identical either way', async ($, on) => {
  engine(on)
  await start($)
  const block = async () => ((await $.prompt.context({ blocks: [] } as never)) as { blocks: { name: string; text: string }[] }).blocks.find(b => b.name === 'mukaRules')!.text
  const without = await block()
  expect(without).toBe(MUKA_CORE)
  await muka($, 'mode all on')
  expect(await block()).toBe(without)
  await muka($, 'mode all off')
  expect(await block()).toBe(without)
  await muka($, 'mode design on')
  await muka($, 'smart off')
  await start($)
  expect(ctxOf(await prompt($))).toContain(modesNote(['design']))
})

test('modeBrief reaches a builder, not an Explore or a fork; it is independent of the rules', async ($, on) => {
  const seen = engine(on, { modesOn: ['design', 'architecture'] })
  await start($)
  await $.agent.spawn({ subagentType: 'builder', description: 'Build', prompt: BRIEF, model: 'sonnet' } as never)
  await $.agent.spawn({ subagentType: 'Explore', description: 'Scout', prompt: BRIEF, model: 'haiku' } as never)
  await $.agent.spawn({ subagentType: 'fork', description: 'Fork', prompt: BRIEF } as never)
  expect(seen.prompts[0]!.endsWith(`\n\n${modeBrief(['design', 'architecture'])}`)).toBe(true)
  // The sub-master brief comes first.
  expect(seen.prompts[0]!.indexOf('Muka (the')).toBeLessThan(seen.prompts[0]!.indexOf('Muka modes:'))
  // An Explore gets the reader brief, never a mode line; a fork gets nothing.
  expect(seen.prompts[1]).toBe(`${BRIEF}\n\n${READER_BRIEF}`)
  expect(seen.prompts[2]).toBe(BRIEF)
  // Smart off: the brief still goes; no modes: nothing.
  await muka($, 'smart off')
  await $.agent.spawn({ subagentType: 'builder', description: 'Build', prompt: BRIEF, model: 'sonnet' } as never)
  expect(seen.prompts[3]).toBe(`${BRIEF}\n\n${modeBrief(['design', 'architecture'])}`)
  await muka($, 'mode all off')
  await $.agent.spawn({ subagentType: 'builder', description: 'Build', prompt: BRIEF, model: 'sonnet' } as never)
  expect(seen.prompts[4]).toBe(BRIEF)
})

test('the design check: once per prompt, not after the skill is loaded, not for other files or scratch folders', async ($, on) => {
  engine(on, { modesOn: ['design'] })
  await start($)
  await edit($, 'C:\\work\\src\\logic.ts')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'x' } as never))).toEqual([])
  // A scratch file and a file outside the project do not count.
  await edit($, 'C:\\Users\\me\\AppData\\Local\\Temp\\claude\\scratchpad\\page.html')
  await edit($, 'D:\\other\\page.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'x' } as never))).toEqual([])
  await edit($, 'C:\\work\\src\\Page.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'y' } as never))).toEqual([DESIGN_CHECK_NOTE])
  // Once per prompt.
  await edit($, 'C:\\work\\src\\style.css')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'z' } as never))).toEqual([])
  expect((await muka($, 'modes')).text).toMatch(/design: 🎨 Design · skill muka:design · checked: 1 ·/)
  // The next prompt brings it again.
  await newPrompt($, 't2')
  await edit($, 'C:\\work\\src\\style.css')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'w' } as never))).toEqual([DESIGN_CHECK_NOTE])
  // Listed under Alerts.
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-notes' })
  expect(await ui.find({ type: 'Text', text: /Design mode: edited style\.css without loading muka:design/ })).toBeDefined()
  await ui.unmount()
})

test('the design check stays quiet after a Skill call for muka:design while the mode is on, and per agent', async ($, on) => {
  engine(on, { modesOn: ['design'], rulesOff: ['size'] })
  await start($)
  await $.agent.spawn({ subagentType: 'builder', description: 'Build', prompt: BRIEF, model: 'sonnet' } as never)
  await $.tool.call({ tool: 'Skill', skill: 'muka:design' } as never)
  await edit($, 'C:\\work\\src\\Page.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'x' } as never))).toEqual([])
  // The helper has not loaded it: it hears the note on its own next step, Main does not.
  await edit($, 'C:\\work\\src\\Card.vue', 'agent-1')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'y' } as never))).toEqual([])
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'y', agentId: 'agent-1' } as never))).toEqual([DESIGN_CHECK_NOTE])
  // A skill of someone else's that happens to be called design is not Muka's.
  await $.tool.call({ tool: 'Skill', skill: 'design', agentId: 'agent-1' } as never)
  await newPrompt($, 't2')
  await edit($, 'C:\\work\\src\\Card.vue', 'agent-1')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'z', agentId: 'agent-1' } as never))).toEqual([DESIGN_CHECK_NOTE])
  await $.tool.call({ tool: 'Skill', skill: 'muka:design', agentId: 'agent-1' } as never)
  await newPrompt($, 't3')
  await edit($, 'C:\\work\\src\\Card.vue', 'agent-1')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'w', agentId: 'agent-1' } as never))).toEqual([])
  // Off: no check at all.
  await muka($, 'mode design off')
  await start($)
  await edit($, 'C:\\work\\src\\Other.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'q' } as never))).toEqual([])
  // A Skill call while the mode was off only read the stub: it does not count once the mode is on.
  await $.tool.call({ tool: 'Skill', skill: 'muka:design' } as never)
  await muka($, 'mode design on')
  await edit($, 'C:\\work\\src\\Other.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'r' } as never))).toEqual([DESIGN_CHECK_NOTE])
})

test("a typed /muka:design counts as loaded for Main; one read inside a helper's Skill call or a helper's start does not", async ($, on) => {
  const seen = engine(on, { modesOn: ['design'], rulesOff: ['size'] })
  on('skill.prompt', (_, e) => ({ text: e.text }))
  await start($)
  const typed = () => $.skill.prompt({ skill: 'muka:design', text: 'THE SKILL', pluginName: 'muka' } as never)
  seen.skillRead = typed
  // A helper starts with the skill preloaded, then loads it again with the Skill tool: neither is Main's.
  await $.agent.spawn({ subagentType: 'builder', description: 'Build', prompt: BRIEF, model: 'sonnet' } as never)
  await $.tool.call({ tool: 'Skill', skill: 'muka:design', agentId: 'agent-1' } as never)
  await edit($, 'C:\\work\\src\\Page.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'x' } as never))).toEqual([DESIGN_CHECK_NOTE])
  // You type /muka:design: the engine expands it with no Skill call and no helper start around it.
  await typed()
  await newPrompt($, 't2')
  await edit($, 'C:\\work\\src\\Page.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'y' } as never))).toEqual([])
  // Typed while the mode is off, it read the stub: that does not count once the mode is on.
  await muka($, 'mode design off')
  await start($)
  await typed()
  await muka($, 'mode design on')
  await edit($, 'C:\\work\\src\\Other.tsx')
  expect(ctxOf(await $.tool.call({ tool: 'Grep', pattern: 'z' } as never))).toEqual([DESIGN_CHECK_NOTE])
})

test('skill.prompt: a Muka mode skill reads as an off stub while its mode is off, and as itself when on', async ($, on) => {
  engine(on)
  on('skill.prompt', (_, e) => ({ text: e.text }))
  await start($)
  const call = (skill: string, pluginName?: string) =>
    $.skill.prompt({ skill, text: 'THE SKILL', ...(pluginName ? { pluginName } : {}) } as never) as Promise<{ text: string }>
  expect((await call('muka:design', 'muka')).text).toBe(modeOffStub(MODES[0]!))
  expect((await call('architecture', 'muka')).text).toBe(modeOffStub(MODES[1]!))
  // Another plugin's skill of the same name, and Muka's other skills, are left alone.
  expect((await call('design', 'other')).text).toBe('THE SKILL')
  expect((await call('muka:helpers', 'muka')).text).toBe('THE SKILL')
  await muka($, 'mode design on')
  expect((await call('muka:design', 'muka')).text).toBe('THE SKILL')
})

test('/muka and /muka modes print the modes', async ($, on) => {
  engine(on)
  await start($)
  expect((await muka($, '')).text).toContain('- Modes: none on (/muka modes, /muka mode <id> on|off)')
  await muka($, 'mode design on')
  expect((await muka($, '')).text).toContain('- Modes: 🎨 Design (/muka modes')
  const list = (await muka($, 'modes')).text
  expect(list).toMatch(/^Muka modes \(off unless you switch them on, kept across chats\); 1 of 3 switched on:/)
  expect(list).toMatch(/- ON  design: 🎨 Design · skill muka:design · checked: 0 · /)
  expect(list).toMatch(/- OFF architecture: 🏛 Architecture · skill muka:architecture · /)
  expect(list).not.toMatch(/architecture: .*checked/)
  expect((await muka($, 'mode')).text).toBe(list)
})

test('the Menu has a Modes group and a Modes list button; the toggles flip', async ($, on) => {
  const seen = engine(on)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-menu' })
  expect(await ui.find({ type: 'Text', text: 'Modes' })).toBeDefined()
  const state = async (id: string) => {
    const b = (await ui.find({ type: 'Button', key: `menu-mode-${id}` }))!
    return `${String(b.props.label)}|${String(b.props.variant)}`
  }
  expect(await state('design')).toBe('🎨 Design: off|secondary')
  await ui.press({ key: 'menu-mode-design' })
  expect(await state('design')).toBe('🎨 Design: on|primary')
  expect(seen.stored.modesOn).toEqual(['design'])
  await ui.press({ key: 'menu-mode-architecture' })
  expect(await state('architecture')).toBe('🏛 Architecture: on|primary')
  await ui.press({ key: 'menu-mode-analysis' })
  expect(await state('analysis')).toBe('🔎 Analysis: on|primary')
  await ui.press({ key: 'menu-mode-design' })
  expect(await state('design')).toBe('🎨 Design: off|secondary')
  await ui.press({ key: 'menu-info-modes' })
  expect(await ui.find({ type: 'Markdown', text: /Muka modes \(off unless/ })).toBeDefined()
  await ui.unmount()
})

test('the Bridge has a Modes row of toggles', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true } as never)
  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const look = async (key: string) => (await desk.find({ type: 'Button', key }))?.props
  expect(await desk.find({ type: 'Text', text: 'Modes' })).toBeDefined()
  expect(String((await look('ctl-mode-design'))?.label)).toBe('🎨 Design: off')
  await desk.press({ key: 'ctl-mode-design' })
  expect(String((await look('ctl-mode-design'))?.label)).toBe('🎨 Design: on')
  expect((await look('ctl-mode-design'))?.variant).toBe('primary')
  expect(seen.stored.modesOn).toEqual(['design'])
  expect(String((await look('ctl-mode-architecture'))?.label)).toBe('🏛 Architecture: off')
  expect(String((await look('ctl-mode-analysis'))?.label)).toBe('🔎 Analysis: off')
  await desk.press({ key: 'ctl-mode-design' })
  expect(String((await look('ctl-mode-design'))?.label)).toBe('🎨 Design: off')
  await desk.unmount()
})

test('the Rules tab uses checkbox labels and lists the modes with their own switches', async ($, on) => {
  const seen = engine(on)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-rules' })
  expect(String((await ui.find({ type: 'Button', key: 'rule-models' }))!.props.label)).toBe('☑ Models')
  await ui.press({ key: 'rule-models' })
  expect(String((await ui.find({ type: 'Button', key: 'rule-models' }))!.props.label)).toBe('☐ Models')
  expect(await ui.find({ type: 'Text', text: 'Modes' })).toBeDefined()
  expect(String((await ui.find({ type: 'Button', key: 'mode-design' }))!.props.label)).toBe('☐ 🎨 Design')
  await ui.press({ key: 'mode-design' })
  expect(String((await ui.find({ type: 'Button', key: 'mode-design' }))!.props.label)).toBe('☑ 🎨 Design')
  expect(seen.stored.modesOn).toEqual(['design'])
  await ui.unmount()
})
