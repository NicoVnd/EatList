'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { useHousehold } from '@/context/HouseholdContext'
import { createClient } from '@/lib/supabase/client'
import { OfflineBanner } from '@/components/layout/OfflineBanner'
import { Header } from '@/components/layout/Header'
import { BottomNav } from '@/components/layout/BottomNav'
import { readNavigationTab, saveNavigationTab, type TabType } from '@/lib/navigationSession'
import { MealsView } from '@/components/meals/MealsView'
import { ShoppingView } from '@/components/shopping/ShoppingView'
import { AddExpenseView } from '@/components/expenses/AddExpenseView'
import { BudgetView } from '@/components/budget/BudgetView'
import { HouseholdSetup } from '@/components/household/HouseholdSetup'
import { Loader2 } from 'lucide-react'

export default function HomePage() {
  const { user, isLoading: authLoading } = useAuth()
  const { household, isLoading: householdLoading } = useHousehold()
  const router = useRouter()
  const supabase = createClient()

  // Restaurer l'onglet avant l'affichage du contenu authentifié.
  const [currentTab, setCurrentTab] = useState<TabType>(readNavigationTab)
  const [addingExpense, setAddingExpense] = useState(false)
  const [shoppingCount, setShoppingCount] = useState<number>(0)

  // Écouteur en direct du nombre d'articles de courses à acheter pour le badge du BottomNav
  useEffect(() => {
    if (!household) return

    const fetchCount = async () => {
      try {
        const { count, error } = await supabase
          .from('shopping_items')
          .select('*', { count: 'exact', head: true })
          .eq('household_id', household.id)
          .eq('checked', false)

        if (!error && count !== null) {
          setShoppingCount(count)
        }
      } catch {
        // Ignorer
      }
    }

    fetchCount()

    const channel = supabase
      .channel(`shopping_counter_${household.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shopping_items',
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          fetchCount()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [household, supabase])

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [authLoading, user, router])

  if (authLoading || (user && householdLoading)) {
    return (
      <div className="min-h-screen bg-[#FFFDF9] flex flex-col items-center justify-center p-4">
        <Loader2 className="w-7 h-7 text-[#F97316] animate-spin mb-3" />
        <p className="text-[#78716C] text-sm font-medium">
          Chargement...
        </p>
      </div>
    )
  }

  if (!user) {
    return null
  }

  if (!household) {
    return <HouseholdSetup />
  }

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-[#1C1917] flex flex-col selection:bg-[#F97316]/20">
      {/* Top Header */}
      <Header />
      <OfflineBanner />

      {/* Zone de contenu principale */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-2">
        {currentTab === 'meals' && <MealsView />}
        {currentTab === 'shopping' && <ShoppingView />}
        {currentTab === 'budget' && (addingExpense ? (
          <AddExpenseView key="groceries" category="groceries" onCancel={() => setAddingExpense(false)} onSuccess={() => setAddingExpense(false)} />
        ) : (
          <BudgetView key="groceries" onAddExpense={() => setAddingExpense(true)} />
        ))}
        {currentTab === 'fuel' && (addingExpense ? (
          <AddExpenseView key="fuel" category="fuel" onCancel={() => setAddingExpense(false)} onSuccess={() => setAddingExpense(false)} />
        ) : (
          <BudgetView key="fuel" category="fuel" onAddExpense={() => setAddingExpense(true)} />
        ))}
      </main>

      {/* Barre de navigation */}
      <BottomNav
        currentTab={currentTab}
        onTabChange={(tab) => {
          if (tab === currentTab) return
          saveNavigationTab(tab)
          setAddingExpense(false)
          setCurrentTab(tab)
        }}
        shoppingItemsCount={household ? shoppingCount : 0}
      />
    </div>
  )
}
