import { expect, mock, test } from 'claude-code/testing'

import { maskWebhook, webhookBody, webhookOf, webhookRequest } from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const T0 = 1_800_000_000_000
const NTFY = 'https://ntfy.sh/My-Secret-Topic-9x'

test('webhookOf takes https addresses with a real host and nothing else', () => {
  expect(webhookOf(NTFY)).toBe(NTFY)
  expect(webhookOf(`  ${NTFY}  `)).toBe(NTFY)
  expect(webhookOf('https://hooks.slack.com/services/T0/B0/abc')).toBe('https://hooks.slack.com/services/T0/B0/abc')
  expect(webhookOf('https://alerts.example.org:8443/in')).toBe('https://alerts.example.org:8443/in')
  for (const bad of ['http://ntfy.sh/topic', 'ntfy.sh/topic', 'https://localhost/x', 'https://', 'https://ntfy.sh/a b', 'ftp://ntfy.sh/x', '', undefined, 5, null]) {
    expect(webhookOf(bad)).toBeUndefined()
  }
})

test('the address is never shown whole: only its host', () => {
  expect(maskWebhook(NTFY)).toBe('ntfy.sh/…')
  expect(maskWebhook(NTFY)).not.toContain('Secret')
  expect(maskWebhook('https://Hooks.Slack.com/services/T0/B0/abc')).toBe('hooks.slack.com/…')
})

test('each service gets its own shape; a look-alike host gets the plain one', () => {
  const ntfy = webhookRequest(NTFY, 'Muka', 'A task finished', T0)
  expect(ntfy.body).toBe('A task finished')
  expect(ntfy.headers.Title).toBe('Muka')
  expect(JSON.parse(webhookRequest('https://discord.com/api/webhooks/1/x', 'Muka', 'hi', T0).body)).toEqual({ content: '**Muka**: hi', allowed_mentions: { parse: [] } })
  expect(JSON.parse(webhookRequest('https://hooks.slack.com/services/a', 'Muka', 'hi', T0).body)).toEqual({ text: '*Muka*: hi' })
  // A host that only contains a service's name is not that service.
  expect(JSON.parse(webhookRequest('https://notntfy.sh.example.com/x', 'Muka', 'hi', T0).body)).toEqual({ title: 'Muka', body: 'hi', source: 'Muka', at: T0 })
  expect(JSON.parse(webhookRequest('https://evil-discord.com/x', 'Muka', 'hi', T0).body)).toEqual({ title: 'Muka', body: 'hi', source: 'Muka', at: T0 })
})

test('an alert says only what happened unless the words are asked for, and then secrets are masked', () => {
  expect(webhookBody('A task finished after 3m', 'Shop', 'deploy with token=abc123secret', false)).toBe('A task finished after 3m')
  const withText = webhookBody('A task finished after 3m', 'Shop', 'deploy with token=abc123secret', true)
  expect(withText).toContain('(Shop)')
  expect(withText).toContain('deploy with')
  expect(withText).not.toContain('abc123secret')
  expect(webhookBody('x', 'P', 'y'.repeat(900), true).length).toBeLessThanOrEqual(240)
})

// ---------------------------------------------------------------------------
// Through the engine.

