// Tests for tools/approved-clip.mjs. Run: node --test tools/tests/
import test from 'node:test'
import assert from 'node:assert/strict'

import { chunkFrames, frameBody, frameSvg, shortHex, SVG_MAX } from '../approved-clip.mjs'

test('chunkFrames keeps each file at or under the limit and every frame in order', () => {
  const bodies = ['aaaa', 'bbbb', 'cccc', 'dddddddddd']
  const parts = chunkFrames(bodies, 10)
  assert.deepEqual(parts, [['aaaa', 'bbbb'], ['cccc'], ['dddddddddd']])
  assert.deepEqual(parts.flat(), bodies)
})

test('shortHex rounds each channel to 4 bits', () => {
  assert.equal(shortHex(255, 0, 0), '#f00')
  assert.equal(shortHex(0, 0, 0), '#000')
  assert.equal(shortHex(136, 136, 136), '#888')
})

test('frameBody joins a row of one colour into one run, one path per colour', () => {
  // 3x2: top row all red, bottom row red, green, green.
  const rgb = Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 255, 0, 0, 255, 0])
  const body = frameBody(rgb, 3, 2)
  assert.equal(body, '<path fill="#f00" d="M0 0h3v1h-3zM0 1h1v1h-1z"/><path fill="#0f0" d="M1 1h2v1h-2z"/>')
})

test('a worst case 96x54 frame (no two neighbours alike) stays under the size the panel accepts', () => {
  const w = 96
  const h = 54
  const rgb = new Uint8Array(w * h * 3)
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = (i * 37) % 256
    rgb[i * 3 + 1] = (i * 91) % 256
    rgb[i * 3 + 2] = (i * 53) % 256
  }
  const svg = frameSvg(frameBody(rgb, w, h), w, h)
  assert.ok(svg.length < SVG_MAX, `${svg.length} characters`)
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54"'))
})
