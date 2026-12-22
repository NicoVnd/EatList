'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Recipe } from '@/types/app'
import { useHousehold } from '@/context/HouseholdContext'
import { useAuth } from '@/context/AuthContext'
import {
  Pencil,
  Plus,
  Search,
  Clock,
  Users,
  Trash2,
  Calendar,
  X,
  Loader2,
  ChefHat,
  ChevronRight,
  Tag,
  FolderPlus,
  ShoppingBag,
} from 'lucide-react'

interface RecipesViewProps {
  onPlanRecipe?: (title: string) => void
}

const DEFAULT_PRESET_CATEGORIES = [
  'Plat',
  'Entrée',
  'Dessert',
  'Pâtes',
  'Végé',
  'Express',
  'Apéro',
  'Petit-déj',
]

export function RecipesView({ onPlanRecipe }: RecipesViewProps) {
  const { household } = useHousehold()
  const { user } = useAuth()
  const supabase = createClient()

  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [loading, setLoading] = useState(true)
  const readPrefs = () => {
    try { return JSON.parse(sessionStorage.getItem(`eatlist:recipes-prefs:${household?.id}`) || '{}') } catch { return {} }
  }
  const [searchQuery, setSearchQuery] = useState<string>(() => readPrefs().searchQuery || '')
  const [selectedCategory, setSelectedCategory] = useState<string>(() => readPrefs().selectedCategory || 'Tous')
  useEffect(() => {
    if (!household) return
    try { sessionStorage.setItem(`eatlist:recipes-prefs:${household.id}`, JSON.stringify({ searchQuery, selectedCategory })) } catch { /* Storage unavailable. */ }
  }, [household, searchQuery, selectedCategory])

  // Catégories personnalisées mémorisées pour le foyer
  const [customCategories, setCustomCategories] = useState<string[]>([])
  const [isAddingCategoryInline, setIsAddingCategoryInline] = useState(false)
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('')

  // Modale création recette
  const [isCreating, setIsCreating] = useState(false)
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null)
  const [saveError, setSaveError] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('Plat')
  const [newPrepTime, setNewPrepTime] = useState('')
  const [newCookTime, setNewCookTime] = useState('')
  const [newServings, setNewServings] = useState('4')
  const [newIngredients, setNewIngredients] = useState('')
  const [newInstructions, setNewInstructions] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Modale création rapide d'une catégorie
  const [isCreatingCategoryModal, setIsCreatingCategoryModal] = useState(false)
  const [quickCatInput, setQuickCatInput] = useState('')

  // Modale vue détaillée d'une recette
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null)
  const activeRecipe = useMemo(() => recipes.find(r => r.id === activeRecipeId) ?? null, [recipes, activeRecipeId])
  const [portions, setPortions] = useState<Record<string, number>>({})
  const [cooking, setCooking] = useState(false)
  const [steps, setSteps] = useState<Record<string, boolean>>({})
  const servings = activeRecipe ? portions[activeRecipe.id] ?? activeRecipe.servings ?? 4 : 4
  const scaleIngredient = (line: string) => line.replace(/\d+(?:[.,]\d+)?(?:\/\d+)?/g, value => {
    const parts = value.replace(',', '.').split('/').map(Number)
    const number = parts[0] / (parts[1] || 1)
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(number * servings / (activeRecipe?.servings || 4))
  })
  const [isChangingCategory, setIsChangingCategory] = useState(false)
  const [ingredientsToast, setIngredientsToast] = useState(false)

  const openRecipeForm = (recipe: Recipe | null = null, category = 'Plat') => {
    setEditingRecipe(recipe)
    setNewTitle(recipe?.title ?? '')
    setNewCategory(recipe?.category || category)
    setNewPrepTime(recipe?.prep_time ?? '')
    setNewCookTime(recipe?.cook_time ?? '')
    setNewServings(String(recipe?.servings ?? 4))
    setNewIngredients(Array.isArray(recipe?.ingredients) ? recipe.ingredients.join('\n') : recipe?.ingredients ?? '')
    setNewInstructions(recipe?.instructions ?? '')
    setNewCategoryNameInput('')
    setIsAddingCategoryInline(false)
    setSaveError('')
    setActiveRecipeId(null); setCooking(false)
    setIsCreating(true)
  }

  const closeRecipeForm = () => {
    if (isSubmitting) return
    setIsCreating(false)
    if (editingRecipe) setActiveRecipeId(editingRecipe.id)
  }

  useEffect(() => {
    if (!isCreating && !activeRecipe && !isCreatingCategoryModal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [isCreating, activeRecipe, isCreatingCategoryModal])

  // Charger les catégories personnalisées depuis le localStorage
  useEffect(() => {
    if (!household) return
    try {
      const stored = localStorage.getItem(`gestion_foyer_${household.id}_custom_categories`)
      if (stored) {
        setCustomCategories(JSON.parse(stored))
      }
    } catch {
      // Ignorer
    }
  }, [household])

  // Sauvegarder une nouvelle catégorie personnalisée
  const persistCustomCategory = useCallback(
    (catName: string) => {
      const trimmed = catName.trim()
      if (!trimmed || !household) return trimmed
      const formatted = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)

      setCustomCategories((prev) => {
        if (prev.includes(formatted)) return prev
        const updated = [...prev, formatted]
        try {
          localStorage.setItem(
            `gestion_foyer_${household.id}_custom_categories`,
            JSON.stringify(updated)
          )
        } catch {
          // Ignorer
        }
        return updated
      })

      return formatted
    },
    [household]
  )

  const fetchRecipes = useCallback(async () => {
    if (!household) return
    try {
      const { data, error } = await supabase
        .from('recipes')
        .select('*')
        .eq('household_id', household.id)
        .order('created_at', { ascending: false })

      if (!error && data) {
        setRecipes(data as Recipe[])
      }
    } catch (err) {
      console.error('Erreur chargement recettes:', err)
    } finally {
      setLoading(false)
    }
  }, [household, supabase])

  useEffect(() => {
    fetchRecipes()
  }, [fetchRecipes])

  // Souscription Realtime Supabase
  useEffect(() => {
    if (!household) return

    const channel = supabase
      .channel(`recipes_${household.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipes',
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          fetchRecipes()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [household, supabase, fetchRecipes])

  // Compte de recettes par catégorie
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    recipes.forEach((r) => {
      const cat = (r.category || 'Plat').trim()
      if (cat) {
        counts[cat] = (counts[cat] || 0) + 1
      }
    })
    return counts
  }, [recipes])

  // Catégories ACTIVES (ayant au moins 1 recette) -> masque les catégories vides
  const activeCategories = useMemo(() => {
    return Object.keys(categoryCounts)
      .filter((cat) => categoryCounts[cat] > 0)
      .sort((a, b) => a.localeCompare(b, 'fr'))
  }, [categoryCounts])

  // Toutes les catégories disponibles pour le sélecteur d'ajout
  const availableCategoriesForCreation = useMemo(() => {
    const set = new Set<string>([
      ...DEFAULT_PRESET_CATEGORIES,
      ...customCategories,
      ...Object.keys(categoryCounts),
    ])
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'))
  }, [customCategories, categoryCounts])

  // Si la catégorie sélectionnée n'a plus de recettes, revenir sur 'Tous'
  useEffect(() => {
    if (selectedCategory !== 'Tous' && !activeCategories.includes(selectedCategory)) {
      setSelectedCategory('Tous')
    }
  }, [activeCategories, selectedCategory])

  // Création d'une nouvelle catégorie depuis la modale rapide
  const handleCreateCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickCatInput.trim()) return

    const formatted = persistCustomCategory(quickCatInput)
    setQuickCatInput('')
    setIsCreatingCategoryModal(false)

    openRecipeForm(null, formatted)
  }

  // Ajout d'une catégorie inline dans le formulaire de recette
  const handleAddInlineCategory = () => {
    if (!newCategoryNameInput.trim()) return
    const formatted = persistCustomCategory(newCategoryNameInput)
    setNewCategory(formatted)
    setNewCategoryNameInput('')
    setIsAddingCategoryInline(false)
  }

  // Création de recette
  const handleCreateRecipe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim() || !household || !user) return

    if (isSubmitting) return
    setIsSubmitting(true)
    setSaveError('')

    const ingArray = newIngredients
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)

    const finalCategory = (newCategory || 'Plat').trim()
    persistCustomCategory(finalCategory)

    try {
      const payload = {
        title: newTitle.trim(), category: finalCategory,
        prep_time: newPrepTime.trim() || null, cook_time: newCookTime.trim() || null,
        servings: Number(newServings), ingredients: ingArray,
        instructions: newInstructions.trim() || null,
      }
      const query = editingRecipe
        ? supabase.from('recipes').update({ ...payload, updated_at: new Date().toISOString() })
            .eq('id', editingRecipe.id).eq('household_id', household.id)
        : supabase.from('recipes').insert({ ...payload, household_id: household.id, created_by: user.id })
      const { data, error } = await query.select().single()
      if (error) throw error
      if (!data) throw new Error('Recette introuvable')
      const savedRecipe = data as Recipe
      setRecipes((prev) => editingRecipe
        ? prev.map((recipe) => recipe.id === savedRecipe.id ? savedRecipe : recipe)
        : [savedRecipe, ...prev.filter((recipe) => recipe.id !== savedRecipe.id)])
      if (editingRecipe) setActiveRecipeId(savedRecipe.id)
      setIsCreating(false)
      setEditingRecipe(null)
      setIsAddingCategoryInline(false)
    } catch (err) {
      console.error('Erreur sauvegarde recette:', err)
      setSaveError('Impossible d’enregistrer la recette. Vos modifications sont conservées, réessayez.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Changement rapide de la catégorie d'une recette existante
  const handleUpdateRecipeCategory = async (recipeId: string, newCat: string) => {
    const formatted = persistCustomCategory(newCat)
    setRecipes((prev) =>
      prev.map((r) => (r.id === recipeId ? { ...r, category: formatted } : r))
    )
    if (activeRecipe && activeRecipe.id === recipeId) {
      setActiveRecipeId(activeRecipe.id)
    }
    setIsChangingCategory(false)

    try {
      await supabase
        .from('recipes')
        .update({ category: formatted, updated_at: new Date().toISOString() })
        .eq('id', recipeId)
    } catch (err) {
      console.error('Erreur mise à jour catégorie:', err)
      fetchRecipes()
    }
  }

  // Suppression d'une recette
  const handleDeleteRecipe = async (id: string) => {
    setRecipes((prev) => prev.filter((r) => r.id !== id))
    if (activeRecipe?.id === id) setActiveRecipeId(null); setCooking(false)

    try {
      await supabase.from('recipes').delete().eq('id', id)
    } catch (err) {
      console.error('Erreur suppression recette:', err)
      fetchRecipes()
    }
  }

  // Ajouter tous les ingrédients d'une recette à la liste de courses
  const handleAddIngredientsToShopping = async () => {
    if (!household || !user || !activeRecipe) return
    const ings = (Array.isArray(activeRecipe.ingredients)
      ? activeRecipe.ingredients
      : typeof activeRecipe.ingredients === 'string'
      ? [activeRecipe.ingredients]
      : []
    ).filter(Boolean)

    if (ings.length === 0) return

    try {
      const records = ings.map((ing) => ({
        household_id: household.id,
        name: String(ing).trim(),
        quantity: null,
        checked: false,
        added_by: user.id,
      }))
      await supabase.from('shopping_items').insert(records)
      setIngredientsToast(true)
      setTimeout(() => setIngredientsToast(false), 2200)
    } catch (err) {
      console.error('Erreur ajout ingrédients:', err)
    }
  }

  // Filtrage des recettes
  const filteredRecipes = recipes.filter((r) => {
    const matchesSearch =
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.instructions &&
        r.instructions.toLowerCase().includes(searchQuery.toLowerCase()))
    const matchesCat =
      selectedCategory === 'Tous' ||
      (r.category && r.category.toLowerCase() === selectedCategory.toLowerCase())
    return matchesSearch && matchesCat
  })

  return (
    <div className="space-y-4">
      {/* Barre de recherche & boutons d'actions */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1 bg-white border border-stone-200 rounded-xl p-2 px-3 flex items-center gap-2 shadow-2xs">
          <Search className="w-4 h-4 text-[#78716C]" />
          <input
            type="text"
            placeholder="Rechercher une recette..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-w-0 w-full flex-1 bg-transparent text-sm text-[#1C1917] placeholder-stone-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[#78716C] hover:text-[#1C1917]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Bouton Ajouter Catégorie */}
        <button
          onClick={() => setIsCreatingCategoryModal(true)}
          title="Ajouter une catégorie"
          className="h-10 px-3 rounded-xl bg-white border border-stone-200 text-[#1C1917] hover:border-orange-300 text-xs font-semibold flex items-center gap-1.5 shadow-2xs active:bg-stone-50 transition shrink-0"
        >
          <FolderPlus className="w-4 h-4 text-[#F97316]" />
          <span className="inline">Catégorie</span>
        </button>

        {/* Bouton Nouvelle Recette */}
        <button
          onClick={() => {
            openRecipeForm()
          }}
          className="h-10 px-3.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Nouvelle</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* FILTRES PAR CATÉGORIES (MASQUE LES CATÉGORIES VIDES)     */}
      {/* ======================================================== */}
      {recipes.length > 0 && activeCategories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {/* Pastille 'Tous' */}
          <button
            onClick={() => setSelectedCategory('Tous')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
              selectedCategory === 'Tous'
                ? 'bg-[#1C1917] text-white shadow-xs'
                : 'bg-white border border-stone-200 text-[#78716C] hover:text-[#1C1917]'
            }`}
          >
            <span>Tous</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                selectedCategory === 'Tous'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-100 text-[#78716C]'
              }`}
            >
              {recipes.length}
            </span>
          </button>

          {/* Uniquement les catégories qui ont au moins 1 recette */}
          {activeCategories.map((cat) => {
            const count = categoryCounts[cat] || 0
            const isSelected = selectedCategory === cat

            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#F97316] text-white shadow-xs'
                    : 'bg-white border border-stone-200 text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    isSelected
                      ? 'bg-white/25 text-white'
                      : 'bg-stone-100 text-[#78716C]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* LISTE DES RECETTES                                       */}
      {/* ======================================================== */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-[#F97316] animate-spin" />
        </div>
      ) : filteredRecipes.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-stone-200 shadow-xs text-center">
          <ChefHat className="w-8 h-8 text-stone-300 mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1C1917]">
            {searchQuery
              ? 'Aucune recette trouvée'
              : selectedCategory !== 'Tous'
              ? `Aucune recette dans « ${selectedCategory} »`
              : 'Votre carnet de recettes est vide'}
          </h3>
          <p className="text-xs text-[#78716C] mt-0.5 max-w-xs mx-auto">
            {searchQuery
              ? 'Essayez une autre recherche.'
              : selectedCategory !== 'Tous'
              ? 'Sélectionnez une autre catégorie ou ajoutez une recette.'
              : 'Enregistrez vos plats préférés, ingrédients et temps de cuisson pour les planifier en un clic.'}
          </p>

          {!searchQuery && recipes.length === 0 && (
            <button
              onClick={() => openRecipeForm()}
              className="mt-4 px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Créer ma première recette</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {filteredRecipes.map((recipe) => {
            const ingList = Array.isArray(recipe.ingredients)
              ? recipe.ingredients
              : typeof recipe.ingredients === 'string'
              ? [recipe.ingredients]
              : []

            return (
              <div
                key={recipe.id}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setActiveRecipeId(recipe.id)
                    setIsChangingCategory(false)
                  }
                }}
                onClick={() => {
                  setActiveRecipeId(recipe.id)
                  setIsChangingCategory(false)
                }}
                className="bg-white rounded-2xl border border-stone-200 p-3.5 shadow-xs hover:border-orange-300 active:scale-[0.99] transition cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-bold text-[#1C1917] break-words w-full">
                      {recipe.title}
                    </span>
                    {recipe.category && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-[#F97316] border border-orange-100 max-w-full break-words">
                        {recipe.category}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#78716C]">
                    {(recipe.prep_time || recipe.cook_time) && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {recipe.prep_time || recipe.cook_time}
                      </span>
                    )}
                    {recipe.servings && (
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {recipe.servings} pers.
                      </span>
                    )}
                    {ingList.length > 0 && (
                      <span>
                        {ingList.length} ingrédient{ingList.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
              </div>
            )
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE : CRÉATION RAPIDE D'UNE CATÉGORIE                 */}
      {/* ======================================================== */}
      {isCreatingCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
            onClick={() => setIsCreatingCategoryModal(false)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl z-10 space-y-4 animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 rounded-full bg-stone-300 mx-auto -mt-2 mb-2 sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#1C1917]">
                  Nouvelle catégorie
                </h3>
                <p className="text-xs text-[#78716C]">
                  Créez une catégorie pour classer vos recettes
                </p>
              </div>
              <button
                onClick={() => setIsCreatingCategoryModal(false)}
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-[#78716C] hover:text-[#1C1917]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCategorySubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                  Nom de la catégorie *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder="ex: Soupes, Tartes, Asiatique, Brunch..."
                  value={quickCatInput}
                  onChange={(e) => setQuickCatInput(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] placeholder-stone-400 text-sm focus:outline-none focus:ring-1 focus:ring-[#F97316] focus:border-[#F97316] transition"
                />
              </div>

              <div className="text-[11px] text-[#78716C]">
                💡 La catégorie apparaîtra automatiquement dans les filtres dès qu&apos;elle comportera au moins une recette.
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingCategoryModal(false)}
                  className="px-4 py-3 rounded-xl bg-stone-100 text-[#78716C] hover:text-[#1C1917] text-xs font-semibold transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={!quickCatInput.trim()}
                  className="flex-1 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition active:scale-[0.98] shadow-xs disabled:opacity-40"
                >
                  Créer & Ajouter une recette
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE : CRÉER UNE NOUVELLE RECETTE                      */}
      {/* ======================================================== */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
            onClick={closeRecipeForm}
          />
          <div className="mobile-sheet relative w-full max-w-md break-words bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl z-10 space-y-4 max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 rounded-full bg-stone-300 mx-auto -mt-2 mb-2 sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#1C1917]">
                  {editingRecipe ? 'Modifier la recette' : 'Nouvelle recette'}
                </h3>
                <p className="text-xs text-[#78716C]">
                  Enregistrez la recette pour tout le foyer
                </p>
              </div>
              <button
                onClick={closeRecipeForm}
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-[#78716C] hover:text-[#1C1917]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRecipe} className="space-y-4">
              {saveError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{saveError}</p>}
              <fieldset disabled={isSubmitting} className="space-y-4 min-w-0">
              {/* Titre */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                  Nom du plat *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="ex: Risotto crémeux aux champignons"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] placeholder-stone-400 text-sm focus:outline-none focus:ring-1 focus:ring-[#F97316] focus:border-[#F97316] transition"
                />
              </div>

              {/* Sélecteur de Catégorie & Ajout personnalisé */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                    Catégorie
                  </label>
                  {!isAddingCategoryInline && (
                    <button
                      type="button"
                      onClick={() => setIsAddingCategoryInline(true)}
                      className="text-xs text-[#F97316] font-semibold flex items-center gap-1 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nouvelle catégorie</span>
                    </button>
                  )}
                </div>

                {/* Champ d'ajout rapide d'une nouvelle catégorie */}
                {isAddingCategoryInline ? (
                  <div className="flex items-center gap-2 p-1.5 bg-stone-100 rounded-xl">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Nom (ex: Soupes, Asiatique...)"
                      value={newCategoryNameInput}
                      onChange={(e) => setNewCategoryNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddInlineCategory()
                        }
                      }}
                      className="min-w-0 flex-1 px-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs font-semibold text-[#1C1917] focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                    />
                    <button
                      type="button"
                      onClick={handleAddInlineCategory}
                      disabled={!newCategoryNameInput.trim()}
                      className="px-3 py-1.5 bg-[#F97316] hover:bg-[#EA580C] text-white rounded-lg text-xs font-semibold disabled:opacity-40"
                    >
                      Ajouter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingCategoryInline(false)
                        setNewCategoryNameInput('')
                      }}
                      className="p-1.5 text-[#78716C] hover:text-[#1C1917]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  /* Pastilles de sélection des catégories */
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1.5 bg-stone-50 border border-stone-200 rounded-xl">
                    {availableCategoriesForCreation.map((cat) => {
                      const isSelected = newCategory === cat
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewCategory(cat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            isSelected
                              ? 'bg-[#F97316] text-white shadow-2xs'
                              : 'bg-white border border-stone-200 text-[#1C1917] hover:border-stone-300'
                          }`}
                        >
                          {cat}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Portions & Temps */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                    Personnes
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="20"
                    placeholder="4"
                    value={newServings}
                    onChange={(e) => setNewServings(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                    Prépa
                  </label>
                  <input
                    type="text"
                    placeholder="ex: 15 min"
                    value={newPrepTime}
                    onChange={(e) => setNewPrepTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] text-xs focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                    Cuisson
                  </label>
                  <input
                    type="text"
                    placeholder="ex: 25 min"
                    value={newCookTime}
                    onChange={(e) => setNewCookTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] text-xs focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                  />
                </div>
              </div>

              {/* Ingrédients */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                  Ingrédients (un par ligne)
                </label>
                <textarea
                  rows={3}
                  placeholder="300g riz arborio&#10;200g champignons&#10;1 oignon&#10;parmesan râpé"
                  value={newIngredients}
                  onChange={(e) => setNewIngredients(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] placeholder-stone-400 text-xs focus:outline-none focus:ring-1 focus:ring-[#F97316] leading-relaxed"
                />
              </div>

              {/* Instructions */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#78716C] mb-1.5">
                  Préparation / Étapes
                </label>
                <textarea
                  rows={4}
                  placeholder="Faire revenir l'oignon et les champignons. Ajouter le riz..."
                  value={newInstructions}
                  onChange={(e) => setNewInstructions(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 text-[#1C1917] placeholder-stone-400 text-xs focus:outline-none focus:ring-1 focus:ring-[#F97316] leading-relaxed"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !newTitle.trim()}
                className="w-full py-3.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition active:scale-[0.98] shadow-xs disabled:opacity-40"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                ) : (
                  editingRecipe ? 'Enregistrer les modifications' : 'Enregistrer la recette'
                )}
              </button>
            </fieldset>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE : DÉTAIL D'UNE RECETTE                            */}
      {/* ======================================================== */}
      {activeRecipe && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
            onClick={() => { setActiveRecipeId(null); setCooking(false) }}
          />
          <div className="mobile-sheet relative w-full max-w-md break-words bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl z-10 space-y-5 max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 rounded-full bg-stone-300 mx-auto -mt-2 mb-2 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0 break-words">
                {/* Catégorie avec possibilité de changer */}
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  {isChangingCategory ? (
                    <div className="flex flex-wrap gap-1 items-center p-1 bg-stone-50 border border-stone-200 rounded-xl max-h-24 overflow-y-auto">
                      {availableCategoriesForCreation.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleUpdateRecipeCategory(activeRecipe.id, cat)}
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg transition ${
                            activeRecipe.category === cat
                              ? 'bg-[#F97316] text-white'
                              : 'bg-white border border-stone-200 text-[#1C1917]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIsChangingCategory(false)}
                        className="text-[11px] px-1.5 py-0.5 text-[#78716C]"
                      >
                        Fermer
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsChangingCategory(true)}
                      title="Modifier la catégorie"
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-100 text-[#F97316] hover:bg-orange-100 transition flex items-center gap-1"
                    >
                      <Tag className="w-3 h-3" />
                      <span>{activeRecipe.category || 'Plat'}</span>
                    </button>
                  )}

                  {activeRecipe.servings && (
                    <span className="text-xs text-[#78716C]">
                      {activeRecipe.servings} personnes
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-bold text-[#1C1917] tracking-tight">
                  {activeRecipe.title}
                </h2>
              </div>

              <button
                onClick={() => { setActiveRecipeId(null); setCooking(false) }}
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-[#78716C] hover:text-[#1C1917] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <button aria-label="Moins de personnes" onClick={() => setPortions(p => ({ ...p, [activeRecipe.id]: Math.max(1, servings - 1) }))}>−</button>
              <span>{servings} personnes</span>
              <button aria-label="Plus de personnes" onClick={() => setPortions(p => ({ ...p, [activeRecipe.id]: servings + 1 }))}>+</button>
              <button onClick={() => setCooking(true)}>En cuisine</button>
            </div>
            {cooking && <div role="dialog" aria-label="En cuisine" className="fixed inset-0 z-[70] bg-white overflow-y-auto p-6 text-xl space-y-6">
              <button onClick={() => setCooking(false)}>Fermer le mode cuisine</button>
              <h2 className="text-3xl font-bold">{activeRecipe.title}</h2>
              <p className="whitespace-pre-line">{(Array.isArray(activeRecipe.ingredients) ? activeRecipe.ingredients : [activeRecipe.ingredients]).map(i => scaleIngredient(String(i ?? ''))).join('\n')}</p>
              {(activeRecipe.instructions || '').split('\n').filter(Boolean).map((step, i) => <label key={i} className="flex gap-4 items-start"><input type="checkbox" checked={!!steps[`${activeRecipe.id}:${i}`]} onChange={e => setSteps(p => ({ ...p, [`${activeRecipe.id}:${i}`]: e.target.checked }))} /><span>{step}</span></label>)}
            </div>}
            {/* Badges de temps */}
            {(activeRecipe.prep_time || activeRecipe.cook_time) && (
              <div className="flex items-center gap-4 bg-stone-50 border border-stone-200 p-3 rounded-xl text-xs text-[#1C1917] font-medium">
                {activeRecipe.prep_time && (
                  <div>
                    <span className="text-[#78716C] block text-[10px] uppercase font-semibold">
                      Préparation
                    </span>
                    <span>{activeRecipe.prep_time}</span>
                  </div>
                )}
                {activeRecipe.cook_time && (
                  <div>
                    <span className="text-[#78716C] block text-[10px] uppercase font-semibold">
                      Cuisson
                    </span>
                    <span>{activeRecipe.cook_time}</span>
                  </div>
                )}
              </div>
            )}

            {/* Ingrédients */}
            {activeRecipe.ingredients && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#78716C]">
                    Ingrédients
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddIngredientsToShopping}
                    className="text-xs font-semibold text-[#F97316] hover:underline flex items-center gap-1"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{ingredientsToast ? 'Ajoutés aux courses !' : 'Ajouter aux courses'}</span>
                  </button>
                </div>
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-1.5 text-xs text-[#1C1917]">
                  {(Array.isArray(activeRecipe.ingredients)
                    ? activeRecipe.ingredients
                    : [activeRecipe.ingredients]
                  ).map((ing, i: number) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] shrink-0" />
                      <span>{scaleIngredient(String(ing))}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Instructions */}
            {activeRecipe.instructions && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  Préparation
                </h4>
                <div className="text-xs text-[#1C1917] leading-relaxed whitespace-pre-line bg-stone-50 border border-stone-200 p-3.5 rounded-xl">
                  {activeRecipe.instructions}
                </div>
              </div>
            )}

            <button type="button" onClick={() => openRecipeForm(activeRecipe)}
              className="w-full py-3 rounded-xl border border-orange-200 bg-orange-50 text-[#EA580C] text-sm font-semibold flex items-center justify-center gap-2">
              <Pencil className="w-4 h-4" />
              Modifier la recette
            </button>
            {/* Actions : Planifier ou Supprimer */}
            <div className="pt-2 flex items-center gap-2 border-t border-stone-200">
              {onPlanRecipe && (
                <button
                  onClick={() => {
                    onPlanRecipe(activeRecipe.title)
                    setActiveRecipeId(null); setCooking(false)
                  }}
                  className="flex-1 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.98]"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Planifier dans la semaine</span>
                </button>
              )}
              <button
                onClick={() => handleDeleteRecipe(activeRecipe.id)}
                className="p-3 rounded-xl bg-red-50 text-[#EF4444] text-xs font-semibold hover:bg-red-100 transition shrink-0"
                title="Supprimer la recette"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
