// Developer helper: MILKY_SCREENSHOT=/path/shot.png saves a picture of the window
// after a few seconds and quits. Used to check the look without clicking around.
// Optional: MILKY_SCREENSHOT_SELECT=<note id> opens that note first,
//           MILKY_SCREENSHOT_EVAL=<javascript> runs a test action in the window first
//           (e.g. "__dropFiles(['/tmp/a.pdf'])"), MILKY_SCREENSHOT_EVAL_AT=<ms> says when (default 1500).
import { app, type BrowserWindow } from 'electron'
import { writeFile } from 'node:fs/promises'

export function maybeTakeScreenshot(win: BrowserWindow): void {
  const path = process.env.MILKY_SCREENSHOT
  if (!path) return
  const delay = Number(process.env.MILKY_SCREENSHOT_DELAY) || 4000
  const select = process.env.MILKY_SCREENSHOT_SELECT
  const action = process.env.MILKY_SCREENSHOT_EVAL
  const actionAt = Number(process.env.MILKY_SCREENSHOT_EVAL_AT) || 1500
  win.webContents.once('did-finish-load', () => {
    if (select) {
      setTimeout(() => {
        win.webContents.executeJavaScript(`window.__selectNote?.(${JSON.stringify(select)})`)
      }, 1500)
    }
    if (action) {
      setTimeout(() => {
        win.webContents
          .executeJavaScript(`Promise.resolve(${action}).then((r) => JSON.stringify(r ?? null))`)
          .then((r) => console.log('[screenshot] action result:', String(r).slice(0, 2000)))
          .catch((e) => console.log('[screenshot] action failed:', e.message))
      }, actionAt)
    }
    setTimeout(async () => {
      const fps = await win.webContents.executeJavaScript('window.__lastFps ?? null').catch(() => null)
      const image = await win.webContents.capturePage()
      await writeFile(path, image.toPNG())
      console.log(`[screenshot] saved ${path} fps=${fps}`)
      app.quit()
    }, delay)
  })
}
