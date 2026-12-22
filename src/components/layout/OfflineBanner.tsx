'use client'

import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const getSnapshot = () => navigator.onLine === false
const getServerSnapshot = () => false

export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  if (!offline) return null

  return (
    <div role="status" className="border-b border-[#E7E5E4] bg-[#F97316]/10 px-4 py-2 text-center text-xs text-[#1C1917]">
      Hors ligne — vérifiez votre connexion avant d&apos;enregistrer
    </div>
  )
}
