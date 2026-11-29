// Developer helper: MILKY_SCREENSHOT=/path/shot.png saves a picture of the window
// after a few seconds and quits. Used to check the look without clicking around.
// Optional: MILKY_SCREENSHOT_SELECT=<note id> opens that note first.
import { app, type BrowserWindow } from 'electron'
import { writeFile } from 'node:fs/promises'

export function maybeTakeScreenshot(win: BrowserWindow): void {
  const path = process.env.MILKY_SCREENSHOT
  if (!path) return
  const delay = Number(process.env.MILKY_SCREENSHOT_DELAY) || 4000
  const select = process.env.MILKY_SCREENSHOT_SELECT
  win.webContents.once('did-finish-load', () => {
    if (select) {
      setTimeout(() => {
        win.webContents.executeJavaScript(`window.__selectNote?.(${JSON.stringify(select)})`)
      }, 1500)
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
