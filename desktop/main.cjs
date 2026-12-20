const { app, BrowserWindow, Menu, session } = require('electron')
const path = require('node:path')

const isMac = process.platform === 'darwin'
app.setAppUserModelId('ru.oklad.paydays')
app.commandLine.appendSwitch('lang', 'ru')

function showCalendar() {
  const [existing] = BrowserWindow.getAllWindows()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return
  }

  const window = new BrowserWindow({
    title: 'Оклад',
    width: 1360,
    height: 900,
    minWidth: 1000,
    minHeight: 720,
    backgroundColor: '#f8f8fc',
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.once('ready-to-show', () => window.show())
  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.whenReady().then(() => {
    const local = session.defaultSession
    local.setPermissionCheckHandler(() => false)
    local.setPermissionRequestHandler((_, __, callback) => callback(false))
    local.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (_, callback) => callback({ cancel: true }),
    )
    Menu.setApplicationMenu(
      isMac
        ? Menu.buildFromTemplate([
            { role: 'appMenu', label: 'Оклад' },
            { role: 'editMenu', label: 'Правка' },
            {
              label: 'Вид',
              submenu: [
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
              ],
            },
            { role: 'windowMenu', label: 'Окно' },
          ])
        : null,
    )

    showCalendar()
    app.on('activate', showCalendar)
    app.on('second-instance', showCalendar)
  })
  app.on('window-all-closed', () => {
    if (!isMac) app.quit()
  })
}
