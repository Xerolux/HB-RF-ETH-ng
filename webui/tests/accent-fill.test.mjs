import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The WebUI package is not an ES module for Node, so the helper (no imports
// of its own) is loaded straight from its source.
const source = readFileSync(new URL('../src/composables/contrastFill.js', import.meta.url), 'utf8')
const { accentFillColor } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
const luminance = channels => {
  const linear = value => {
    value /= 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(channels[0]) + 0.7152 * linear(channels[1]) + 0.0722 * linear(channels[2])
}
const contrastWithWhite = hex => 1.05 / (luminance(rgb(hex)) + 0.05)

test('accents that already carry white text at AA are returned unchanged', () => {
  assert.equal(accentFillColor('#111111'), '#111111')
  assert.equal(accentFillColor('#0b6b43'), '#0b6b43')
})

test('the default orange is darkened to the lightest step that keeps a margin over AA', () => {
  // One percent more of the accent (#c25531) already sits at 4.53:1.
  assert.equal(accentFillColor('#f26a3d'), '#bf5430')
  assert.ok(contrastWithWhite('#bf5430') >= 4.5)
})

test('a green accent at 4.24:1 is darkened just enough', () => {
  assert.equal(accentFillColor('#2f8b57'), '#2d8554')
})

test('near-white accents end on grey instead of staying unreadable', () => {
  for (const accent of ['#ffffff', '#f2d43d', '#ffff99']) {
    const fill = accentFillColor(accent)
    assert.ok(contrastWithWhite(fill) >= 4.5, `${accent} -> ${fill} only reaches ${contrastWithWhite(fill).toFixed(2)}:1`)
  }
})

test('the result is a lower-case six-digit hex and anything else passes through', () => {
  assert.match(accentFillColor('#2F8B57'), /^#[0-9a-f]{6}$/)
  assert.equal(accentFillColor('#f26a3d '), '#f26a3d ')
  assert.equal(accentFillColor(undefined), undefined)
})
