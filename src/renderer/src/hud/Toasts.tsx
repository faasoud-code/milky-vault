// Shows the pop-up messages from lib/toasts.ts at the bottom of the window.
import type { Toast } from '../lib/toasts'

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss(id: number): void }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`glass toast toast--${t.tone ?? 'info'}`}>
          <span>{t.text}</span>
          {t.action && (
            <button
              className="text-button"
              onClick={() => {
                t.action!.run()
                onDismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="icon-button icon-button--small" onClick={() => onDismiss(t.id)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
