// Like useState, but remembers the value after the app restarts (for small preferences).
import { useEffect, useState } from 'react'

export function usePersistentState<T>(key: string, initial: T): [T, (value: T) => void] {
  const storageKey = `milky-vault:${key}`
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      return saved === null ? initial : (JSON.parse(saved) as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
    } catch {
      // Storage unavailable: the preference just won't be remembered.
    }
  }, [storageKey, value])
  return [value, setValue]
}
