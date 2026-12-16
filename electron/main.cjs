// Miniutes desktop shell.
//
// Runs the packaged Next.js "standalone" production server as a child
// process (Electron's own Node runtime) and shows it in an app window.
// The SQLite database is created under the app's userData directory, so
// packaged builds are self-contained and never write into the app bundle.

const { app, BrowserWindow, utilityProcess } = require("electron");
const path = require("node:path");
const net = require("node:net");

let serverProc = null;
let serverUrl = "";
let mainWindow = null;

// Pick a free localhost port for the Next.js server.
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Poll until the server answers, or fail after `timeoutMs`.
async function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Miniutes server did not respond within ${timeoutMs}ms (${url})`);
}

function serveDir() {
  // Packaged: <Miniutes.app>/Contents/Resources/serve
  // Dev: repo .next/standalone
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "serve");
  }
  return path.join(__dirname, "..", ".next", "standalone");
}

async function startServer() {
  const port = await getFreePort();
  serverUrl = `http://127.0.0.1:${port}`;

  serverProc = utilityProcess.fork(path.join(serveDir(), "server.js"), [], {
    cwd: app.getPath("userData"),
    env: {
      ...process.env,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      // Next's standalone server chdir()s to its own folder; point the
      // database at the user data directory so it is never written into
      // the app bundle.
      MINIUTES_DATA_DIR: path.join(app.getPath("userData"), "data"),
    },
  });

  serverProc.on("exit", (code) => {
    console.log(`[miniutes] server exited with code ${code}`);
    serverProc = null;
  });

  await waitForServer(serverUrl);
  return serverUrl;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 600,
    title: "Miniutes",
    backgroundColor: "#0f1115",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadURL(serverUrl);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await startServer();
      createWindow();
    } catch (err) {
      console.error("[miniutes] failed to start:", err);
      app.quit();
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
        createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (serverProc) {
      serverProc.kill();
      serverProc = null;
    }
  });
}
