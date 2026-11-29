// A gentle hint shown while the galaxy is (almost) empty.
export function EmptyHint({ vaultPath }: { vaultPath: string }) {
  return (
    <div className="glass empty-hint">
      <p>Your galaxy is waiting for its first stars.</p>
      <p className="muted">
        Drop files anywhere on this window, press <strong>Upload</strong>, or <strong>Ctrl+N</strong> for a quick
        note. Notes you put in <code>{vaultPath}</code> yourself appear too.
      </p>
    </div>
  )
}
