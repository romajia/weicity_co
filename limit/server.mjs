import { createServer } from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { access, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { detectEarlyReset, readCodexWindows } from './quota.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const port = 4786
const origin = `http://127.0.0.1:${port}`
const exec = promisify(execFile)
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/quota.mjs', ['quota.mjs', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']]
])
const pollMs = 60_000
const statePath = join(root, 'local-snapshots.json')
const persisted = await readFile(statePath, 'utf8').then(JSON.parse).catch(() => ({}))
const updatesPath = join(root, 'official-updates.json')
const listeners = new Set()
let rules = { checkedAt: null, changes: [] }
let live = persisted.live ?? { readings: {}, observedAt: null, events: [] }
let liveError = '連線中'
let nextRetry = 0
let pending
let forcedAt = 0

function status() {
  return { ...live, error: liveError, pollMs, rules }
}

function pushStatus(targets = listeners) {
  const data = 'data: ' + JSON.stringify(status()) + '\n\n'
  for (const response of targets) {
    if (!response.write(data)) response.end()
  }
}

async function refreshRules() {
  try {
    const recorded = JSON.parse(await readFile(updatesPath, 'utf8'))
    if (!Number.isFinite(recorded.checkedAt) || !Array.isArray(recorded.changes)) return
    const changes = recorded.changes.filter((event) => {
      if (typeof event?.id !== 'string' || !Number.isFinite(event.observedAt)
        || typeof event.label !== 'string' || typeof event.url !== 'string') return false
      if (!URL.canParse(event.url)) return false
      const url = new URL(event.url)
      return url?.protocol === 'https:' && [
        'help.openai.com', 'developers.openai.com', 'learn.chatgpt.com', 'openai.com',
        'support.google.com', 'antigravity.google', 'www.antigravity.google', 'blog.google', 'gemini.google'
      ].includes(url.hostname)
    })
    const next = { checkedAt: recorded.checkedAt, changes: changes.slice(0, 30) }
    if (JSON.stringify(next) === JSON.stringify(rules)) return
    rules = next
    pushStatus()
  } catch {
    // The monitor writes its first verified checkpoint after checking official sources.
  }
}

async function findCodex() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return 'codex'
  const folder = join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin')
  const versions = await readdir(folder, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(versions.filter((entry) => entry.isDirectory()).map(async ({ name }) => {
    const path = join(folder, name, 'codex.exe')
    await access(path)
    return { path, modifiedAt: (await stat(path)).mtimeMs }
  }).map((candidate) => candidate.catch(() => null)))
  return candidates.filter(Boolean).sort((a, b) => b.modifiedAt - a.modifiedAt)[0]?.path ?? 'codex'
}

async function readCodex() {
  const executable = await findCodex()
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    })
    function finish(error, result) {
      clearTimeout(timer)
      lines.close()
      child.kill()
      if (error) reject(error)
      else resolve(result)
    }
    function send(message) {
      child.stdin.write(JSON.stringify(message) + '\n')
    }
    const lines = createInterface({ input: child.stdout })
    const timer = setTimeout(() => finish(new Error('Codex 讀取逾時')), 15_000)
    child.on('error', () => finish(new Error('找不到 Codex CLI')))
    child.stdin.on('error', () => finish(new Error('Codex CLI 無法啟動')))
    child.on('exit', () => finish(new Error('Codex CLI 無法啟動或尚未登入')))
    lines.on('line', (line) => {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return
      }
      if (message.error && [0, 1, 2].includes(message.id)) {
        finish(new Error('Codex 無法取得帳號用量'))
        return
      }
      if (message.id === 0) {
        send({ method: 'initialized' })
        send({ id: 1, method: 'account/read', params: { refreshToken: false } })
      }
      if (message.id === 1) {
        if (message.result?.account?.type !== 'chatgpt') {
          finish(new Error('需要使用 ChatGPT 帳號登入 Codex CLI'))
          return
        }
        send({ id: 2, method: 'account/rateLimits/read' })
      }
      if (message.id === 2) {
        const windows = readCodexWindows(message.result)
        if (Object.keys(windows).length) finish(null, windows)
        else finish(new Error('Codex 未回傳 5 小時或每週額度'))
      }
    })
    send({
      id: 0, method: 'initialize',
      params: { clientInfo: { name: 'ai_quota_dashboard', title: 'AI Quota Dashboard', version: '1.0.0' } }
    })
  })
}

