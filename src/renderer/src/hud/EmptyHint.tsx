// A gentle hint shown while the galaxy is (almost) empty.
export function EmptyHint({ vaultPath }: { vaultPath: string }) {
  return (
    <div className="glass empty-hint">
      <p>Your galaxy is waiting for its first stars.</p>
      <p className="muted">
        Add Markdown notes to <code>{vaultPath}</code>, for example <code>school/math/derivatives.md</code>, and
        reopen the app. Uploading from here comes next.
      </p>
    </div>
  )
}
