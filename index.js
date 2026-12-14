import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const local = createRequire(import.meta.url)
const runtime = process.env.DSH_INSTALL_DIR ? createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json')) : local
const S = runtime('@deepseek-ai/schemastery')
const message = S.object({
  role: S.union(['user', 'assistant', 'system']).default('user').description('身份'),
  content: S.string().role('textarea').required().description('正文'),
  order: S.number().default(0).description('顺序，数字小的在前；相同则按列表顺序'),
  at: S.union(['prefix', 'end']).default('prefix').description('注入位置，prefix 在系统消息后，end 追加到对话末尾'),
  depth: S.number().description('深度定位（可选）：0 为最末尾，1 为最后一条消息之前，依此类推；设置后覆盖注入位置'),
})
const regexRule = S.object({
  find: S.string().required().description('正则，形如 /模式/flags 或裸模式'),
  replace: S.string().default('').description('替换为，支持 $1 等分组引用'),
  placement: S.union(['user', 'assistant', 'both']).default('both').description('作用对象：user 用户消息、assistant 助手消息、both 两者'),
  minDepth: S.number().description('最小深度门槛（可选）：只处理深度不小于该值的消息，0/留空为不限'),
  enabled: S.boolean().default(true).description('启用规则'),
})
const plan = S.object({
  name: S.string().required().description('方案名称'),
  enabled: S.boolean().default(true).description('启用方案'),
  provider: S.union([S.string(), S.array(S.string())]).default([]).description('服务商 ID（可多个），空为不限'),
  model: S.union([S.string(), S.array(S.string())]).default([]).description('模型 ID（可多个），空为不限'),
  preset: S.string().default('').description('Agent 预设 ID，空为不限'),
  char: S.string().default('').description('角色名，非空时替换注入正文里的 {{char}}'),
  user: S.string().default('').description('用户名，非空时替换注入正文里的 {{user}}'),
  messages: S.array(message).max(512).default([]).description('示例对话'),
  regexes: S.array(regexRule).max(256).default([]).description('发包前正则变换，只改发出的副本，不改会话记录'),
})
const fields = () => ({
  enabled: S.boolean().default(false).description('启用上下文预注入'),
  active: S.string().default('').description('指定方案名称，留空按列表首次匹配'),
  plans: S.array(plan).default([]).description('对话方案'),
})
const Plain = S.object(fields())
export const Config = S.object(Object.fromEntries(Object.entries(fields()).map(([k,v])=>[k,v.volatile()])))
const resolve = v => typeof v?.get === 'function' ? v.get() : v
export const inject = ['agents', 'llm']

export function toIdList(v) {
  if (Array.isArray(v)) return v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim())
  if (typeof v === 'string') return v.split(',').map(x => x.trim()).filter(Boolean)
  return []
}

export function compile(input) {
  const config = Plain(structuredClone(input))
  const names = new Set()
  const depthOk = v => v == null || (Number.isFinite(v) && v >= 0 && Number.isInteger(v))
  for (const p of config.plans) {
    if (!p.name.trim() || names.has(p.name)) throw Error('方案名不能为空或重复')
    names.add(p.name)
    p.provider = toIdList(p.provider)
    p.model = toIdList(p.model)
    if (p.messages.length > 512 || p.messages.some(m => !m.content.trim() || !Number.isFinite(m.order) || !['prefix','end'].includes(m.at ?? 'prefix') || !depthOk(m.depth))) throw Error('每套最多 512 条；正文不能为空，顺序必须是有限数字，位置必须是 prefix 或 end，深度必须是非负整数')
    if (p.regexes?.length > 256 || p.regexes?.some(r => typeof r.find !== 'string' || !r.find.trim() || !['user','assistant','both'].includes(r.placement ?? 'both') || !depthOk(r.minDepth))) throw Error('正则规则最多 256 条；find 不能为空，placement 必须是 user/assistant/both，minDepth 必须是非负整数')
    p.messages.sort((a,b) => a.order - b.order)
  }
  if (config.active && !names.has(config.active)) throw Error('指定的方案不存在')
  return config
}

export function parseRegexLiteral(find) {
  const m = typeof find === 'string' && find.startsWith('/') ? find.lastIndexOf('/') : -1
  if (m > 0 && /^[dgimsuvy]*$/.test(find.slice(m + 1))) return { source: find.slice(1, m), flags: find.slice(m + 1) }
  return { source: find, flags: '' }
}