async function refreshCodex(force = false) {
  if (pending) return pending
  if (Date.now() < nextRetry && (!force || Date.now() < forcedAt + 10_000)) return
  if (force) forcedAt = Date.now()
  pending = (async () => {
    try {
      const readings = await readCodex()
      const observedAt = Date.now()
      const events = [...live.events]
      for (const [period, reading] of Object.entries(readings)) {
        const previous = live.readings[period]
        if (detectEarlyReset(
          previous && { ...previous, observedAt: live.observedAt, source: 'live' },
          { ...reading, observedAt, source: 'live' }, period
        )) events.unshift({
          id: `codex-${period}-${observedAt}`, period, observedAt,
          from: previous.remaining, to: reading.remaining, previousResetAt: previous.resetsAt
        })
      }
      live = { readings, observedAt, events: events.slice(0, 30) }
      liveError = null
      const contents = JSON.stringify({ snapshots: persisted.snapshots ?? {}, live }, null, 2)
      await writeFile(statePath, contents).catch(() => {})
    } catch (error) {
      liveError = error.message
    } finally {
      nextRetry = Date.now() + pollMs
      pushStatus()
    }
  })()
  try {
    await pending
  } finally {
    pending = null
  }
}

function json(response, code, value) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(value))
}

async function recognizeImage(request) {
  const types = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/bmp': '.bmp', 'image/webp': '.webp' }
  const extension = types[request.headers['content-type']]
  if (!extension) throw new Error('請選擇 PNG、JPG、BMP 或 WebP 截圖。')
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes > 8_000_000) throw new Error('截圖需小於 8 MB。')
    chunks.push(chunk)
  }
  const dir = await mkdtemp(join(tmpdir(), 'ai-quota-'))
  const image = join(dir, 'capture' + extension)
  try {
    await writeFile(image, Buffer.concat(chunks))
    const script = (await readFile(join(root, 'ocr.ps1'), 'utf8'))
      .replace(/^param[^\r\n]*\r?\n/u, '$ImagePath = $env:AI_QUOTA_IMAGE_PATH\n')
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const { stdout } = await exec(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true, timeout: 45_000, env: { ...process.env, AI_QUOTA_IMAGE_PATH: image }
    })
    if (!stdout.trim()) throw new Error('Empty OCR')
    return stdout.trim()
  } catch (error) {
    if (error.killed) throw new Error('截圖辨識逾時，請改用貼上畫面文字或手動輸入。')
    throw new Error('Windows 無法辨識這張截圖，請改用貼上畫面文字或手動輸入。')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  if (request.headers.host !== `127.0.0.1:${port}`
    || (request.headers.origin && request.headers.origin !== origin)
    || request.headers['sec-fetch-site'] === 'cross-site') return json(response, 403, { error: '只接受本機儀表板的請求' })

  const url = new URL(request.url, origin)
  try {
    if (request.method === 'GET' && url.pathname === '/api/snapshots') {
      return json(response, 200, persisted.snapshots ?? {})
    }
    if (url.pathname === '/api/codex' && ['GET', 'POST'].includes(request.method)) {
      if (request.method === 'POST') await refreshCodex(true)
      return json(response, 200, status())
    }
    if (request.method === 'GET' && url.pathname === '/api/updates') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      response.write('retry: 5000\n\n')
      listeners.add(response)
      response.on('close', () => listeners.delete(response))
      pushStatus([response])
      return
    }
    if (request.method === 'POST' && url.pathname === '/api/ocr') {
      return json(response, 200, { text: await recognizeImage(request) })
    }
    const entry = request.method === 'GET' && files.get(url.pathname)
    if (!entry) return json(response, 404, { error: '找不到頁面' })
    const [filename, mime] = entry
    const body = await readFile(join(root, filename))
    response.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' })
    response.end(body)
  } catch (error) {
    json(response, 400, { error: error.message })
  }
})

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.log(`儀表板已在執行，或連接埠已被使用。確認後開啟 ${origin}`)
  } else {
    console.error(error.message)
  }
  process.exitCode = 1
})

server.listen(port, '127.0.0.1', () => {
  console.log(`AI 額度儀表板 ${origin}\n保持此視窗開啟以自動更新 Codex。按 Ctrl+C 結束。`)
  if (process.argv.includes('--open')) spawn('rundll32.exe', ['url.dll,FileProtocolHandler', origin], { windowsHide: true }).on('error', () => {})
  void refreshCodex()
  void refreshRules()
  setInterval(() => void refreshCodex(), pollMs)
  setInterval(() => void refreshRules(), 5000)
})
