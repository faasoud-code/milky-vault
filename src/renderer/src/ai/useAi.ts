// Keeps the window's view of the AI up to date: status (ready? limit?), settings and usage totals.
// Everything updates live, the moment the Node side reports a change.
import { useCallback, useEffect, useState } from 'react'
import type { AiSettings, AiStatus, UsageSummary } from '@shared/ai'

export function useAi() {
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [usage, setUsage] = useState<UsageSummary | null>(null)

  const refreshUsage = useCallback(async (source: AiSettings['source'] = 'pro') => {
    setUsage(await window.vault.usageSummary(source))
  }, [])

  useEffect(() => {
    window.vault.aiStatus().then(setStatus)
    window.vault.getSettings().then(setSettings)
    const offStatus = window.vault.onAiStatus(setStatus)
    return offStatus
  }, [])

  useEffect(() => {
    if (!settings) return
    refreshUsage(settings.source)
    return window.vault.onUsageChanged(() => refreshUsage(settings.source))
  }, [settings, refreshUsage])

  const updateSettings = useCallback(async (changes: Partial<AiSettings>) => {
    setSettings(await window.vault.updateSettings(changes))
  }, [])

  const recheck = useCallback(async () => setStatus(await window.vault.aiRecheck()), [])

  /** True when AI requests can be made right now. */
  const ready = !!status && status.health.installed && status.health.loggedIn && !status.limitReached

  return { status, settings, usage, ready, updateSettings, recheck }
}
