/**
 * local-od-quota — OpenDesign 套餐额度。
 *
 * 同一份宿主取数同时服务：
 *   - dsh-go 原生：输入框上方状态条 + 对话页「插件」里的额度面板
 *   - DSH 网页版：输入框右侧药丸 + 设置页（粘贴控制台 Cookie）
 *
 * 额度来自 OpenDesign 控制台接口，需要浏览器会话 Cookie（不是 sk- Key）。
 * Cookie 存在本插件自己的文件里，权限 0600；也兼容读取其他插件已保存的
 * DSH 凭据记录，但从不删除或覆盖它们。
 */

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'local-od-quota'

const API = 'https://amr-api.open-design.ai'
const CONSOLE = 'https://open-design.ai'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36'
const TIMEOUT_MS = 12_000
const CACHE_MS = 30_000
const REFRESH_MS = 60_000
const LEGACY_KEYS = [
  'od-quota/opendesign-session',
  'opendesign-runway/opendesign-session',
  'dsh-opendesign-limit/browser-session',
  'quota-lens/opendesign-session',
]

function dshHome() {
  const env = process.env.DSH_HOME
  return typeof env === 'string' && env.trim() !== '' ? env.trim() : join(homedir(), '.dsh')
}

function configFile() {
  return join(dshHome(), 'od-quota.json')
}

/** 清理从 DevTools 复制的 Cookie 文本。 */
export function sanitizeCookie(raw) {
  if (typeof raw !== 'string') return null
  let value = raw.trim()
  if (value === '') return null
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1).trim()
  }
  value = value.replace(/^cookie\s*:\s*/i, '').trim()
  value = value.replace(/[\r\n]+/g, ' ').trim()
  if (value === '' || /[\x00-\x1f\x7f]/.test(value)) return null
  return value
}

function readOwnConfig() {
  const file = configFile()
  if (!existsSync(file)) return { present: false, cookie: null }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return { present: true, cookie: sanitizeCookie(parsed?.cookie) }
  } catch {
    return { present: true, cookie: null }
  }
}

function writeOwnCookie(cookie) {
  const file = configFile()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ cookie: cookie ?? null, savedAt: Date.now() }, null, 2), { mode: 0o600 })
  try { chmodSync(file, 0o600) } catch {}
}

async function readRecordCookie(credentials) {
  if (!credentials || typeof credentials.readRecord !== 'function') return null
  for (const key of LEGACY_KEYS) {
    try {
      const record = await credentials.readRecord(key)
      const payload = record && typeof record === 'object' ? (record.payload ?? record) : null
      const cookie = sanitizeCookie(payload?.cookie ?? payload?.value ?? null)
      if (cookie !== null) return cookie
    } catch {}
  }
  return null
}

async function resolveCookie(credentials) {
  const own = readOwnConfig()
  if (own.present) return own.cookie
  const env = sanitizeCookie(process.env.OPEN_DESIGN_COOKIE)
  if (env !== null) return env
  return readRecordCookie(credentials)
}

// ---------------------------------------------------------------- OpenDesign HTTP

