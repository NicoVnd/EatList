import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { test } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const source = fs.readFileSync(require.resolve('../src/lib/navigationSession.ts'), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } })
const loaded = { exports: {} }
new Function('exports', 'require', 'module', compiled.outputText)(loaded.exports, require, loaded)
const { readNavigationTab, saveNavigationTab, clearNavigationTab } = loaded.exports

function newSession(t) {
  const entries = new Map()
  globalThis.window = {
    sessionStorage: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: (key) => entries.delete(key),
    },
  }
  t.after(() => delete globalThis.window)
  return entries
}

test('a fresh session opens Menus', (t) => {
  newSession(t)
  assert.equal(readNavigationTab(), 'meals')
})

test('every navigation tab can be restored on reload in the same session', (t) => {
  newSession(t)
  for (const tab of ['shopping', 'budget', 'fuel', 'meals']) {
    saveNavigationTab(tab)
    assert.equal(readNavigationTab(), tab)
  }
})

test('a new session does not restore the previous session tab', (t) => {
  newSession(t)
  saveNavigationTab('shopping')
  newSession(t)
  assert.equal(readNavigationTab(), 'meals')
})

test('sign out clears the selected tab', (t) => {
  newSession(t)
  saveNavigationTab('fuel')
  clearNavigationTab()
  assert.equal(readNavigationTab(), 'meals')
})

test('an invalid stored tab falls back to Menus', (t) => {
  const entries = newSession(t)
  saveNavigationTab('shopping')
  for (const key of entries.keys()) entries.set(key, 'unknown')
  assert.equal(readNavigationTab(), 'meals')
})

test('server rendering or blocked storage cannot break navigation', (t) => {
  assert.equal(readNavigationTab(), 'meals')
  globalThis.window = {
    get sessionStorage() { throw new Error('Storage unavailable') },
  }
  t.after(() => delete globalThis.window)
  assert.equal(readNavigationTab(), 'meals')
  assert.doesNotThrow(() => saveNavigationTab('shopping'))
  assert.doesNotThrow(clearNavigationTab)
})