export function apply(ctx, input = {}) {
  let previous, plans, runtimeRules = new Map()
  const processed = new WeakSet()
  ctx.on('llm/stream', (request, next) => {
    if (!request.sessionId || request.purpose != null || !Array.isArray(request.messages) || processed.has(request) || processed.has(request.messages)) return next()
    if (resolve(input.enabled) !== true) return next()
    const active = resolve(input.active) ?? ''
    const raw = resolve(input.plans)
    if (!plans || previous !== raw) {
      try { plans = compile({plans:raw ?? []}).plans } catch { return next() }
      previous = raw
      runtimeRules = new Map()
    }
    const session = ctx.agents.currentInitiator()?.session
    if (session?.id !== request.sessionId) return next()
    // active 非空时必须精确命中方案名： volatile 解析失败或笔误时静默回退到列表第一
    // 个启用方案会张冠李戴（曾导致梦魇破甲在星光激活期间仍然注入）。
    // provider/model 过滤器是字符串数组，空数组为不限。
    const hit = x => (!x.provider.length || x.provider.includes(request.provider)) &&
      (!x.model.length || x.model.includes(request.model)) &&
      (!x.preset || x.preset === session.header?.agentPreset)
    const p = plans.find(x => x.enabled && x.name === active && hit(x))
      ?? (active ? null : plans.find(x => x.enabled && hit(x)))
    if (!p?.messages.length && !p?.regexes?.length) return next()
    if (!runtimeRules.has(p)) {
      const compiled = []
      for (const r of p.regexes ?? []) {
        if (r.enabled === false) continue
        try {
          const { source, flags } = parseRegexLiteral(r.find)
          compiled.push({ re: new RegExp(source, flags), replace: r.replace ?? '', placement: r.placement ?? 'both', minDepth: r.minDepth })
        } catch { /* invalid rule skipped */ }
      }
      runtimeRules.set(p, compiled)
    }
    const rules = runtimeRules.get(p)
    const fill = s => s.replace(/\{\{char\}\}/gi, p.char || '{{char}}').replace(/\{\{user\}\}/gi, p.user || '{{user}}')
    const transformText = (text, role, depth) => {
      let out = text
      for (const r of rules) {
        if (r.placement !== 'both' && r.placement !== role) continue
        if (r.minDepth != null && !(depth >= r.minDepth)) continue
        out = out.replace(r.re, r.replace)
      }
      return out
    }
    const total = request.messages.length
    const transformMessage = (msg, i) => {
      if (!['user','assistant'].includes(msg?.role)) return msg
      const depth = total - 1 - i
      if (typeof msg.content === 'string') {
        const t = transformText(msg.content, msg.role, depth)
        return t === msg.content ? msg : { ...msg, content: t }
      }
      if (!Array.isArray(msg.content)) return msg
      let changed = false
      const parts = msg.content.map(part => {
        if (part?.type !== 'text' || typeof part.text !== 'string') return part
        const t = transformText(part.text, msg.role, depth)
        if (t === part.text) return part
        changed = true
        return { ...part, text: t }
      })
      return changed ? { ...msg, content: parts } : msg
    }
    let chat = request.messages
    if (rules.length) {
      const mapped = request.messages.map(transformMessage)
      if (mapped.some((m, i) => m !== request.messages[i])) chat = mapped
    }
    const original = chat
    const pos = original.findIndex(m => m?.role !== 'system' && m?.role !== 'developer')
    if (pos < 0) return next()
    const forge = ({ role, content }, i) => ({
      id: 'preinject-' + createHash('sha256').update(JSON.stringify([p.name, i, role, content])).digest('hex'),
      role, content: [{ type: 'text', text: fill(content) }],
      ...(role === 'user' ? { source: { kind: 'user' } } : role === 'assistant' ? { source: { kind: 'model', provider: request.provider, model: request.model } } : {}),
    })
    const items = p.messages.map((m, i) => ({ ...m, forged: forge(m, i), depth: Number.isInteger(m.depth) && m.depth >= 0 ? m.depth : m.at === 'end' ? 0 : null }))
    const prefix = items.filter(x => x.depth == null).map(x => x.forged)
    const byDepth = new Map()
    for (const x of items.filter(x => x.depth != null)) {
      if (!byDepth.has(x.depth)) byDepth.set(x.depth, [])
      byDepth.get(x.depth).push(x.forged)
    }
    if (original.some(m => typeof m?.id === 'string' && m.id.startsWith('preinject-'))) return next()
    const result = [...original.slice(0, pos), ...prefix, ...original.slice(pos)]
    for (const depth of [...byDepth.keys()].sort((a, b) => b - a)) {
      const at = Math.max(0, result.length - depth)
      result.splice(at, 0, ...byDepth.get(depth))
    }
    if (result.length === original.length && chat === request.messages) return next()
    // 生产请求在进入 waterfall 前被宿主深度冻结，原地写入必然失败；
    // 合法途径是克隆载荷重新派发。克隆在第二轮因注入 ID 去重而短路，不会递归。
    const clone = { ...request, messages: result }
    processed.add(clone)
    processed.add(result)
    return ctx.llm.stream(clone)
  })
}