async function httpJson(url, cookie) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  timer.unref?.()
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        cookie,
        origin: CONSOLE,
        referer: `${CONSOLE}/`,
        'user-agent': UA,
        accept: 'application/json',
      },
      signal: controller.signal,
    })
    let body = null
    try { body = await response.json() } catch {}
    return { ok: response.ok, status: response.status, body }
  } catch (error) {
    return {
      ok: false,
      status: 0,
      body: null,
      error: error?.name === 'AbortError' ? 'timeout' : String(error?.message ?? error),
    }
  } finally {
    clearTimeout(timer)
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasErrorPayload(body) {
  if (!isObject(body)) return true
  if (body.ok === false) return true
  return body.error !== undefined && body.error !== null && body.error !== false && body.error !== ''
}

function num(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function credit(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value)
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return BigInt(value.trim())
  return null
}

function remainingPercent(used, limit) {
  if (used === null || limit === null || limit <= 0n) return null
  const remaining = limit - used > 0n ? limit - used : 0n
  // 以千分之一为单位保留到百分比的一位小数，四舍五入。
  const tenths = (remaining * 1000n + limit / 2n) / limit
  return Math.max(0, Math.min(1000, Number(tenths))) / 10
}

function shortCode(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return '额度'
  const day = 86_400
  const hour = 3_600
  if (value % day === 0) return `${value / day}d`
  if (value % hour === 0) return `${value / hour}h`
  return `${Math.round(value / hour)}h`
}

function windowLabel(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return '额度窗口'
  const day = 86_400
  const hour = 3_600
  if (value % day === 0) return `${value / day} 天`
  if (value % hour === 0) return `${value / hour} 小时`
  return `${Math.round(value / hour)} 小时`
}

function pickWorkspace(body) {
  const list = Array.isArray(body) ? body
    : Array.isArray(body?.items) ? body.items
      : Array.isArray(body?.workspaces) ? body.workspaces
        : Array.isArray(body?.data) ? body.data
          : []
  const rows = list
    .filter((entry) => isObject(entry))
    .map((entry) => ({
      id: typeof entry.workspaceId === 'string' ? entry.workspaceId : (typeof entry.id === 'string' ? entry.id : null),
      type: typeof entry.workspaceType === 'string' ? entry.workspaceType : (typeof entry.type === 'string' ? entry.type : null),
    }))
    .filter((entry) => entry.id !== null)
  if (rows.length === 0) return null
  return rows.find((entry) => entry.type === 'personal') ?? rows[0]
}

function parseCodingPlan(block) {
  const root = isObject(block) ? block : {}
  const tier = typeof root.tier === 'string' && root.tier.trim() !== '' ? root.tier.trim() : null
  const list = Array.isArray(root.windows) ? root.windows : []
  const windows = []
  for (const [index, entry] of list.entries()) {
    if (!isObject(entry)) continue
    const limit = credit(entry.limitCredits)
    const usedRaw = credit(entry.usedCredits)
    const remaining = credit(entry.remainingCredits)
    const used = usedRaw ?? (limit !== null && remaining !== null ? limit - remaining : null)
    const pct = remainingPercent(used, limit)
    if (pct === null) continue
    const seconds = num(entry.durationSeconds)
    windows.push({
      key: typeof entry.policyId === 'string' && entry.policyId !== '' ? entry.policyId : `w${index}`,
      label: windowLabel(seconds),
      code: shortCode(seconds),
      durationSeconds: seconds ?? 0,
      remainingPct: pct,
      resetAt: typeof entry.resetsAt === 'string' && entry.resetsAt !== '' ? entry.resetsAt : null,
    })
  }
  windows.sort((left, right) => left.durationSeconds - right.durationSeconds)
  return { tier, windows }
}

function validityFailure(result) {
  if (result.status === 401 || result.status === 403) {
    return { ok: false, status: 'unauthorized', message: 'Cookie 已失效，请重新登录 OpenDesign 后更新 Cookie', windows: [], updatedAt: Date.now() }
  }
  if (result.status === 429) {
    return { ok: false, status: 'rate-limited', message: 'OpenDesign 请求过于频繁，稍后再试', windows: [], updatedAt: Date.now() }
  }
  if (result.status === 0) {
    return {
      ok: false,
      status: 'network-error',
      message: result.error === 'timeout' ? '连接 OpenDesign 超时' : '无法连接 OpenDesign',
      windows: [],
      updatedAt: Date.now(),
    }
  }
  return { ok: false, status: 'http-error', message: `OpenDesign 返回 HTTP ${result.status}`, windows: [], updatedAt: Date.now() }
}

async function readQuota(cookie) {
  const list = await httpJson(`${API}/api/v1/workspaces`, cookie)
  if (!list.ok) return validityFailure(list)
  const workspace = pickWorkspace(list.body)
  if (workspace === null) {
    return { ok: false, status: 'parse-failed', message: '没有找到 OpenDesign 工作区', windows: [], updatedAt: Date.now() }
  }

  const base = `${API}/api/v1/workspaces/${encodeURIComponent(workspace.id)}`
  const [usage, wallet] = await Promise.all([
    httpJson(`${base}/billing/coding-plan-usage`, cookie),
    httpJson(`${base}/wallet/balance`, cookie),
  ])

  const walletAmount = wallet.ok && isObject(wallet.body) && !hasErrorPayload(wallet.body)
    ? num(wallet.body.balanceUsd)
    : null

  const planBody = usage.ok && isObject(usage.body) ? (isObject(usage.body.codingPlan) ? usage.body.codingPlan : usage.body) : null
  if (planBody !== null && !hasErrorPayload(planBody)
    && (Array.isArray(planBody.windows) || typeof planBody.eligible === 'boolean' || typeof planBody.tier === 'string')) {
    const plan = parseCodingPlan(planBody)
    return {
      ok: true,
      status: 'ok',
      tier: plan.tier,
      amount: walletAmount ?? num(usage.body?.balanceUsd),
      windows: plan.windows,
      updatedAt: Date.now(),
    }
  }

  if (usage.status === 401 || usage.status === 403 || usage.status === 429 || usage.status === 0) {
    return validityFailure(usage)
  }

  const preflight = await httpJson(`${base}/billing/preflight`, cookie)
  if (!preflight.ok) return validityFailure(preflight)
  const body = preflight.body
  if (!isObject(body) || hasErrorPayload(body)) {
    return { ok: false, status: 'parse-failed', message: 'OpenDesign 额度响应无法解析', windows: [], updatedAt: Date.now() }
  }
  const planSource = isObject(body.codingPlan) ? body.codingPlan : body
  const plan = parseCodingPlan(planSource)
  return {
    ok: true,
    status: 'ok',
    tier: plan.tier,
    amount: walletAmount ?? num(body.balanceUsd),
    windows: plan.windows,
    updatedAt: Date.now(),
  }
}

// ---------------------------------------------------------------- cache

let cache = null
let cachedAt = 0
let inflight = null

async function getSnapshot(force, credentials) {
  if (!force && cache !== null && Date.now() - cachedAt < CACHE_MS) return cache
  if (inflight !== null) return inflight
  inflight = (async () => {
    const cookie = await resolveCookie(credentials)
    if (cookie === null) {
      return {
        ok: false,
        status: 'no-credential',
        message: '还没有设置 OpenDesign Cookie',
        windows: [],
        updatedAt: Date.now(),
      }
    }
    const snapshot = await readQuota(cookie)
    cache = snapshot
    cachedAt = Date.now()
    return snapshot
  })()
  try {
    return await inflight
  } finally {
    inflight = null
  }
}

function resetText(resetAt) {
  if (typeof resetAt !== 'string') return '—'
  const at = Date.parse(resetAt)
  if (!Number.isFinite(at)) return '—'
  const ms = at - Date.now()
  if (ms <= 0) return '已重置'
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes} 分钟后`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} 小时后`
  return `${Math.round(hours / 24)} 天后`
}

