# 上下文预注入

面向 DSH Desktop CLI 0.2.2-rc.5。按 Derstedt 的 Newapi-tavern 1.0.1 行为独立适配。无构建步骤，使用宿主的 @deepseek-ai/schemastery。默认关闭。

## 安装和配置

在 DSH 插件管理选择「添加本地目录」或从 npm 安装本包，选中本插件目录。确认应用结果，如宿主提示重启则重启。卸载或关闭总开关可停用。

打开「设置 → 上下文预注入」（不是插件详情）。页面读取现有配置，修改只留在当前草稿，离开前点保存。通过原生 configForms 按读取时的版本原子提交，拒绝时可先导出草稿再重新读取。无需手改 Profile。用箭头调整方案优先级和消息顺序。

**消息注入**：支持 system/user/assistant 三种身份。位置二选一：「系统消息后」（默认，插在开头的 system/developer 之后）或「对话末尾」；填写深度则覆盖位置——深度 0 为对话最末尾，1 为最后一条消息之前，依此类推。方案的「角色名/用户名」非空时，注入正文里的 `{{char}}`/`{{user}}` 会被替换；留空则占位符原样发出。

**发包前正则变换**：每套方案可带最多 256 条正则（`/模式/flags` 或裸模式，替换支持 `$1` 分组），按作用对象（用户消息/助手消息/两者）和最小深度门槛过滤，只改写发给模型的临时副本，**不改动会话记录，也不影响模型新输出的内容**——模型回复该写什么词还是写什么词。未匹配的字符串原样发出；无效正则静默跳过。

**导入 JSON**（最多 8 MiB）支持四种格式，经确认会替换草稿并关闭总开关：① 完整插件配置；② 消息数组或含 messages 的对象；③ SillyTavern 规则文件（rules：enabled 为 false 的规则跳过，target=system 映射系统消息后，target=last_user 映射对话末尾，其他 target 报错）；④ **SillyTavern 完整预设**（含 prompts + extensions.regex_scripts）：marker 占位条目、空内容、prompt_order 中禁用的条目自动跳过；injection_position 0 映射系统消息后，position 1 映射对应深度；正则脚本只导入 `promptOnly: true` 的发包规则（placement 1=用户、2=助手、兼有=两者，minDepth 保留），界面展示类脚本丢弃；`temperature`、上下文大小等生成参数不属于注入层，需在 DSH 服务商或会话设置里另行配置。可导出全部或仅当前方案消息。

编辑 plans 列表，每项 name 唯一，enabled 独立启用。**provider、model 支持多值**：界面提供从宿主真实渠道目录（remote.llm + llm-pi-ai 配置）读取的多选下拉，勾选任意个，也可手动输入目录外的自定义 ID；一个都不勾为不限，勾选后请求 ID 命中其一即算通过（数组形式存储；逗号分隔的字符串存量配置自动兼容为数组）。preset 留空不限，非空按 ID 精确匹配。所有非空条件同时满足才选中。active 留空取首个启用且匹配的方案，指定名称时不回退。建议把精确规则放在通用规则前。messages 最多 512 项，按 order 升序，同值保持原顺序。示例：

```json
{"enabled":false,"active":"demo","plans":[{"name":"demo","messages":[{"role":"user","content":"给出一对反义词","order":1},{"role":"assistant","content":"冷、热","order":2}]}]}
```

## 离线测试和 JSON 转换

