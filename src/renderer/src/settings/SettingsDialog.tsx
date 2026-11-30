// The Settings window, with two tabs:
//  - AI (AiPanel.tsx): where requests go, models, API key, budget, uploads.
//  - Look (LookPanel.tsx): colors, glow, shape and speeds of the galaxy and panels.
import type { AiSettings, AiStatus } from '@shared/ai'
import type { LookSettings } from '@shared/look'
import type { SubjectInfo } from '@shared/types'
import { Modal } from '../components/Modal'
import { AiPanel } from './AiPanel'
import { LookPanel } from './LookPanel'

export type SettingsTab = 'ai' | 'look'

const TAB_LABELS: Record<SettingsTab, string> = { ai: '✦ AI', look: '🎨 Look' }

interface Props {
  tab: SettingsTab
  onTab(tab: SettingsTab): void
  settings: AiSettings
  status: AiStatus | null
  onChange(changes: Partial<AiSettings>): void
  onStatus(status: AiStatus): void
  look: LookSettings
  onLookChange(look: LookSettings): void
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  onClose(): void
}

export function SettingsDialog(props: Props) {
  const { tab, onTab } = props
  return (
    <Modal title="Settings" onClose={props.onClose} width={640}>
      <div className="tabs" role="tablist">
        {(Object.keys(TAB_LABELS) as SettingsTab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'is-on' : ''}`} onClick={() => onTab(t)}>
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>
      {tab === 'look' ? (
        <LookPanel look={props.look} subjects={props.subjects} colorOf={props.colorOf} onChange={props.onLookChange} />
      ) : (
        <AiPanel settings={props.settings} status={props.status} onChange={props.onChange} onStatus={props.onStatus} />
      )}
    </Modal>
  )
}
