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
const { readNavigationTab, saveNavigationTab, clearNavigationTab, readMealsViewState, saveMealsViewState, readBudgetViewState, saveBudgetViewState } = loaded.exports

function newSession(t) {
  const entries = new Map()
  globalThis.window = {
    sessionStorage: {
      get length() { return entries.size },
      key: (index) => [...entries.keys()][index] ?? null,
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


test('Meals restores the local week and subtab', (t) => {
  newSession(t)
  const state = { weekStart: '2028-02-29', subTab: 'recipes' }
  saveMealsViewState(state)
  assert.deepEqual(readMealsViewState(), state)
})

test('Meals rejects invalid dates and subtabs on writing and reading', (t) => {
  const entries = newSession(t)
  for (const weekStart of ['2026-02-31', '2026-02-29', 'not-a-date', '2026-13-01', '2026-00-01', '2026-01-00', '2026-1-01']) {
    saveMealsViewState({ weekStart, subTab: 'invalid' })
    assert.deepEqual(readMealsViewState(), {})
    for (const key of entries.keys()) entries.set(key, JSON.stringify({ weekStart, subTab: 'invalid' }))
    assert.deepEqual(readMealsViewState(), {})
  }
})

test('view states are isolated by household scope and budget category', (t) => {
  newSession(t)
  saveMealsViewState({ subTab: 'ideas' }, 'a')
  saveMealsViewState({ subTab: 'recipes' }, 'b')
  saveBudgetViewState('groceries', { month: 0 }, 'a')
  saveBudgetViewState('groceries', { month: 11 }, 'b')
  assert.deepEqual(readMealsViewState('a'), { subTab: 'ideas' })
  assert.deepEqual(readMealsViewState('b'), { subTab: 'recipes' })
  assert.deepEqual(readMealsViewState(), {})
  assert.deepEqual(readBudgetViewState('groceries', 'a'), { month: 0 })
  assert.deepEqual(readBudgetViewState('groceries', 'b'), { month: 11 })
  assert.deepEqual(readBudgetViewState('fuel', 'a'), {})
})

test('clearing navigation clears every view scope but preserves unrelated storage', (t) => {
  const entries = newSession(t)
  entries.set('unrelated', 'keep')
  saveNavigationTab('budget')
  for (const scope of [undefined, 'a', 'b']) {
    saveMealsViewState({ subTab: 'ideas' }, scope)
    saveBudgetViewState('groceries', { year: 2026 }, scope)
    saveBudgetViewState('fuel', { month: 2 }, scope)
  }
  clearNavigationTab()
  assert.deepEqual([...entries], [['unrelated', 'keep']])
  assert.equal(readNavigationTab(), 'meals')
  assert.deepEqual(readMealsViewState('a'), {})
  assert.deepEqual(readBudgetViewState('fuel', 'b'), {})
})

test('Budget restores both categories independently including null selection', (t) => {
  newSession(t)
  const groceries = { viewMode: 'year', year: 1970, month: 0, selectedMonth: null }
  const fuel = { viewMode: 'month', year: 2100, month: 11, selectedMonth: 0 }
  saveBudgetViewState('groceries', groceries)
  saveBudgetViewState('fuel', fuel)
  assert.deepEqual(readBudgetViewState('groceries'), groceries)
  assert.deepEqual(readBudgetViewState('fuel'), fuel)
})

test('Budget validates all fields on writing and reading', (t) => {
  const entries = newSession(t)
  for (const state of [
    { viewMode: 'bad', year: 1969, month: -1, selectedMonth: 12 },
    { year: 2101, month: 12, selectedMonth: -1 },
    { year: 2026.5, month: 1.5, selectedMonth: 2.5 },
    { year: '2026', month: '1', selectedMonth: '2' },
  ]) {
    saveBudgetViewState('fuel', state)
    assert.deepEqual(readBudgetViewState('fuel'), {})
    for (const key of entries.keys()) entries.set(key, JSON.stringify(state))
    assert.deepEqual(readBudgetViewState('fuel'), {})
  }
})

test('view storage tolerates corrupt JSON, SSR and blocked storage', (t) => {
  const entries = newSession(t)
  saveMealsViewState({ subTab: 'menu' })
  saveBudgetViewState('fuel', { month: 3 })
  for (const value of ['{', 'null', '[]', '42']) {
    for (const key of entries.keys()) entries.set(key, value)
    assert.deepEqual(readMealsViewState(), {})
    assert.deepEqual(readBudgetViewState('fuel'), {})
  }
  delete globalThis.window
  assert.deepEqual(readMealsViewState(), {})
  assert.deepEqual(readBudgetViewState('fuel'), {})
  globalThis.window = { get sessionStorage() { throw new Error('blocked') } }
  assert.doesNotThrow(() => saveMealsViewState({ subTab: 'ideas' }))
  assert.doesNotThrow(() => saveBudgetViewState('fuel', { month: 0 }))
  assert.deepEqual(readMealsViewState(), {})
  assert.deepEqual(readBudgetViewState('fuel'), {})
})
