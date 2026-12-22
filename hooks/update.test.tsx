import { expect, mock, test } from 'claude-code/testing'

import {
  UPDATE_BRANCH,
  UPDATE_URL,
  changelogSince,
  compareVersions,
  credentialHelper,
  gitArgv,
  installKind,
  ownerOf,
  parseDiff,
  safePath,
  versionFrom,
} from './register'

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]

const SHA = 'a'.repeat(40)
const OLD = 'b'.repeat(40)
const HOME = 'C:/Users/tester'
const LAST = `${HOME}/.claude/backups/muka-update-last.json`
const LOG = '# Changelog\n\n## 1.2.0 - 2027-01-01\n\n- A newer thing.\n\n## 1.1.0\n\n- The thing you have.\n'

test('versions are read from plugin.json and compared by their numbers', () => {
  expect(versionFrom('{"version":"1.10.2"}')).toBe('1.10.2')
  expect(versionFrom('{"version":"1.0; rm -rf /"}')).toBeUndefined()
  expect(versionFrom('{}')).toBeUndefined()
  expect(versionFrom('not json')).toBeUndefined()
  expect(compareVersions('1.10.0', '1.9.9')).toBe(1)
  expect(compareVersions('1.1', '1.1.0')).toBe(0)
  expect(compareVersions('1.0.9', '1.1.0')).toBe(-1)
})

test('the install kind: a marketplace copy, a git clone, or a plain folder', () => {
  expect(installKind('C:\\Users\\t\\.claude\\plugins\\cache\\muka\\muka\\1.1.0', false)).toBe('cache')
  expect(installKind('/home/t/.claude/plugins/cache/muka/muka/1.1.0', true)).toBe('cache')
  expect(installKind('/home/t/muka', true)).toBe('clone')
  expect(installKind('C:/Users/t/.claude/mods/muka', false)).toBe('folder')
})

test('the repository is fixed, and only a plain owner name enters the helper line', () => {
  expect(UPDATE_URL).toBe('https://github.com/MulhamKassab/muka')
  expect(UPDATE_BRANCH).toBe('main')
  expect(ownerOf(UPDATE_URL)).toBe('MulhamKassab')
  expect(ownerOf('https://github.com/a;rm -rf ~/muka')).toBeUndefined()
  expect(ownerOf('https://github.com/$(id)/muka')).toBeUndefined()
  expect(ownerOf('https://evil.example/MulhamKassab/muka')).toBeUndefined()
  expect(ownerOf(`https://github.com/${'a'.repeat(40)}/muka`)).toBeUndefined()
  expect(credentialHelper('MulhamKassab')).toContain('gh auth token --user MulhamKassab')
  for (const bad of ['', '-x', 'a b', 'a;b', 'a`b`', '$(id)', 'a"b']) expect(() => credentialHelper(bad)).toThrow(/not a safe name/)
})

test('git commands name the update folder, the plugin folder and the helper only when asked', () => {
  expect(gitArgv({ gitDir: '/g' }, 'rev-parse', 'FETCH_HEAD')).toEqual(['git', '--git-dir', '/g', 'rev-parse', 'FETCH_HEAD'])
  expect(gitArgv({ gitDir: '/g', workTree: '/w', helper: 'H' }, 'fetch')).toEqual([
    'git', '-c', 'credential.helper=', '-c', 'credential.helper=H', '--git-dir', '/g', '--work-tree', '/w', 'fetch',
  ])
})

test('diff-files output is read by its NULs, and a path outside the folder is refused', () => {
  expect(parseDiff('M\0hooks/register.tsx\0D\0a file.txt\0')).toEqual([
    { status: 'M', path: 'hooks/register.tsx' },
    { status: 'D', path: 'a file.txt' },
  ])
  expect(parseDiff('')).toEqual([])
  for (const bad of ['../x', 'a/../../x', 'a\\..\\x', '/etc/passwd', 'C:/x', '\\\\host\\x']) {
    expect(safePath(bad)).toBe(false)
    expect(() => parseDiff(`M\0${bad}\0`)).toThrow(/outside the plugin folder/)
  }
  expect(safePath('a..b/c')).toBe(true)
})

