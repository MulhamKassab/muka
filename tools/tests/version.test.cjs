// A marketplace copy only updates when the version changes, so the two files must agree.
// Plain node, because a hook test cannot read the plugin's own files.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..', '..')

test('the top version in CHANGELOG.md is the one in plugin.json', () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'))
  const top = /^## +(\d+(?:\.\d+)*)/m.exec(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'))
  assert.ok(top, 'CHANGELOG.md has no version heading')
  assert.strictEqual(top[1], plugin.version)
})
