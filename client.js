/**
 * local-od-quota — DSH 网页版界面。
 *
 * 两处入口：
 *   - conversation.input.right：输入框右侧的额度药丸，点开看明细
 *   - settings.section：粘贴 / 清除 OpenDesign 控制台 Cookie
 */

window.__ModuleLoader__.load({
  id: 'local-od-quota',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const PROVIDERS = ['opendesign', 'open-design', 'open_design']
    const SNAPSHOT_PATH = '/api/od-quota/snapshot'
    const COOKIE_PATH = '/api/od-quota/cookie'
    const CLEAR_PATH = '/api/od-quota/clear'
    const LOGIN_START_PATH = '/api/od-quota/login/start'
    const LOGIN_STATUS_PATH = '/api/od-quota/login/status'
    const POLL_MS = 60_000

    const CSS = `
      .odq-pill{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));background:var(--dsw-alias-bg-module-platform,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap}
      .odq-pill:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
      .odq-bar{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.26));background:var(--dsw-alias-bg-module-platform,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:10px;line-height:1;cursor:pointer;white-space:nowrap}
      .odq-bar:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
      .odq-bar-label{font-weight:600;opacity:.85}
      .odq-bar-track{position:relative;display:inline-block;width:48px;height:5px;border-radius:999px;background:rgba(127,127,127,.22);overflow:hidden}
      .odq-bar-fill{display:block;height:100%;border-radius:999px;background:#22c55e;transition:width .25s ease}
      .odq-bar-pct{font-variant-numeric:tabular-nums;min-width:34px;text-align:right}
      .odq-mini-stack{display:flex;flex-direction:column;gap:2px;width:40px}
      .odq-mini-track{position:relative;display:block;height:4px;border-radius:999px;background:rgba(127,127,127,.22);overflow:hidden}
      .odq-mini-fill{display:block;height:100%;border-radius:999px;background:#22c55e}
      .odq-mini-fill.warn{background:#eab308}
      .odq-mini-fill.bad{background:#ef4444}
      .odq-win{margin:8px 0}
      .odq-win-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
      .odq-win-label{font-size:12px}
      .odq-win-track{position:relative;height:6px;border-radius:999px;background:rgba(127,127,127,.22);overflow:hidden;margin-top:4px}
      .odq-win-fill{display:block;height:100%;border-radius:999px;background:#22c55e;transition:width .25s ease}
      .odq-win-fill.warn,.odq-bar-fill.warn{background:#eab308}
      .odq-win-fill.bad,.odq-bar-fill.bad{background:#ef4444}
      .odq-wrap{position:relative;display:inline-flex}
      .odq-pop{z-index:99999;min-width:250px;max-width:min(88vw,340px);padding:12px 14px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));background:var(--dsw-alias-bg-layer-3,#fff);color:var(--dsw-alias-label-primary,#222);box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:12px;line-height:1.55;box-sizing:border-box}
      .odq-pop-title{font-size:13px;font-weight:600;margin-bottom:8px}
      .odq-row{display:flex;justify-content:space-between;gap:12px;padding:2px 0}
      .odq-row span:first-child{opacity:.7}
      .odq-muted{opacity:.65;font-size:11px;margin-top:6px}
      .odq-actions{display:flex;gap:8px;margin-top:10px}
      .odq-btn{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-module-platform,transparent);color:inherit;border-radius:8px;padding:4px 10px;font:inherit;font-size:12px;cursor:pointer}
      .odq-btn:disabled{opacity:.5;cursor:default}
      .odq-btn.primary{background:var(--dsw-alias-label-primary,currentColor);color:var(--dsw-alias-bg-layer-1,#fff);border-color:transparent}
      .odq-settings{display:flex;flex-direction:column;gap:12px;max-width:560px;padding:6px 0}
      .odq-settings h3{margin:0;font-size:16px;font-weight:600}
      .odq-card{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:10px;padding:10px 12px}
      .odq-textarea{width:100%;box-sizing:border-box;min-height:88px;resize:vertical;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-module-platform,transparent);color:inherit;padding:8px;font:12px/1.5 ui-monospace,monospace}
      .odq-hint{font-size:12px;opacity:.65;line-height:1.6}
      .odq-msg{font-size:12px;color:var(--dsw-alias-label-primary,inherit)}
      .odq-good{color:var(--dsw-alias-label-success,#1a7f37)}
      .odq-warn{color:var(--dsw-alias-label-warning,#9a6700)}
      .odq-bad{color:var(--dsw-alias-label-danger,#d1242f)}
    `

    function shortCode(seconds) {
      const value = Number(seconds)
      if (!Number.isFinite(value) || value <= 0) return '额'
      const day = 86_400
      const hour = 3_600
      if (value % day === 0) return `${value / day}d`
      if (value % hour === 0) return `${value / hour}h`
      return `${Math.round(value / hour)}h`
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

    function sortedWindows(snapshot) {
      return (Array.isArray(snapshot && snapshot.windows) ? snapshot.windows : [])
        .filter((entry) => typeof entry.remainingPct === 'number')
        .slice()
        .sort((left, right) => Number(left.durationSeconds) - Number(right.durationSeconds))
    }

    function pctText(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '—'
      return `${number.toFixed(1)}%`
    }

    function toneClass(pct) {
      if (pct <= 10) return 'odq-bad'
      if (pct <= 30) return 'odq-warn'
      return 'odq-good'
    }

    function fillTone(pct) {
      if (pct <= 10) return 'bad'
      if (pct <= 30) return 'warn'
      return ''
    }

    function pillSummary(snapshot) {
      if (snapshot === null) return { mode: 'text', label: 'OD …' }
      if (!snapshot.ok) {
        if (snapshot.status === 'no-credential') return { mode: 'text', label: 'OD 未配置' }
        if (snapshot.status === 'unauthorized') return { mode: 'text', label: 'OD 重设' }
        return { mode: 'text', label: 'OD 失败' }
      }
      const windows = sortedWindows(snapshot)
      if (windows.length === 0) {
        if (typeof snapshot.amount === 'number') return { mode: 'text', label: `OD $${snapshot.amount.toFixed(2)}` }
        return { mode: 'text', label: 'OD 无套餐' }
      }
      const worst = windows.reduce((low, entry) => (entry.remainingPct < low.remainingPct ? entry : low), windows[0])
      return { mode: 'bar', pct: worst.remainingPct, windows: windows.slice(0, 2) }
    }

    function windowNodes(snapshot) {
      if (!snapshot || !snapshot.ok) return []
      return sortedWindows(snapshot).map((entry) => {
        const pct = Math.max(0, Math.min(100, Number(entry.remainingPct)))
        return h('div', { key: `win-${entry.key}`, className: 'odq-win' }, [
          h('div', { key: 'head', className: 'odq-win-head' }, [
            h('span', { key: 'label', className: 'odq-win-label' }, `${entry.code || shortCode(entry.durationSeconds)} ${pctText(entry.remainingPct)}`),
            h('span', { key: 'reset', className: 'odq-muted', style: { marginTop: 0 } }, resetText(entry.resetAt)),
          ]),
          h('div', { key: 'track', className: 'odq-win-track' }, h('div', {
            key: 'fill',
            className: `odq-win-fill ${fillTone(entry.remainingPct)}`,
            style: { width: `${pct}%` },
          })),
        ])
      })
    }

    function detailRows(snapshot) {
      const rows = []
      if (snapshot === null) return rows
      if (!snapshot.ok) {
        rows.push({ key: 'status', label: '状态', value: snapshot.message || '读取失败', className: 'odq-warn' })
        return rows
      }
      if (snapshot.tier) rows.push({ key: 'tier', label: '套餐', value: String(snapshot.tier) })
      if (typeof snapshot.amount === 'number') rows.push({ key: 'balance', label: '钱包余额', value: `$${snapshot.amount.toFixed(2)}` })
      if (rows.length === 0) rows.push({ key: 'empty', label: '状态', value: '暂无额度数据', className: 'odq-warn' })
      rows.push({ key: 'updated', label: '更新时间', value: timeText(snapshot.updatedAt) })
      return rows
    }

    async function call(path, init) {
      const response = await fetch(path, init)
      let body = null
      try { body = await response.json() } catch {}
      return { ok: response.ok, status: response.status, body }
    }

    function directoryFor(directories, sessionId) {
      if (!directories || typeof sessionId !== 'string' || sessionId === '') return null
      try {
        return typeof directories.directoryFor === 'function' ? directories.directoryFor(sessionId) : null
      } catch {
        return null
      }
    }

    function useProvider(directory) {
      const store = directory && typeof directory === 'object' ? directory.store : null
      const subscribe = React.useCallback(
        (listener) => (store && typeof store.subscribe === 'function' ? store.subscribe(listener) : () => {}),
        [store],
      )
      const read = React.useCallback(
        () => (store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null),
        [store],
      )
      const snapshot = React.useSyncExternalStore(subscribe, read, read)
      React.useEffect(() => {
        if (directory && typeof directory.load === 'function') Promise.resolve(directory.load()).catch(() => {})
      }, [directory])
      const current = snapshot && typeof snapshot === 'object' ? snapshot.current : null
      const provider = current && typeof current.provider === 'string' ? current.provider.trim().toLowerCase() : null
      return provider !== null && PROVIDERS.includes(provider) ? provider : null
    }

    function Pill(props) {
      const directory = directoryFor(props.directories, props.sessionId)
      const provider = useProvider(directory)
      const [snapshot, setSnapshot] = React.useState(null)
      const [open, setOpen] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [popPos, setPopPos] = React.useState(null)
      const [login, setLogin] = React.useState(null)
      const [loginBusy, setLoginBusy] = React.useState(false)
      const [loginMessage, setLoginMessage] = React.useState('')
      const anchorRef = React.useRef(null)

      const load = React.useCallback(async (refresh) => {
        try {
          const result = await call(SNAPSHOT_PATH + (refresh ? '?refresh=1' : ''))
          if (result.ok && result.body && typeof result.body === 'object') setSnapshot(result.body)
        } catch {}
      }, [])

      React.useEffect(() => {
        let live = true
        const tick = () => { if (live && document.visibilityState !== 'hidden') void load(false) }
        tick()
        const timer = setInterval(tick, POLL_MS)
        return () => { live = false; clearInterval(timer) }
      }, [load])

      React.useEffect(() => {
        if (login === null || login.state !== 'waiting') return undefined
        let live = true
        const timer = setInterval(async () => {
          try {
            const result = await call(LOGIN_STATUS_PATH)
            const body = result.ok && result.body && typeof result.body === 'object' ? result.body : null
            if (!live || body === null) return
            setLogin(body)
            if (body.state === 'approved') {
              setLoginMessage('登录成功')
              await load(true)
            } else if (body.state === 'expired' || body.state === 'denied' || body.state === 'error') {
              setLoginMessage(body.message || '登录未完成')
            }
          } catch {}
        }, 2000)
        return () => { live = false; clearInterval(timer) }
      }, [login === null ? null : login.state, load])

      const startLogin = async () => {
        setLoginBusy(true)
        setLoginMessage('')
        let loginWindow = null
        try { loginWindow = window.open('about:blank', '_blank') } catch {}
        if (loginWindow) {
          try { loginWindow.opener = null } catch {}
        }
        try {
          const result = await call(LOGIN_START_PATH, { method: 'POST' })
          const body = result.body && typeof result.body === 'object' ? result.body : {}
          if (result.ok && (body.state === 'waiting' || body.state === 'approved')) {
            setLogin(body)
            if (body.activationUrl) {
              if (loginWindow) {
                loginWindow.location.href = body.activationUrl
              } else {
                window.open(body.activationUrl, '_blank')
              }
              setLoginMessage('浏览器已打开，确认后自动刷新')
            } else if (loginWindow) {
              try { loginWindow.close() } catch {}
            }
            if (body.state === 'approved') {
              setLoginMessage('登录成功')
              await load(true)
            }
          } else {
            if (loginWindow) { try { loginWindow.close() } catch {} }
            setLoginMessage(body.message || '无法开始登录')
          }
        } catch {
          if (loginWindow) { try { loginWindow.close() } catch {} }
          setLoginMessage('无法连接 DSH')
        } finally {
          setLoginBusy(false)
        }
      }

      React.useEffect(() => {
        if (!open) return undefined
        const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
        const onDown = (event) => {
          if (anchorRef.current !== null && !anchorRef.current.contains(event.target)) setOpen(false)
        }
        document.addEventListener('keydown', onKey)
        document.addEventListener('mousedown', onDown)
        return () => {
          document.removeEventListener('keydown', onKey)
          document.removeEventListener('mousedown', onDown)
        }
      }, [open])

      React.useEffect(() => {
        if (!open) {
          setPopPos(null)
          return undefined
        }
        const place = () => {
          const el = anchorRef.current
          if (el === null) return
          const rect = el.getBoundingClientRect()
          const margin = 8
          const width = Math.min(340, Math.max(240, window.innerWidth - margin * 2))
          let left = rect.right - width
          left = Math.max(margin, Math.min(left, Math.max(margin, window.innerWidth - width - margin)))
          const aboveSpace = rect.top - margin - 6
          const belowSpace = window.innerHeight - rect.bottom - margin - 6
          if (aboveSpace >= 140 || aboveSpace >= belowSpace) {
            setPopPos({
              left,
              width,
              bottom: window.innerHeight - rect.top + 6,
              maxHeight: Math.max(120, aboveSpace),
            })
          } else {
            setPopPos({
              left,
              width,
              top: rect.bottom + 6,
              maxHeight: Math.max(120, belowSpace),
            })
          }
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [open])

      if (provider === null) return null

      const refresh = async () => {
        setBusy(true)
        try { await load(true) } finally { setBusy(false) }
      }

      const summary = pillSummary(snapshot)
      const pillContent = summary.mode === 'bar'
        ? [
            h('span', { key: 'bars', className: 'odq-mini-stack' },
              summary.windows.map((entry, index) => h('span', {
                key: `${entry.key}-${index}`,
                className: 'odq-mini-track',
              }, h('span', {
                key: 'fill',
                className: `odq-mini-fill ${fillTone(entry.remainingPct)}`,
                style: { width: `${Math.max(0, Math.min(100, entry.remainingPct))}%` },
              })))),
            h('span', { key: 'pct', className: 'odq-bar-pct' }, pctText(summary.pct)),
          ]
        : summary.label

      const pillTitle = summary.mode === 'bar'
        ? `OpenDesign ${summary.windows.map((entry) => `${shortCode(entry.durationSeconds)} ${pctText(entry.remainingPct)}`).join(' · ')}`
        : 'OpenDesign 套餐额度'

      return h('div', { className: 'odq-wrap', ref: anchorRef }, [
        h('button', {
          key: 'pill',
          type: 'button',
          className: summary.mode === 'bar' ? 'odq-bar' : 'odq-pill',
          title: pillTitle,
          onClick: () => {
            setOpen((value) => !value)
            if (!open) void load(false)
          },
        }, pillContent),
        open ? h('div', {
          key: 'pop',
          className: 'odq-pop',
          style: popPos === null
            ? { position: 'fixed', visibility: 'hidden' }
            : {
                position: 'fixed',
                left: `${popPos.left}px`,
                width: `${popPos.width}px`,
                maxHeight: `${popPos.maxHeight}px`,
                overflowY: 'auto',
                ...(popPos.bottom !== undefined
                  ? { bottom: `${popPos.bottom}px` }
                  : { top: `${popPos.top}px` }),
              },
        }, [
          h('div', { key: 'title', className: 'odq-pop-title' }, 'OpenDesign 套餐额度'),
          ...windowNodes(snapshot),
          ...detailRows(snapshot).map((row) => h('div', { key: row.key, className: 'odq-row' }, [
            h('span', { key: 'label' }, row.label),
            h('span', { key: 'value', className: row.className || '' }, row.value),
          ])),
          h('div', { key: 'actions', className: 'odq-actions' }, [
            h('button', { key: 'login', type: 'button', className: 'odq-btn primary', disabled: loginBusy, onClick: startLogin }, loginBusy ? '处理中…' : '浏览器登录'),
            h('button', { key: 'refresh', type: 'button', className: 'odq-btn', disabled: busy, onClick: refresh }, busy ? '刷新中…' : '刷新'),
          ]),
          loginMessage === '' ? null : h('div', { key: 'login-msg', className: 'odq-muted' }, loginMessage),
          login !== null && login.state === 'waiting' && login.activationUrl
            ? h('a', {
                key: 'login-link',
                href: login.activationUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'odq-muted',
                style: { color: 'var(--dsw-alias-state-business-primary, #2563eb)' },
              }, '打开登录页')
            : null,
          h('div', { key: 'hint', className: 'odq-muted' }, '也可在 设置 › OpenDesign 额度 查看完整设置'),
        ]) : null,
      ])
    }

    function SettingsSection() {
      const [snapshot, setSnapshot] = React.useState(null)
      const [draft, setDraft] = React.useState('')
      const [message, setMessage] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [login, setLogin] = React.useState(null)

      const load = React.useCallback(async (refresh) => {
        try {
          const result = await call(SNAPSHOT_PATH + (refresh ? '?refresh=1' : ''))
          if (result.ok && result.body && typeof result.body === 'object') setSnapshot(result.body)
        } catch {}
      }, [])

      React.useEffect(() => {
        let live = true
        const tick = () => { if (live && document.visibilityState !== 'hidden') void load(false) }
        tick()
        const timer = setInterval(tick, POLL_MS)
        return () => { live = false; clearInterval(timer) }
      }, [load])

      React.useEffect(() => {
        if (login === null || login.state !== 'waiting') return undefined
        let live = true
        const timer = setInterval(async () => {
          try {
            const result = await call(LOGIN_STATUS_PATH)
            const body = result.ok && result.body && typeof result.body === 'object' ? result.body : null
            if (!live || body === null) return
            setLogin(body)
            if (body.state === 'approved') {
              setMessage('登录成功，已自动获取额度')
              await load(true)
            } else if (body.state === 'expired' || body.state === 'denied' || body.state === 'error') {
              setMessage(body.message || '登录未完成')
            }
          } catch {}
        }, 2000)
        return () => { live = false; clearInterval(timer) }
      }, [login === null ? null : login.state, load])

      const loginWithBrowser = async () => {
        setBusy(true)
        setMessage('')
        let loginWindow = null
        try { loginWindow = window.open('about:blank', '_blank') } catch {}
        if (loginWindow) {
          try { loginWindow.opener = null } catch {}
        }
        try {
          const result = await call(LOGIN_START_PATH, { method: 'POST' })
          const body = result.body && typeof result.body === 'object' ? result.body : {}
          if (result.ok && (body.state === 'waiting' || body.state === 'approved')) {
            setLogin(body)
            if (body.activationUrl) {
              if (loginWindow) {
                loginWindow.location.href = body.activationUrl
              } else {
                window.open(body.activationUrl, '_blank')
              }
              setMessage('浏览器已打开，请登录并确认授权')
            } else if (loginWindow) {
              try { loginWindow.close() } catch {}
            }
            if (body.state === 'approved') {
              setMessage('登录成功，已自动获取额度')
              await load(true)
            }
          } else {
            if (loginWindow) { try { loginWindow.close() } catch {} }
            setMessage(body.message || '无法开始登录')
          }
        } catch {
          if (loginWindow) { try { loginWindow.close() } catch {} }
          setMessage('无法连接 DSH')
        } finally {
          setBusy(false)
        }
      }

      const save = async () => {
        setBusy(true)
        setMessage('')
        try {
          const result = await call(COOKIE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ cookie: draft }),
          })
          const body = result.body && typeof result.body === 'object' ? result.body : {}
          if (result.ok && body.ok) {
            setMessage('Cookie 已保存')
            setDraft('')
            if (body.snapshot) setSnapshot(body.snapshot)
          } else {
            setMessage(body.message || `保存失败（HTTP ${result.status}）`)
          }
        } catch {
          setMessage('无法连接 DSH')
        } finally {
          setBusy(false)
        }
      }

      const clear = async () => {
        setBusy(true)
        setMessage('')
        try {
          const result = await call(CLEAR_PATH, { method: 'POST' })
          if (result.ok) {
            setMessage('授权已清除')
            await load(true)
          } else {
            setMessage('清除失败')
          }
        } catch {
          setMessage('无法连接 DSH')
        } finally {
          setBusy(false)
        }
      }

      const rows = detailRows(snapshot)
      const rowNodes = [
        ...windowNodes(snapshot),
        ...rows.map((row) => h('div', { key: row.key, className: 'odq-row' }, [
          h('span', { key: 'label' }, row.label),
          h('span', { key: 'value', className: row.className || '' }, row.value),
        ])),
      ]
      return h('div', { className: 'odq-settings' }, [
        h('h3', { key: 'title' }, 'OpenDesign 套餐额度'),
        h('div', { key: 'status', className: 'odq-card' },
          rowNodes.length === 0
            ? h('div', { key: 'empty', className: 'odq-hint' }, '正在读取额度…')
            : rowNodes,
        ),
        login !== null && login.state === 'waiting' && login.activationUrl
          ? h('div', { key: 'login-wait', className: 'odq-card' }, [
              h('div', { key: 't' }, '等待浏览器确认登录'),
              h('div', { key: 'code', className: 'odq-hint' }, `授权码：${login.userCode || '—'}`),
              h('a', {
                key: 'url',
                href: login.activationUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                style: { color: 'var(--dsw-alias-state-business-primary, #2563eb)', fontSize: '12px' },
              }, '重新打开登录页'),
            ])
          : null,
        h('textarea', {
          key: 'cookie',
          className: 'odq-textarea',
          value: draft,
          rows: 4,
          spellCheck: false,
          placeholder: '备用：粘贴 OpenDesign 控制台 Cookie（不是 sk- Key）',
          onChange: (event) => setDraft(event.target.value),
        }),
        h('div', { key: 'actions', className: 'odq-actions' }, [
          h('button', { key: 'login', type: 'button', className: 'odq-btn primary', disabled: busy, onClick: loginWithBrowser }, busy ? '处理中…' : '浏览器登录'),
          h('button', { key: 'save', type: 'button', className: 'odq-btn', disabled: busy || draft.trim() === '', onClick: save }, '保存 Cookie'),
          h('button', { key: 'refresh', type: 'button', className: 'odq-btn', disabled: busy, onClick: () => load(true) }, '刷新额度'),
          h('button', { key: 'clear', type: 'button', className: 'odq-btn', disabled: busy, onClick: clear }, '清除授权'),
        ]),
        message === '' ? null : h('div', { key: 'msg', className: 'odq-msg' }, message),
        h('div', { key: 'hint', className: 'odq-hint' },
          '点「浏览器登录」会打开 OpenDesign 登录页，确认后自动获取额度，无需手动复制 Cookie。下方 Cookie 输入框仅作为备用。'),
      ].filter(Boolean))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        let modelDirectories = null
        ctx.inject(['modelDirectories'], (scope) => { modelDirectories = scope.modelDirectories })
        const directoryAccess = {
          directoryFor: (sessionId) => directoryFor(modelDirectories, sessionId),
          available: () => modelDirectories !== null,
        }

        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-plugin', 'local-od-quota')
          style.textContent = CSS
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'local-od-quota: styles')

        ctx.effect(() => {
          try {
            return ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
              name: 'conversation.input.right',
              id: 'local-od-quota-pill',
              order: 42,
              inject: (sessionId) => ({ sessionId, directories: directoryAccess }),
            }, Pill))
          } catch (error) {
            console.error('local-od-quota: could not register the pill', error)
            return () => {}
          }
        }, 'local-od-quota: pill')

        ctx.effect(() => {
          try {
            return ctx.slots.inject('settings.section', () => ctx.slots.register({
              name: 'settings.section',
              id: 'local-od-quota',
              order: 32,
              label: () => 'OpenDesign 额度',
            }, SettingsSection))
          } catch (error) {
            console.error('local-od-quota: could not register the settings section', error)
            return () => {}
          }
        }, 'local-od-quota: settings')
      },
    }
  },
})
