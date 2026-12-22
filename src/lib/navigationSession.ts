export type TabType = 'meals' | 'shopping' | 'budget' | 'fuel'

const STORAGE_KEY = 'eatlist:current-tab'

export function readNavigationTab(): TabType {
  try {
    const tab = window.sessionStorage.getItem(STORAGE_KEY)
    if (tab === 'meals' || tab === 'shopping' || tab === 'budget' || tab === 'fuel') {
      return tab
    }
  } catch {
    // Stockage indisponible (rendu serveur, restrictions du navigateur...).
  }

  return 'meals'
}

export function saveNavigationTab(tab: TabType): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, tab)
  } catch {
    // La navigation reste utilisable même sans stockage de session.
  }
}

export function clearNavigationTab(): void {
  clearNavigationSession()
}

const VIEW_PREFIX = 'eatlist:view:'

export type MealsSubTab = 'menu' | 'ideas' | 'recipes'
export interface MealsViewState { weekStart?: string; subTab?: MealsSubTab }
export type BudgetViewMode = 'month' | 'year'
export interface BudgetViewState {
  viewMode?: BudgetViewMode
  year?: number
  month?: number
  selectedMonth?: number | null
}

function viewKey(view: string, scope?: string): string {
  return `${VIEW_PREFIX}${encodeURIComponent(scope || 'default')}:${view}`
}

function readState(key: string): Record<string, unknown> {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch { return {} }
}

function saveState(key: string, state: object): void {
  try { window.sessionStorage.setItem(key, JSON.stringify(state)) } catch {
    // Session storage is optional, including during server rendering.
  }
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (year < 100) date.setFullYear(year)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function mealsState(value: MealsViewState | Record<string, unknown>): MealsViewState {
  const state: MealsViewState = {}
  if (validDate(value.weekStart)) state.weekStart = value.weekStart
  if (value.subTab === 'menu' || value.subTab === 'ideas' || value.subTab === 'recipes') state.subTab = value.subTab
  return state
}

export function readMealsViewState(scope?: string): MealsViewState {
  return mealsState(readState(viewKey('meals', scope)))
}
export function saveMealsViewState(state: MealsViewState, scope?: string): void {
  saveState(viewKey('meals', scope), mealsState(state))
}

function integerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}
function budgetState(value: BudgetViewState | Record<string, unknown>): BudgetViewState {
  const state: BudgetViewState = {}
  if (value.viewMode === 'month' || value.viewMode === 'year') state.viewMode = value.viewMode
  if (integerIn(value.year, 1970, 2100)) state.year = value.year
  if (integerIn(value.month, 0, 11)) state.month = value.month
  if (value.selectedMonth === null || integerIn(value.selectedMonth, 0, 11)) state.selectedMonth = value.selectedMonth
  return state
}
export function readBudgetViewState(category: 'groceries' | 'fuel', scope?: string): BudgetViewState {
  return budgetState(readState(viewKey(`budget:${category}`, scope)))
}
export function saveBudgetViewState(category: 'groceries' | 'fuel', state: BudgetViewState, scope?: string): void {
  saveState(viewKey(`budget:${category}`, scope), budgetState(state))
}

export function clearNavigationSession(): void {
  try {
    const storage = window.sessionStorage
    storage.removeItem(STORAGE_KEY)
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i)
      if (key?.startsWith(VIEW_PREFIX)) storage.removeItem(key)
    }
  } catch {
    // Storage may be unavailable.
  }
}
