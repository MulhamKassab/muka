// Tests for the arithmetic in skills/design/floors.js. Run: node --test tools/tests/
// The page checks need a real browser: open tools/tests/floors-fixture.html in one, paste floors.js
// into it, and compare the result with the list at the top of that file.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

const { parseColor, over, contrast, FLOOR } = require(path.join(__dirname, '..', '..', 'skills', 'design', 'floors.js'))
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`)

test('colours as a browser reports them', () => {
  assert.deepEqual(parseColor('rgb(255, 0, 0)'), [255, 0, 0, 1])
  assert.deepEqual(parseColor('rgba(0, 0, 0, 0.5)'), [0, 0, 0, 0.5])
  assert.deepEqual(parseColor('rgb(10 20 30 / 50%)'), [10, 20, 30, 0.5])
  assert.deepEqual(parseColor('color(srgb 1 0.5 0 / 0.25)'), [255, 127.5, 0, 0.25])
  assert.deepEqual(parseColor('rgba(0, 0, 0, 0)'), [0, 0, 0, 0])
  // A colour space this script does not convert is not guessed at.
  assert.equal(parseColor('oklch(0.7 0.1 200)'), null)
  assert.equal(parseColor('color(display-p3 1 0 0)'), null)
  assert.equal(parseColor('transparent'), null)
})

test('contrast ratios match the published ones', () => {
  const white = [255, 255, 255, 1]
  const black = [0, 0, 0, 1]
  near(contrast(black, white), 21)
  near(contrast(white, black), 21)
  near(contrast(white, white), 1)
  // #767676 on white is the well-known 4.54:1; #777777 just misses 4.5.
  near(contrast([118, 118, 118, 1], white), 4.54)
  assert.ok(contrast([119, 119, 119, 1], white) < FLOOR.contrast)
})

test('a see-through colour is mixed with what is under it', () => {
  assert.deepEqual(over([0, 0, 0, 0.5], [255, 255, 255, 1]), [127.5, 127.5, 127.5, 1])
  assert.deepEqual(over([10, 20, 30, 1], [255, 255, 255, 1]), [10, 20, 30, 1])
  // Half-black text on white reads as mid grey: about 3.98:1, under the floor.
  near(contrast(over([0, 0, 0, 0.5], [255, 255, 255, 1]), [255, 255, 255, 1]), 3.98, 0.03)
})

test('the floors are the ones the design skill lists', () => {
  assert.deepEqual(FLOOR, { tiny: 12, body: 16, contrast: 4.5, contrastLarge: 3, touch: 44, pointer: 24, phoneInput: 16 })
})
