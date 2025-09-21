const { app, BrowserWindow, Menu, shell, dialog } = require('electron')
const path = require('path')
const isDev = process.env.NODE_ENV === 'development'
const { spawn } = require('child_process')

// Keep a global reference of the window object
let mainWindow
let nextProcess

function createWindow() {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true
    },
    show: false,
    titleBarStyle: 'default',
    title: 'نظام إدارة مزارع الألبان'
  })

  // Set Arabic title
  mainWindow.setTitle('نظام إدارة مزارع الألبان')

  // Start Next.js server in production
  if (!isDev) {
    startNextServer()
  }

  // Load the app
  const startUrl = isDev ? 'http://localhost:3000' : 'http://localhost:3000'
  
  // Wait for server to start then load
  setTimeout(() => {
    mainWindow.loadURL(startUrl)
    
    // Show window when ready
    mainWindow.once('ready-to-show', () => {
      mainWindow.show()
      
      // Focus on window
      if (isDev) {
        mainWindow.webContents.openDevTools()
      }
    })
  }, isDev ? 1000 : 3000)

  // Handle window closed
  mainWindow.on('closed', () => {
    mainWindow = null
    if (nextProcess) {
      nextProcess.kill()
    }
  })

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Create menu
  createMenu()
}

function startNextServer() {
  const nextPath = path.join(__dirname, '..', 'node_modules', '.bin', 'next')
  const appPath = path.join(__dirname, '..')
  
  nextProcess = spawn('node', [nextPath, 'start'], {
    cwd: appPath,
    stdio: 'pipe'
  })

  nextProcess.stdout.on('data', (data) => {
    console.log(`Next.js: ${data}`)
  })

  nextProcess.stderr.on('data', (data) => {
    console.error(`Next.js Error: ${data}`)
  })

  nextProcess.on('close', (code) => {
    console.log(`Next.js process exited with code ${code}`)
  })
}

function createMenu() {
  const template = [
    {
      label: 'ملف',
      submenu: [
        {
          label: 'صفحة جديدة',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow.webContents.executeJavaScript('window.location.href = "/"')
          }
        },
        {
          label: 'تحديث',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            mainWindow.webContents.reload()
          }
        },
        { type: 'separator' },
        {
          label: 'خروج',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.quit()
          }
        }
      ]
    },
    {
      label: 'تحرير',
      submenu: [
        { label: 'تراجع', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: 'إعادة', accelerator: 'Shift+CmdOrCtrl+Z', role: 'redo' },
        { type: 'separator' },
        { label: 'قص', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: 'نسخ', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: 'لصق', accelerator: 'CmdOrCtrl+V', role: 'paste' }
      ]
    },
    {
      label: 'عرض',
      submenu: [
        { label: 'إعادة تحميل', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: 'فرض إعادة التحميل', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
        { label: 'أدوات المطور', accelerator: 'F12', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: 'الحجم الفعلي', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { label: 'تكبير', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: 'تصغير', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { type: 'separator' },
        { label: 'ملء الشاشة', accelerator: 'F11', role: 'togglefullscreen' }
      ]
    },
    {
      label: 'نافذة',
      submenu: [
        { label: 'تصغير', accelerator: 'CmdOrCtrl+M', role: 'minimize' },
        { label: 'إغلاق', accelerator: 'CmdOrCtrl+W', role: 'close' }
      ]
    },
    {
      label: 'مساعدة',
      submenu: [
        {
          label: 'حول البرنامج',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'حول البرنامج',
              message: 'نظام إدارة مزارع الألبان',
              detail: 'نسخة 1.0.0\nنظام شامل لإدارة المصانع ومعامل الفرز والمحلات\n\nتم التطوير باستخدام Next.js و Electron',
              buttons: ['موافق']
            })
          }
        },
        {
          label: 'دليل الاستخدام',
          click: () => {
            shell.openExternal('https://github.com/your-repo/dairy-erp-system#readme')
          }
        }
      ]
    }
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

// App event handlers
app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (nextProcess) {
    nextProcess.kill()
  }
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Security: Prevent new window creation
app.on('web-contents-created', (event, contents) => {
  contents.on('new-window', (event, navigationUrl) => {
    event.preventDefault()
    shell.openExternal(navigationUrl)
  })
})

// Handle certificate errors
app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  if (url.startsWith('http://localhost')) {
    // Allow localhost
    event.preventDefault()
    callback(true)
  } else {
    callback(false)
  }
})