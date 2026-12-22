'use client'

import React, { createContext, useContext, useEffect, useState, useRef } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { UserProfile } from '@/types/app'
import { clearNavigationTab } from '@/lib/navigationSession'

interface AuthContextType {
  user: User | null
  profile: UserProfile | null
  session: Session | null
  isLoading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  session: null,
  isLoading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const generation = useRef(0)
  const supabase = createClient()

  const fetchProfile = async (targetUser: User) => {
    const request = ++generation.current
    const userId = targetUser.id
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()

      if (request !== generation.current) return
      if (!error && data) {
        setProfile(data as UserProfile)
      } else {
        // Fallback profile if row is not synced yet
        setProfile({
          id: userId,
          name: targetUser.user_metadata?.name || targetUser.email?.split('@')[0] || 'Membre',
          email: targetUser.email || '',
          created_at: new Date().toISOString(),
        })
      }
    } catch {
      // Ignore error
    }
  }

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user)
    }
  }

  useEffect(() => {
    const initializeAuth = async () => {
      const request = generation.current
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (request !== generation.current) return
      setSession(session)
      setUser(session?.user ?? null)

      if (session?.user) {
        await fetchProfile(session.user)
      }
      setIsLoading(false)
    }

    initializeAuth()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      ++generation.current
      setProfile(null)
      if (event === 'SIGNED_OUT') clearNavigationTab()
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        await fetchProfile(session.user)
      } else {
        setProfile(null)
      }
      setIsLoading(false)
    })

    return () => {
      ++generation.current
      subscription.unsubscribe()
    }
  }, [])

  const signOut = async () => {
    ++generation.current
    clearNavigationTab()
    setUser(null)
    setProfile(null)
    setSession(null)
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        isLoading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
