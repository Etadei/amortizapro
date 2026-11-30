import { useEffect, useState } from 'react'
import type { Store } from './types'

const KEY = 'amortizapro:v1'

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Store
      if (s && Array.isArray(s.contratos)) return s
    }
  } catch {
    /* ignora */
  }
  return { versao: 1, contratos: [] }
}

export function saveStore(s: Store) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function usePersistentStore() {
  const [store, setStore] = useState<Store>(loadStore)
  useEffect(() => saveStore(store), [store])
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => undefined)
  }, [])
  return [store, setStore] as const
}

export function isStore(v: unknown): v is Store {
  return !!v && typeof v === 'object' && Array.isArray((v as Store).contratos)
}
