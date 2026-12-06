import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

// A misspelt token inside var() is not an error for the browser: the
// declaration is dropped and the element silently inherits. That is how a
// broken colour once passed every contrast test.
const source = fileURLToPath(new URL('../src/', import.meta.url))
const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? files(join(dir, entry.name)) : /\.(vue|css|js)$/.test(entry.name) ? [join(dir, entry.name)] : [])
const sources = files(source).map(file => ({ file: file.slice(source.length).replaceAll('\\', '/'), text: readFileSync(file, 'utf8') }))

// Bootstrap brings its own variables and sets some of them from JavaScript.
const foreign = name => name.startsWith('--bs-') || name.startsWith('--vue-')

// A token counts as defined when some stylesheet or component declares it,
// as a plain declaration or as a bound style property, or when the theme
// store sets it at runtime.
const defined = new Set()
const used = new Map()
for (const { file, text } of sources) {
  for (const [, name] of text.matchAll(/(--[a-z0-9-]+)['"]?\s*:/gi)) defined.add(name)
  for (const [, name] of text.matchAll(/setProperty\(\s*['"](--[a-z0-9-]+)['"]/g)) defined.add(name)
  for (const [, name] of text.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
    if (!used.has(name)) used.set(name, file)
  }
}

test('every CSS custom property the WebUI reads is defined somewhere', () => {
  const unknown = [...used]
    .filter(([name]) => !foreign(name) && !defined.has(name))
    // Names assembled at runtime end on the hyphen that joins the suffix.
    .filter(([name]) => !name.endsWith('-'))
    .map(([name, file]) => `${name} in ${file}`)
  assert.deepEqual(unknown, [])
})