type Sent = { url: string; method?: string; headers?: Record<string, string>; body?: unknown; redirect?: string }
const engine = (on: On, store: Record<string, unknown> = {}, ok = true) => {
  const sent: Sent[] = []
  mock.store(on, store)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on, { now: T0 })
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('ui.notify', () => ({ value: undefined }) as never)
  on('audio.play', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.context', (_, e) => ({ blocks: e.blocks }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer, usage: e.usage }))
  on('fs.write', () => ({ value: undefined }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  on('http.fetch', (_, e) => {
    const c = e as unknown as { url: string; init?: Omit<Sent, 'url'> }
    sent.push({ url: c.url, ...(c.init ?? {}) })
    return { value: { status: ok ? 200 : 500, ok, headers: {}, text: '' } } as never
  })
  return { sent }
}
const start = async ($: Engine) => {
  await $.session.start({ cwd: 'C:\\work\\Shop', surface: 'terminal', isInteractive: true } as never)
}
const muka = ($: Engine, args: string) => $.command.run({ command: 'muka', args } as never)
/** A prompt of Main's that ran this long. */
const longTurn = async ($: Engine, text: string, durationMs: number) => {
  await $.turn.start({ turnId: 't', text } as never)
  await $.turn.complete({ answer: 'ok', durationMs, isAborted: false, turnId: 't', reason: 'answer' } as never)
  // The send is not awaited by the hook: let it run.
  await new Promise(r => setTimeout(r, 0))
}

test('off by default: nothing leaves the computer, and /muka says so', async ($, on) => {
  const { sent } = engine(on)
  await start($)
  expect((await muka($, '')).text).toContain('- Webhook: off')
  await longTurn($, 'build the thing', 300_000)
  expect(sent).toEqual([])
  expect((await muka($, 'webhook test')).text).toMatch(/webhook is off/)
  expect(sent).toEqual([])
})

test('/muka webhook sets it with the address as typed, shows only the host, and a long task sends a plain alert', async ($, on) => {
  const { sent } = engine(on)
  await start($)
  expect((await muka($, 'webhook http://ntfy.sh/x')).text).toMatch(/not an https address/)
  const set = (await muka($, `webhook ${NTFY}`)).text
  expect(set).toContain('ntfy.sh/…')
  expect(set).not.toContain('Secret')
  const status = (await muka($, '')).text
  expect(status).toContain('- Webhook: on, to ntfy.sh/…')
  expect(status).not.toContain('My-Secret-Topic')

  // A short task sends nothing; a long one sends one alert with no project name and no words.
  await longTurn($, 'fix the typo', 5_000)
  expect(sent).toEqual([])
  await longTurn($, 'ship the checkout with password=hunter2', 300_000)
  expect(sent).toHaveLength(1)
  expect(sent[0]!.url).toBe(NTFY)
  expect(sent[0]!.method).toBe('POST')
  expect(String(sent[0]!.body)).toMatch(/^A task finished after /)
  expect(String(sent[0]!.body)).not.toMatch(/Shop|checkout|hunter2/)
})

test('/muka webhook text on adds the project and the words, with secrets masked; it has its own switch, apart from pings', async ($, on) => {
  const { sent } = engine(on, { webhook: NTFY, webhookText: true })
  await start($)
  await longTurn($, 'ship the checkout with password=hunter2', 300_000)
  expect(sent).toHaveLength(1)
  const body = String(sent[0]!.body)
  expect(body).toContain('(Shop)')
  expect(body).toContain('ship the checkout')
  expect(body).not.toContain('hunter2')

  // Pings off stops the sound and the notification, not the webhook the owner set.
  await muka($, 'ping off')
  await longTurn($, 'another long one', 300_000)
  expect(sent).toHaveLength(2)
  // Its own switch stops it.
  await muka($, 'webhook off')
  await longTurn($, 'a third long one', 300_000)
  expect(sent).toHaveLength(2)
})

test('/muka webhook test says whether it got through; /muka webhook off clears the address', async ($, on) => {
  const { sent } = engine(on, { webhook: NTFY }, false)
  await start($)
  expect((await muka($, 'webhook test')).text).toMatch(/did not get through to ntfy\.sh\/…/)
  expect(sent).toHaveLength(1)
  expect(String(sent[0]!.body)).toBe('Test alert from Muka')
  expect((await muka($, 'webhook off')).text).toMatch(/webhook off/)
  expect((await muka($, 'webhook test')).text).toMatch(/webhook is off/)
  expect(sent).toHaveLength(1)
  expect((await muka($, 'webhook')).text).toMatch(/webhook is off/)
})

test('a stored address that is not https is ignored', async ($, on) => {
  const { sent } = engine(on, { webhook: 'http://ntfy.sh/plain' })
  await start($)
  expect((await muka($, '')).text).toContain('- Webhook: off')
  await longTurn($, 'build the thing', 300_000)
  expect(sent).toEqual([])
})