test('the changelog lines shown are those above the installed version, at most 12', () => {
  expect(changelogSince(LOG, '1.1.0')).toEqual(['## 1.2.0 - 2027-01-01', '- A newer thing.'])
  expect(changelogSince(LOG, '1.2.0')).toEqual([])
  const long = `## 2.0.0\n${Array.from({ length: 30 }, (_, i) => `- line ${i}`).join('\n')}`
  expect(changelogSince(long, '1.0.0')).toHaveLength(12)
})

type Opts = {
  installed?: string
  remote?: string
  diff?: string
  gone?: string
  hasGit?: boolean
  fetchFails?: boolean
  rejects?: boolean
  checkoutFails?: boolean
  hasRef?: boolean
}

/** A fake disk and a fake git. `log` holds every write, copy, removal and git command, in order. */
const engine = (on: On, o: Opts = {}) => {
  const files = new Map<string, string>()
  const log: string[] = []
  const runs: { argv: string[]; env?: Record<string, string>; timeoutMs?: number; cwd?: string }[] = []
  const norm = (p: unknown) => String(p).replace(/\\/g, '/')
  mock.store(on)
  mock.env(on, { USERPROFILE: 'C:\\Users\\tester' })
  mock.clock(on)
  on('session.surfaces', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'muka' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('fs.read', (_, e) => {
    const p = norm((e as { path: string }).path)
    const v = files.get(p) ?? (p.endsWith('/.claude-plugin/plugin.json') ? JSON.stringify({ version: o.installed ?? '1.1.0' }) : undefined)
    if (v === undefined) throw new Error('ENOENT')
    return { value: v } as never
  })
  on('fs.exists', (_, e) => {
    const p = norm((e as { path: string }).path)
    const isThere = p.endsWith('/.git') ? !!o.hasGit : p.endsWith('/old.txt') || p.endsWith('/new.txt') || files.has(p)
    return { value: isThere } as never
  })
  on('fs.write', (_, e) => {
    const { path, text } = e as { path: string; text: string }
    files.set(norm(path), text)
    log.push(`write ${norm(path)}`)
    return { value: undefined } as never
  })
  on('process.run', (_, e) => {
    const { argv, init } = e as never as { argv: string[]; init?: { env?: Record<string, string>; timeoutMs?: number; cwd?: string } }
    const { env, timeoutMs, cwd } = init ?? {}
    runs.push({ argv: [...argv], env, timeoutMs, cwd })
    if (o.rejects) throw new Error('spawn git ENOENT')
    const has = (w: string) => argv.includes(w)
    const out = (stdout: string, exitCode = 0, stderr = '') => ({ value: { exitCode, stdout, stderr } }) as never
    const verb = ['init', 'fetch', 'rev-parse', 'read-tree', 'update-index', 'diff-files', 'diff', 'show', 'checkout-index', 'update-ref', 'add', 'rm'].find(has)!
    // A backup, restore or removal (its own index) names its folder and files.
    const tree = argv[argv.indexOf('--work-tree') + 1]!
    const files = argv.includes('--') ? argv.slice(argv.indexOf('--') + 1) : []
    log.push(env?.GIT_INDEX_FILE ? [verb, tree.includes('/backups/') ? 'backup' : 'plugin', ...files].join(' ') : `git ${verb}`)
    if (verb === 'fetch' && o.fetchFails) return out('', 128, 'remote: Repository not found.\n')
    if (verb === 'checkout-index' && !env?.GIT_INDEX_FILE && o.checkoutFails) return out('', 1, 'unable to create file\n')
    if (verb === 'rev-parse') return has('--verify') ? (o.hasRef ? out(`${OLD}\n`) : out('', 1)) : out(`${SHA}\n`)
    if (verb === 'diff-files') return out(o.diff ?? '')
    if (verb === 'diff') return out(o.gone ?? '')
    if (verb === 'show') return out(argv.at(-1)!.endsWith('plugin.json') ? JSON.stringify({ version: o.remote ?? '1.2.0' }) : LOG)
    return out('')
  })
  return { files, log, runs }
}

const muka = async ($: Engine, args: string): Promise<string> => (await $.command.run({ command: 'muka', args } as never)).text ?? ''
const start = ($: Engine) => $.session.start({ cwd: 'C:\\work', surface: 'desktop', isInteractive: true } as never)
/** Everything that touches the disk outside the update's git folder. */
const writes = (log: string[]) => log.filter(l => /^(write|add|rm|checkout-index|read-tree) /.test(l) || l === 'git checkout-index')

test('/muka version and the status line show the installed version', async ($, on) => {
  engine(on)
  await start($)
  expect(await muka($, 'version')).toMatch(/^Muka 1\.1\.0\./)
  expect(await muka($, 'status')).toContain('- Version: 1.1.0 (/muka version, /muka update)')
})

test('a check that finds nothing says up to date, with git run safely', async ($, on) => {
  const { log, runs } = engine(on, { remote: '1.1.0' })
  await start($)
  expect(await muka($, 'update')).toBe('Muka is up to date: version 1.1.0, the same files as GitHub.')
  expect(writes(log)).toEqual([])
  for (const r of runs) {
    expect(r.argv[0]).toBe('git')
    expect(r.cwd).toBe(HOME)
    expect(r.env).toMatchObject({ GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', NoDefaultCurrentDirectoryInExePath: '1' })
    expect(r.timeoutMs).toBe(r.argv.includes('fetch') ? 60_000 : 30_000)
  }
  const fetch = runs.find(r => r.argv.includes('fetch'))!
  expect(fetch.argv.slice(-2)).toEqual([UPDATE_URL, 'main'])
  expect(fetch.argv).toContain(`${HOME}/.claude/muka/update/repo.git`)
  expect(log).toContain('git update-ref')
})

test('a check with differences lists the files, both versions, the changes and how to apply', async ($, on) => {
  const many = Array.from({ length: 10 }, (_, i) => `M\0f${i}.txt\0`).join('')
  const { log } = engine(on, { diff: many })
  await start($)
  const text = await muka($, 'update https://evil.example/x main')
  expect(text).toMatch(/Use \/muka update to check/)
  const found = await muka($, 'update')
  expect(found).toContain('10 files differ from GitHub: f0.txt, f1.txt, f2.txt, f3.txt, f4.txt, f5.txt, f6.txt, f7.txt and 2 more.')
  expect(found).toContain('Installed version 1.1.0, GitHub version 1.2.0.')
  expect(found).toContain('- A newer thing.')
  expect(found).not.toContain('The thing you have')
  expect(found).toContain('/muka update now')
  expect(writes(log)).toEqual([])
  expect(log).not.toContain('git checkout-index')
  expect(log).not.toContain('git update-ref')
})

test('apply backs up and records before it changes anything, and undo puts it back', async ($, on) => {
  const { files, log } = engine(on, { diff: 'M\0README.md\0D\0new.txt\0', gone: 'old.txt\0', hasRef: true })
  await start($)
  const done = await muka($, 'update now')
  expect(done).toContain('Muka updated from 1.1.0 to 1.2.0: 1 replaced, 1 added, 1 removed.')
  expect(done).toContain('/reload-plugins')
  // The backup: the folder is made, the files are read from the plugin and written to the backup.
  const steps = writes(log).filter(l => !l.startsWith('read-tree'))
  expect(steps.map(l => l.replace(/muka-update-[^/]*\d[^/]*\//, '').replace(`${HOME}/.claude/backups/`, ''))).toEqual([
    'write muka-update-record.json',
    'add plugin README.md old.txt',
    'checkout-index backup',
    'write muka-update-last.json',
    'add plugin old.txt',
    'rm plugin old.txt',
    'git checkout-index',
    // The record again, now marked done.
    'write muka-update-last.json',
  ])
  const record = JSON.parse(files.get(LAST)!)
  expect(record).toMatchObject({ from: '1.1.0', to: '1.2.0', previousRef: OLD, replaced: ['README.md'], added: ['new.txt'], removed: ['old.txt'] })
  // Marked done once every file is in place.
  expect(record.doneAt).toBeDefined()
  // The fake git writes no files: the new plugin.json is put there by hand.
  files.set(`${record.root}/.claude-plugin/plugin.json`, JSON.stringify({ version: '1.2.0' }))

  log.length = 0
  const undone = await muka($, 'update undo')
  expect(undone).toContain('back to version 1.1.0')
  expect(writes(log).filter(l => !l.startsWith('read-tree') && !l.startsWith('write'))).toEqual([
    'add backup README.md old.txt',
    'checkout-index plugin',
    'add plugin new.txt',
    'rm plugin new.txt',
  ])
  expect(JSON.parse(files.get(LAST)!).undoneAt).toBeDefined()
  expect(await muka($, 'update undo')).toBe('The last update was already undone.')
})

test('with nothing to undo, or a record that names another place, nothing is changed', async ($, on) => {
  const { files, log } = engine(on)
  await start($)
  expect(await muka($, 'update undo')).toBe('There is no update to undo.')
  files.set(LAST, JSON.stringify({ root: 'C:/elsewhere', backup: 'x', replaced: ['a'], added: [], removed: [] }))
  expect(await muka($, 'update undo')).toContain('another copy')
  expect(writes(log)).toEqual([])
})

test('an undo record whose backup folder is not one of Muka\'s is refused', async ($, on) => {
  const { files, log } = engine(on, { diff: 'M\0README.md\0' })
  await start($)
  await muka($, 'update now')
  const record = JSON.parse(files.get(LAST)!)
  for (const backup of [`${HOME}/.claude/backups/muka-update-x/../../../elsewhere`, `${HOME}/elsewhere`]) {
    files.set(LAST, JSON.stringify({ ...record, backup }))
    log.length = 0
    expect(await muka($, 'update undo')).toContain('unknown backup folder')
    expect(writes(log)).toEqual([])
  }
})

test('a check says that applying also replaces a change made here by hand', async ($, on) => {
  engine(on, { diff: 'M\0README.md\0' })
  await start($)
  expect(await muka($, 'update')).toContain('a change you made here by hand is replaced too')
})

test('a git clone is only checked: nothing is written', async ($, on) => {
  const { log } = engine(on, { hasGit: true, diff: 'M\0README.md\0' })
  await start($)
  for (const args of ['update', 'update now']) {
    const text = await muka($, args)
    expect(text).toContain('This copy is a git clone')
    expect(text).toContain('pull')
  }
  expect(writes(log)).toEqual([])
  expect(log).not.toContain('git checkout-index')
  expect(log).not.toContain('git update-ref')
})

test('a copy newer than GitHub is not replaced', async ($, on) => {
  const { log } = engine(on, { installed: '1.3.0', diff: 'M\0README.md\0' })
  await start($)
  expect(await muka($, 'update now')).toContain('newer than GitHub')
  expect(writes(log)).toEqual([])
})

test('a path that leaves the folder stops the update before anything is written', async ($, on) => {
  const { log } = engine(on, { diff: 'M\0../../settings.json\0' })
  await start($)
  const text = await muka($, 'update now')
  expect(text).toContain('outside the plugin folder')
  expect(writes(log)).toEqual([])
  expect(log).not.toContain('git checkout-index')
})

test('a failed fetch is said in plain words with the manual steps', async ($, on) => {
  const { log } = engine(on, { fetchFails: true })
  await start($)
  const text = await muka($, 'update now')
  expect(text).toContain('Muka could not update: git fetch failed: remote: Repository not found.')
  expect(text).toContain('gh auth login')
  expect(text).toContain(`git clone ${UPDATE_URL}`)
  expect(writes(log)).toEqual([])
})

test('when git cannot run at all, the check says so, and the next one still runs', async ($, on) => {
  engine(on, { rejects: true })
  await start($)
  for (let i = 0; i < 2; i++) {
    const text = await muka($, 'update')
    expect(text).toContain('Muka could not check for updates:')
    expect(text).toContain('https://git-scm.com')
  }
})

test('an update that stops part way points at the backup', async ($, on) => {
  const { files } = engine(on, { diff: 'M\0README.md\0', checkoutFails: true })
  await start($)
  const text = await muka($, 'update now')
  expect(text).toContain('stopped part way')
  expect(text).toContain('/muka update undo')
  expect(JSON.parse(files.get(LAST)!).replaced).toEqual(['README.md'])
  expect(JSON.parse(files.get(LAST)!).doneAt).toBeUndefined()
})

test('an update that stopped part way is undone before another one may start', async ($, on) => {
  const { files, log } = engine(on, { diff: 'M\0README.md\0M\0INSTALL.md\0', checkoutFails: true })
  await start($)
  await muka($, 'update now')
  const first = files.get(LAST)!
  // A second try would back up a mix of old and new files and replace the record of the first.
  log.length = 0
  const again = await muka($, 'update now')
  expect(again).toContain('stopped part way and has not been undone')
  expect(again).toContain('/muka update undo')
  expect(writes(log)).toEqual([])
  expect(files.get(LAST)).toBe(first)
  // The undo puts back everything the first try was replacing, whatever version the folder now says.
  const undone = await muka($, 'update undo')
  expect(undone).toContain('Update undone')
  expect(writes(log).filter(l => l.startsWith('add '))).toEqual(['add backup README.md INSTALL.md'])
  // Undone: the next update starts.
  log.length = 0
  expect(await muka($, 'update now')).toContain('stopped part way:')
  expect(writes(log).some(l => l.startsWith('add plugin'))).toBe(true)
})

test('an undo is refused when the installed version is no longer the one that update installed', async ($, on) => {
  const { files, log } = engine(on, { diff: 'M\0README.md\0' })
  await start($)
  await muka($, 'update now')
  const record = JSON.parse(files.get(LAST)!)
  // Installed by hand since: a newer version than the update's.
  files.set(`${record.root}/.claude-plugin/plugin.json`, JSON.stringify({ version: '1.3.0' }))
  log.length = 0
  const text = await muka($, 'update undo')
  expect(text).toContain('is now version 1.3.0, not the 1.2.0 that update installed')
  expect(writes(log)).toEqual([])
  expect(JSON.parse(files.get(LAST)!).undoneAt).toBeUndefined()
})

test('the Menu checks, then offers the new version behind a second press', async ($, on) => {
  const { log } = engine(on, { diff: 'M\0README.md\0' })
  await start($)
  await muka($, 'menu')
  const ui = await $.ui.mount({
    plugin: 'muka',
    component: 'Pane',
    requestId: 'muka',
    surface: 'desktop',
    props: { title: 'Muka', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  } as never)
  expect(await ui.find({ key: 'menu-update-now' })).toBeUndefined()
  await ui.press({ key: 'menu-update-check' })
  expect(String((await ui.find({ key: 'menu-update-now' }))!.props.label)).toBe('Update to 1.2.0')
  await ui.press({ key: 'menu-update-now' })
  expect(log).not.toContain('git checkout-index')
  await ui.press({ key: 'menu-update-now' })
  expect(log).toContain('git checkout-index')
  expect(await ui.find({ key: 'menu-update-now' })).toBeUndefined()
  await ui.unmount()
})
