// Keeps the window's view of the AI up to date: status (ready? limit? budget?), settings and
// usage totals for both the Pro plan and the API. Everything updates the moment it changes.
import { useCallback, useEffect, useState } from 'react'
import type { AiSettings, AiStatus, UsageSummary } from '@shared/ai'

export function useAi() {
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [proUsage, setProUsage] = useState<UsageSummary | null>(null)
  const [apiUsage, setApiUsage] = useState<UsageSummary | null>(null)

  const refreshUsage = useCallback(async () => {
    const [pro, api] = await Promise.all([window.vault.usageSummary('pro'), window.vault.usageSummary('api')])
    setProUsage(pro)
    setApiUsage(api)
  }, [])

  useEffect(() => {
    window.vault.aiStatus().then(setStatus)
    window.vault.getSettings().then(setSettings)
    refreshUsage()
    const offStatus = window.vault.onAiStatus((s) => {
      setStatus(s)
      window.vault.getSettings().then(setSettings) // e.g. the automatic switch back to Pro
    })
    const offUsage = window.vault.onUsageChanged(refreshUsage)
    return () => {
      offStatus()
      offUsage()
    }
  }, [refreshUsage])

  const updateSettings = useCallback(async (changes: Partial<AiSettings>) => {
    setSettings(await window.vault.updateSettings(changes))
  }, [])

  const recheck = useCallback(async () => setStatus(await window.vault.aiRecheck()), [])

  /** Saving/removing keys returns the new status. */
  const applyStatus = useCallback((s: AiStatus) => setStatus(s), [])

  /** True when AI requests can be made right now. */
  const ready =
    !!status &&
    status.health.installed &&
    status.health.loggedIn &&
    !status.limitReached &&
    !(status.source === 'api' && status.budget?.paused) // a used-up budget only blocks chat when chat uses the API

  /** Is the API in use at all (fully, or for background tasks)? */
  const usesApi = !!settings && (settings.source === 'api' || settings.apiForBackground)

  return { status, settings, proUsage, apiUsage, ready, usesApi, updateSettings, recheck, applyStatus, refreshUsage }
}
