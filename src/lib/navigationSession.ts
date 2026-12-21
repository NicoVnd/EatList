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
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Le stockage peut être indisponible.
  }
}