function timeText(ms) {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toneOf(pct) {
  if (pct <= 10) return 'bad'
  if (pct <= 30) return 'warn'
  return 'good'
}

function pctText(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${number.toFixed(1)}%`
}

function barData(entry, zh) {
  if (!entry) {
    return { value: 0, label: zh ? '无额度数据' : 'No quota data', caption: '', tone: 'info' }
  }
  return {
    value: entry.remainingPct,
    label: `${shortCode(entry.durationSeconds)} ${pctText(entry.remainingPct)}`,
    caption: zh ? `${resetText(entry.resetAt)}重置` : `resets in ${resetText(entry.resetAt)}`,
    tone: toneOf(entry.remainingPct),
  }
}

function stripValue(snapshot, locale) {
  const zh = !String(locale ?? '').toLowerCase().startsWith('en')
  if (!snapshot) return zh ? 'OpenDesign 读取中' : 'OpenDesign loading'
  if (!snapshot.ok) {
    if (snapshot.status === 'no-credential') return zh ? 'OpenDesign 未配置' : 'OpenDesign not set'
    if (snapshot.status === 'unauthorized') return zh ? 'OpenDesign 需重设' : 'OpenDesign re-login'
    return zh ? 'OpenDesign 读取失败' : 'OpenDesign failed'
  }
  const windows = (snapshot.windows ?? [])
    .filter((entry) => typeof entry.remainingPct === 'number')
    .slice()
    .sort((left, right) => Number(left.durationSeconds) - Number(right.durationSeconds))
  if (windows.length === 0) {
    if (typeof snapshot.amount === 'number') return `余额 $${snapshot.amount.toFixed(2)}`
    return zh ? 'OpenDesign 无套餐' : 'OpenDesign no plan'
  }
  const worst = windows.reduce((low, entry) => (entry.remainingPct < low.remainingPct ? entry : low), windows[0])
  return pctText(worst.remainingPct)
}

function panelData(snapshot, locale) {
  const zh = !String(locale ?? '').toLowerCase().startsWith('en')
  const rows = []
  let message = zh ? '已更新' : 'Updated'
  let b1 = null
  let b2 = null
  if (!snapshot) {
    message = zh ? '正在读取…' : 'Loading…'
  } else if (!snapshot.ok) {
    message = snapshot.message || (zh ? '读取失败' : 'Read failed')
    rows.push({ label: zh ? '状态' : 'Status', value: message, tone: 'warn' })
  } else {
    if (snapshot.tier) rows.push({ label: zh ? '套餐' : 'Plan', value: String(snapshot.tier) })
    const windows = (snapshot.windows ?? [])
      .filter((entry) => typeof entry.remainingPct === 'number')
      .slice()
      .sort((left, right) => Number(left.durationSeconds) - Number(right.durationSeconds))
    b1 = barData(windows[0], zh)
    b2 = barData(windows.length > 1 ? windows[windows.length - 1] : null, zh)
    if (typeof snapshot.amount === 'number') {
      rows.push({ label: zh ? '钱包余额' : 'Wallet', value: `$${snapshot.amount.toFixed(2)}` })
    }
    if (rows.length === 0) rows.push({ label: zh ? '状态' : 'Status', value: zh ? '暂无额度数据' : 'No quota data', tone: 'warn' })
    message = zh ? `已更新 · ${timeText(snapshot.updatedAt)}` : `Updated · ${timeText(snapshot.updatedAt)}`
  }
  return { message, rows, b1: b1 ?? barData(null, zh), b2: b2 ?? barData(null, zh) }
}

// ---------------------------------------------------------------- plugin

export function apply(ctx) {
  let credentials
  let refreshStrip = () => {}

  ctx.inject(['credentials'], (scope) => {
    credentials = scope.credentials
    scope.effect?.(() => () => {
      if (credentials === scope.credentials) credentials = undefined
    }, 'local-od-quota: credentials teardown')
  })

  const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

  // 网页版接口：额度快照、保存 Cookie、清除 Cookie
  ctx.inject(['connection'], (scope) => {
    const connection = scope.connection
    if (connection === undefined || connection === null || typeof connection.fetch?.register !== 'function') return

    const mount = (path, methods, handler, label) => {
      try {
        scope.effect(() => connection.fetch.register({ path, methods, requestBody: 'buffered', fetch: handler }), `local-od-quota: ${label}`)
      } catch (error) {
        console.error('[local-od-quota]', `${label} registration skipped:`, error)
      }
    }

    mount('/api/od-quota/snapshot', ['GET'], async (request) => {
      const url = new URL(request.url)
      return json(await getSnapshot(url.searchParams.get('refresh') === '1', credentials))
    }, 'snapshot')

    mount('/api/od-quota/cookie', ['POST'], async (request) => {
      let body
      try { body = await request.json() } catch { return json({ ok: false, message: '请求体不是合法 JSON' }, 400) }
      const cookie = sanitizeCookie(body?.cookie)
      if (cookie === null) return json({ ok: false, message: 'Cookie 为空或格式无效' }, 400)
      const probe = await readQuota(cookie)
      if (!probe.ok) return json({ ok: false, message: probe.message || 'Cookie 未被接受', snapshot: probe }, 400)
      try {
        writeOwnCookie(cookie)
      } catch (error) {
        return json({ ok: false, message: `保存失败：${String(error?.message ?? error)}` }, 500)
      }
      cache = null
      cachedAt = 0
      refreshStrip({})
      return json({ ok: true, snapshot: probe })
    }, 'cookie')

    mount('/api/od-quota/clear', ['POST'], async () => {
      try {
        writeOwnCookie(null)
      } catch (error) {
        return json({ ok: false, message: `清除失败：${String(error?.message ?? error)}` }, 500)
      }
      cache = null
      cachedAt = 0
      refreshStrip({})
      return json({ ok: true })
    }, 'clear')
  })

  // dsh-go 原生：状态条 + 面板
  ctx.inject(['dshGo'], (scope) => {
    const dshGo = scope.dshGo
    refreshStrip = (target) => {
      for (const id of ['od-quota-panel', 'od-quota-quick']) {
        try { dshGo.refresh(id, target ?? {}) } catch {}
      }
    }

    dshGo.panel('od-quota-panel', {
      view: () => ({
        v: 2,
        type: 'stack',
        title: 'OD 额度',
        children: [
          { type: 'text', text: { $: 'data.message' }, tone: 'muted' },
          {
            type: 'progress',
            value: { $: 'data.b1.value' },
            max: 100,
            label: { $: 'data.b1.label' },
            caption: { $: 'data.b1.caption' },
            tone: { $: 'data.b1.tone' },
          },
          {
            type: 'progress',
            value: { $: 'data.b2.value' },
            max: 100,
            label: { $: 'data.b2.label' },
            caption: { $: 'data.b2.caption' },
            tone: { $: 'data.b2.tone' },
          },
          { type: 'keyValue', items: { $: 'data.rows' } },
          {
            type: 'textField',
            label: '会话 Cookie',
            bind: 'data.cookie',
            placeholder: '粘贴完整 Cookie（不是 sk- Key）',
            multiline: true,
            maxLines: 4,
            maxLength: 900,
          },
          {
            type: 'actions',
            items: [
              {
                label: '保存 Cookie',
                action: { id: 'saveCookie', args: { cookie: { $: 'data.cookie' } } },
                icon: 'check',
                style: 'primary',
              },
              { label: '刷新', action: 'refresh', icon: 'refresh' },
              { label: '清除', action: 'clear', icon: 'delete' },
              { label: '弹窗填写', action: 'cookie', icon: 'edit' },
            ],
          },
        ],
      }),
      data: async (scope, emit, caps) => {
        const snapshot = await getSnapshot(false, credentials)
        emit({ ...panelData(snapshot, caps?.locale), cookie: '' })
        return () => {}
      },
      actions: {
        refresh: () => {
          void getSnapshot(true, credentials)
          return { toast: '正在刷新', refresh: true }
        },
        saveCookie: (scope, event) => {
          const value = event?.value
          const raw = typeof value === 'string'
            ? value
            : (value && typeof value === 'object' ? (value.cookie ?? value.values?.cookie ?? '') : '')
          const cookie = sanitizeCookie(raw)
          if (cookie === null) return { toast: '先粘贴完整 Cookie' }
          return {
            pending: { label: '正在验证', timeoutMs: 30000 },
            result: async (signal) => {
              const probe = await readQuota(cookie)
              if (signal?.aborted) return {}
              if (!probe.ok) return { toast: probe.message || 'Cookie 未被接受' }
              try {
                writeOwnCookie(cookie)
              } catch (error) {
                return { toast: '保存 Cookie 失败' }
              }
              cache = null
              cachedAt = 0
              refreshStrip(scope)
              const view = panelData(probe, event?.locale)
              return {
                toast: 'Cookie 已保存',
                patch: { message: view.message, rows: view.rows, b1: view.b1, b2: view.b2 },
              }
            },
          }
        },
        cookie: (scope, event) => {
          if (event?.value && typeof event.value.submitted === 'boolean') {
            if (!event.value.submitted) return { toast: '已取消' }
            const cookie = sanitizeCookie(event.value.values?.cookie)
            if (cookie === null) return { toast: 'Cookie 格式无效' }
            try {
              writeOwnCookie(cookie)
            } catch (error) {
              return { toast: '保存 Cookie 失败' }
            }
            cache = null
            cachedAt = 0
            void getSnapshot(true, credentials)
            refreshStrip(scope)
            return { toast: 'Cookie 已保存', refresh: true }
          }
          return {
            prompt: {
              action: 'cookie',
              title: '设置 OpenDesign Cookie',
              description: '在浏览器登录 open-design.ai，从 coding-plan-usage 请求里复制完整 Cookie（不是 sk- Key）。',
              submitLabel: '保存',
              fields: [
                {
                  name: 'cookie',
                  type: 'text',
                  label: '会话 Cookie',
                  required: true,
                  maxLength: 500,
                  placeholder: '__Secure-better-auth.session_token=…',
                },
              ],
            },
          }
        },
        clear: (scope) => {
          try {
            writeOwnCookie(null)
          } catch (error) {
            return { toast: '清除 Cookie 失败' }
          }
          cache = null
          cachedAt = 0
          refreshStrip(scope)
          return { toast: 'Cookie 已清除', refresh: true }
        },
      },
    })

    // 点小 OD 胶囊后弹出的快速额度弹层：只放两条绿色额度条。
    dshGo.panel('od-quota-quick', {
      view: () => ({
        v: 2,
        type: 'stack',
        title: 'OD 额度',
        children: [
          {
            type: 'progress',
            value: { $: 'data.b1.value' },
            max: 100,
            label: { $: 'data.b1.label' },
            caption: { $: 'data.b1.caption' },
            tone: { $: 'data.b1.tone' },
          },
          {
            type: 'progress',
            value: { $: 'data.b2.value' },
            max: 100,
            label: { $: 'data.b2.label' },
            caption: { $: 'data.b2.caption' },
            tone: { $: 'data.b2.tone' },
          },
          { type: 'keyValue', items: { $: 'data.rows' } },
          {
            type: 'actions',
            items: [
              { label: '刷新', action: 'refresh', icon: 'refresh', style: 'primary' },
              { label: '更多', action: 'more', icon: 'more' },
            ],
          },
        ],
      }),
      data: async (scope, emit, caps) => {
        let live = true
        const tick = async () => {
          const snapshot = await getSnapshot(false, credentials)
          if (live) emit(panelData(snapshot, caps?.locale))
        }
        await tick()
        const timer = setInterval(() => { void tick() }, REFRESH_MS)
        timer.unref?.()
        return () => {
          live = false
          clearInterval(timer)
        }
      },
      actions: {
        refresh: () => {
          void getSnapshot(true, credentials)
          return { toast: '正在刷新', refresh: true }
        },
        more: () => ({ open: 'panel:od-quota-panel' }),
      },
    })
  })
}