在带 DSH 安装目录和运行时环境变量的 PowerShell 中，从本插件目录运行：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& $env:DSH_NODE_EXECUTABLE ./test.js | Out-String
& $env:DSH_NODE_EXECUTABLE ./transfer.js import ./messages.json demo | Out-String
& $env:DSH_NODE_EXECUTABLE ./transfer.js export ./config.json demo | Out-String
```

转换器接收独立 UTF-8 JSON 文件。import 接受消息数组、含 messages 的对象或完整配置，输出关闭状态的配置；export 从完整配置输出指定方案的 messages 对象。只输出到标准输出，不读取或写入 Profile，与设置页的文件按钮互相独立。

## 缓存命中（prompt caching）

- **前缀注入、深度注入、无 minDepth 的正则：均不破坏缓存。** 前缀注入内容逐字节稳定；深度注入位于对话尾部，不影响前缀匹配；确定性正则对同一历史消息每轮产出相同字节。
- **带 minDepth 的正则是唯一的缓存杀手。** 消息深度随对话增长而变化，某条消息跨阈值后其字节突然改变，缓存前缀从该处塌方且每轮位置漂移。按次计费的渠道无需在意；按 token 计费（尤其缓存命中价与未命中价差距大的渠道）建议关闭带 minDepth 的规则或接受全量变换。
- 实证方法：响应 usage 里的 `cachedContentTokenCount`（Gemini 系隐式缓存一般 1024 token 起才生效）。

## 机制和限制

监听 llm/stream，校验 currentInitiator().session.id 与请求 sessionId，跳过有 purpose 的辅助调用。宿主在派发前将请求对象深度冻结，因此变换采用克隆请求重派：监听器内构建新消息数组后以 ctx.llm.stream 重新派发克隆副本，用已处理标记防止无限递归；冻结的原始请求与会话记录均不被修改。保留连续 system/developer 前缀，不追加会话记录，不代理网络。正则未命中时原消息对象保持引用不变。注意注入的 system 身份消息在部分服务商链路会被宿主包装为 <system-reminder> 降格为 user——这是宿主 pi-ai 适配器对中段系统消息的通用行为，不影响内容送达。示例会发送给模型，参与上下文消耗，可能不计入宿主发送前预算。改配置后历史请求不能仅凭会话日志复现。匹配的子 Agent 也可能生效。没有 initiator 的调用不生效。此层没有原始 HTTP 路径及 previous_response_id，无法照搬网关的续传判断；依赖服务端会话的适配器应避免启用。离线测试使用真实 Cordis waterfall 与配置库，人工构造请求和 Agent；不覆盖安装、设置页、在线模型及提供商序列化。

## 版本历史

- 1.4.1 · 2026-12-14 20:16 北京时间：README 新增缓存命中专题（minDepth 正则是唯一缓存杀手及计费取舍建议），安装说明改为面向公开用户，版本历史脱敏。无代码变更。

- 1.4.0 · 2026-12-14 14:42 北京时间：provider/model 过滤器升级为多值数组——界面提供读取宿主真实渠道目录（remote.llm 服务 + llm-pi-ai 配置命名空间）的多选下拉，支持目录外自定义 ID，空数组为不限；存量字符串配置（含逗号分隔）自动兼容。注入行为本身不变。

- 1.3.2 · 2026-12-14 12:00 北京时间：**修复张冠李戴注入**：active 非空时未命中方案名不再静默回退到列表第一个启用方案（曾导致激活方案 A 期间方案 B 的内容仍被注入）；配置侧目标方案重排至首位并移除空方案作为双保险。

- 1.3.1 · 2026-12-14 02:21 北京时间：**修复致命缺陷**：宿主派发前深度冻结请求对象，此前的原地写入在生产环境完全不生效；改为克隆请求重派 + 递归防护，测试改用生产保真的冻结请求与递归派发模拟。

- 1.3.0 · 2026-12-14 02:09 北京时间：新增 system 角色注入、深度定位（0/1/N）、发包前正则变换管线（placement + minDepth）、{{char}}/{{user}} 占位替换、SillyTavern 完整预设导入（prompts 与 promptOnly 正则脚本，界面与 CLI 双通道）。

- 1.2.0 · 2026-12-14 01:01 北京时间：新增每条消息的注入位置（系统消息后 / 对话末尾）、SillyTavern rules 文件直接导入（界面与 CLI），导出保留末尾位置标记。

- 1.1.0 · 2026-12-14 00:49 北京时间：新增中英文设置页、方案与消息编辑排序、JSON 导入导出、版本冲突提示和实时配置。

- 1.0.0 · 2026-12-14 00:34 北京时间：新增请求级对话预注入、方案筛选与排序、重试去重、离线 JSON 转换。
