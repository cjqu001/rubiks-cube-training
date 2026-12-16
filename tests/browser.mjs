// Minimal headless Chrome or Edge driver and a static server, so the tests need no packages.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const page = new URL("../index.html", import.meta.url);

// Serves only the notebook, under a repository-style subpath.
export async function serve() {
  const server = createServer((req, res) => {
    const ok = ["/my-repo/", "/my-repo/index.html"].includes(req.url.split("?")[0]);
    res.writeHead(ok ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
    res.end(ok ? readFileSync(page) : "Not found");
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/my-repo/`, close: () => { server.closeAllConnections(); server.close(); } };
}

// Playwright's bundled test browser is preferred when it is installed, then a regular Chrome or Edge.
const bundled = ["AppData/Local", "Library/Caches", ".cache"].flatMap(d => globSync("ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell*", { cwd: join(homedir(), d) })
  .filter(p => /shell(\.exe)?$/.test(p)).map(p => join(homedir(), d, p)));
const candidates = [
  process.env.CHROME_PATH,
  ...bundled.sort().reverse(),
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
];

export async function launch() {
  const exe = candidates.find(p => p && existsSync(p));
  if (!exe) throw Error("Chrome or Edge not found. Set CHROME_PATH.");
  const dir = mkdtempSync(join(tmpdir(), "cfop-test-"));
  const chrome = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${dir}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const endpoint = await new Promise((done, fail) => {
    let log = "";
    chrome.stderr.on("data", d => { log += d; const m = log.match(/ws:\/\/\S+/); if (m) done(m[0]); });
    chrome.on("error", fail);
    chrome.on("exit", () => fail(Error("Browser closed early\n" + log)));
  });
  const ws = new WebSocket(endpoint);
  await new Promise(done => ws.onopen = done);
  let next = 0;
  const waiting = new Map(), listeners = new Set();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.fail(Error(m.error.message)) : w.done(m.result); }
    else listeners.forEach(fn => fn(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++next, { done, fail });
    ws.send(JSON.stringify({ id: next, method, params, sessionId }));
  });

  // Every tab gets its own profile, so tests never share saved progress.
  async function open(url, { width = 1280, height = 900, before = "" } = {}) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const downloads = join(dir, "dl-" + browserContextId);
    await send("Browser.setDownloadBehavior", { behavior: "allow", browserContextId, downloadPath: downloads });
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const cmd = (method, params) => send(method, params, sessionId);
    const errors = [];
    let loaded;
    listeners.add(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Page.loadEventFired") loaded?.();
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    await cmd("Page.enable"); await cmd("Runtime.enable");
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    if (before) await cmd("Page.addScriptToEvaluateOnNewDocument", { source: before });
    const load = async (method, params) => { const wait = new Promise(done => loaded = done); await cmd(method, params); await wait; };
    const run = async expression => {
      const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const click = selector => run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error("No element "+${JSON.stringify(selector)});e.focus();e.click()})()`);
    const codes = { Tab: 9, Enter: 13, Escape: 27, " ": 32, End: 35, Home: 36, ArrowRight: 39, ArrowLeft: 37 };
    const press = async key => {
      const base = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: codes[key] || key.toUpperCase().charCodeAt(0) };
      const text = key === "Enter" ? "\r" : key.length === 1 ? key : undefined;
      await cmd("Input.dispatchKeyEvent", { type: "keyDown", text, ...base });
      await cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    };
    await load("Page.navigate", { url });
    return {
      run, click, press, errors, downloads,
      text: selector => run(`document.querySelector(${JSON.stringify(selector)})?.innerText??""`),
      reload: () => load("Page.reload"),
      size: (w, h) => cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }),
      shot: async (full = false) => Buffer.from((await cmd("Page.captureScreenshot", { format: "png", captureBeyondViewport: full })).data, "base64"),
      close: () => send("Target.disposeBrowserContext", { browserContextId }),
    };
  }
  async function close() {
    const gone = new Promise(done => chrome.once("exit", done));
    await send("Browser.close").catch(() => {});
    await gone;
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  return { open, close };
}
