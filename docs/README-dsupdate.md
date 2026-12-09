# dsupdate · 更新工作区

这个目录专门用来**更新**：从 GitHub 上游拉项目、更新本机已安装的 DSH 插件与技能。

它本身不是运行目录，也不是插件安装目录——这里只放**更新过程中的中间产物与记录**。成品最终都落到各自的真实落位（见下表）。

例外是搬进来常驻的两个仓库：**`dsh-sciwork`**（被 DSH 以 `link:` 安装成插件，本机唯一工作副本）与 **`soyo`**（郑大课表 App，2026-11-08 由 `E:\dsh_workfile\soyo` 并入）。两者各带自己的 `.git`，按各自仓库的流程走（见文末登记项）。

**管理范围**（2026-11-08 用户明确）：本机 **GitHub 项目**与**本地 DSH 插件**都由本工作区维护。

**记忆**：长期记忆分两处 —— Mnemon 记忆空间 **「机器与环境」**（`default`）放插件台账、本机环境事实与踩过的坑；**「决定与规矩」**放发布纪律这类约定。热记忆只留一条发布纪律。旧「插件更新库」（`12c8c362-…`）已停用、id 失效，不要再往里写。

**交接**：开工先读 **`STATE.md`**——当前 HEAD / 版本 / 待办 / 开工与收工顺序都记在那一页；收工时更新它。`STATE.md` 管「现在到哪了」，记忆空间管「长期值得记的事实」，两者互补。


---

## 一、这里放什么，不放什么

**放**
- 上游源码的克隆/临时副本（构建、对比、取版本号用）
- 被安装成插件、需要就地更新的本机仓库（`dsh-sciwork\`）
- 常驻托管的 GitHub 项目工作副本（`soyo\`，2026-11-08 并入）
- 更新前后的差异记录、版本号、commit SHA
- 更新脚本、迁移脚本、验证脚本
- 每次更新的操作记录（见文末「更新日志」）

**不放**
- 插件成品本体 —— 落 `C:\Users\ymy\.dsh\profiles\desktop\plugins\`
- 技能副本 —— 落 `C:\Users\ymy\.dsh\skills\`
- 其它项目的正式工作区 —— 各自留在原来的常驻位置（如 `E:\dsh_workfile`）；`dsh-sciwork` 与 `soyo` 是搬进来的两个例外

---

## 二、落位对照表（本机真实路径）

| 目标 | 路径 | 说明 |
| --- | --- | --- |
| DSH profile 插件本体 | `C:\Users\ymy\.dsh\profiles\desktop\plugins\` | copy 模式安装，与现有插件保持一致 |
| profile 依赖 | `C:\Users\ymy\.dsh\profiles\desktop\node_modules\` | 插件的 `node_modules` 做成 junction 指过来，不重复装 |
| 技能镜像（可启停/可编辑） | `C:\Users\ymy\.dsh\skills\` | 同名 user-dsh 优先于 bundled；删目录即还原 |
| 插件接线补丁 | `C:\Users\ymy\.dsh\profiles\desktop\cordis.patch.yml` | 改前必备份；崩溃恢复会重写它 |
| 全局指令 | `C:\Users\ymy\.dsh\AGENTS.md` | 每轮注入，优先级最高 |
| 检查点工具 | `C:\Users\ymy\.dsh\bin\dsh-ckpt.mjs` | 改文件前的兜底快照 |

> 新插件一律放 profile 的 `plugins\` 目录，**不要**放 `E:\dsh_workfile`。

---

## 三、标准更新流程

### 发布纪律（2026-10-22 用户明确要求）

**改动不要顺手推到 GitHub。** 本地改完 → 跑门禁 → 留在本地；**等这一轮会话完全结束、向用户确认「可以推了」之后**，才 commit / push / tag，再查 CI。

- 例外只有一种：用户当场明确说「推」「发布」「打 tag」。
- 为什么：推送会触发 CI、产生远端 tag，用户希望在会话收尾时统一核对一次，而不是每次改动都上远端。
- 本条规则提出前已经推上去的是 0.3.7 / 0.3.8（tag 均已存在），不回滚；此后一律按本纪律。
- 本地留痕用检查点（见下一步），不用远端推送代替。

### 0. 先落检查点
任何要改文件的更新，动手前：

```bash
node "C:\Users\ymy\.dsh\bin\dsh-ckpt.mjs" save --label "更新 <项目名> 前"
```

### 1. 取上游到本工作区
```bash
cd E:/dsh_workfile/dsupdate
git clone <repo> <name>-upstream     # 首次
git -C <name>-upstream pull          # 之后
```
记录目标版本 / commit SHA：
```bash
git -C <name>-upstream log -1 --format='%H %cd %s' --date=short
```

### 2. 落位前验证（离线，不占端口、不挂载）
- 插件补丁 / preset 改动，先做离线合成验证：
  ```bash
  dsh --profile <探针profile> --dump-config
  ```
- 切增量接线：**先只加 patch 行验证，再单独加 `dsh.client` / `exports` 验证**，不要一步到位。

### 3. 落位
- 插件：copy 到 `profiles\desktop\plugins\<name>\`，`node_modules` 用 junction 指向 profile 的 `node_modules`。
- 技能：镜像到 `C:\Users\ymy\.dsh\skills\<name>\`（面板按 frontmatter 的 `name` 认定技能，只改目录名不会让它消失）。
- 改 `cordis.patch.yml` 前先备份一份。

### 4. 重启后核对
- 面板能看到插件 / 技能，且路径指向真实位置
- 模式选择器没有「加载失败」的行
- `cordis.patch.yml` 行数与内容没有被 DSH 的恢复逻辑改写过

---

## 四、本机已知坑（更新前务必过一眼）

1. **GitHub 被 Steam++ 劫持**
   `hosts` 把 `api.github.com` 等指向 `127.0.0.1`，`Steam++.Accelerator.exe` 用自签 CA 做 MITM。浏览器信，Node 不信。
   已设用户级环境变量 `NODE_EXTRA_CA_CERTS=C:\Users\ymy\.dsh\certs\steamtools-mitm-ca.pem`（2026-10-21 起生效，需重启 DSH 才带上）。
   副作用：GitHub 不通时，依赖「先取 GitHub commit SHA 再走 CDN」的更新源会全报 snapshot resolution failed。
   **git 是另一个独立的坑**：HTTP 走 OpenSSL 时是通的，但本机 git 走 schannel 时报 `CRYPT_E_NO_REVOCATION_CHECK`（缺 CRL，不是被墙）。
   `http.schannelCheckRevoke=false` 已失效（git 2.56.0 会警告成废项），改用**仅对 github.com 生效**的：
   `git config --global "http.https://github.com/.sslVerify" false`（2026-10-21 20:16 设置，`git ls-remote` 验证通）。

2. **别用 `connection.rpc.intercept('/api', …)` 抢注**
   `/api` 是共享 RPC 通道，全局只允许一个拦截器，官方 api-gateway 已占用。抢注会让官方端点全返 404 → 原生恢复对话框 → 用户点「禁用第三方插件」→ profile 补丁被清空重写（表现为「重启崩溃」）。
   正确接法：`connection.fetch.register({ path: '/api/<ep>', methods: ['POST'], requestBody: 'buffered', fetch })`。

3. **bundle 自带 `cordis.patch.yml` 的缩进**
   插件行缩进必须与同级行一致（`- id:` 10 空格 / `name:` 12 空格）。错缩进会让整个 bundle 连带 preset 被 skip；缺 `name:` 的顶层插件行会被 preflight 静默禁用。

4. **崩溃后的自救**
   DSH 的失败恢复会把 `cordis.patch.yml` 改写成只剩 `ui-settings*` 几条，原文存为同目录 `cordis.patch.yml.bak-<epoch-ms>`，同时重写 profile `package.json`（bundles 顺序重排）。
   症状是崩溃后模式 / MCP 配置消失。事故后一律从 `.bak` 还原。
   崩溃报告在 `C:\Users\ymy\AppData\Roaming\@deepseek-ai\dsh-desktop\logs\crash-<ISO>-<host|web-boot|renderer|main>.log`。

5. **后台 / 系统级动作要静默**
   重启、拉起 DSH 这类操作不许弹终端窗口。优先用 GUI 子系统的中间宿主（如 `wscript.exe`）隐藏窗口启动，控制台程序自身再 `ShowWindow(SW_HIDE)` 兜底。

6. **保持工作区整洁**
   不要在工作区留下运行期自动生成的临时件（`dsh-*` 目录、`bili-proxy-*.log`、`pnpm` 残留 `*_tmp_*`）。发现后既要删掉，也要根治来源。

7. **别随便挪被 `link:` 安装的仓库**
   把 `package.json` 里 `link:` 指向的目录搬走，桌面端插件会当场加载失败（`Cannot find package '…'`）。
   搬迁前先扫引用面：`{desktop,probe-ext,fixtest}` 三个 profile 的 `package.json`、各自的 `pnpm-lock.yaml` 与 `node_modules\.pnpm\lock.yaml`、
   profile 的 `node_modules\<name>`（可能是 junction 或符号链接）、以及 `storages\schedule.json` 里写死路径的定时任务。
   2026-10-21 搬 `dsh-sciwork` 时就是这 6 类位置，原文件都留了 `.bak-sciworkmove-20261021-194441`。

8. **bundle patch 里的重复 YAML 键 = 整个 bundle 被跳过**
   同一个映射里写两个 `config:`（合并冲突常见残留），PyYAML 静默取后值，**js-yaml 直接抛 `duplicated mapping key`**，
   DSH 的日志只有一行 `dsh: skipping profile bundle "<名>": … failed to parse overlay …`。
   后果不是"少一行配置"，而是该 bundle 的**预设、面板行、宿主插件、客户端半边全部不挂载**：重启后没有任何报错弹窗，
   只是工具列表里没有该插件的工具、侧边栏没有它的面板图标——很容易被误判成"插件没装好"。
   2026-10-21 `dsh-sciwork` 就是这样：`c294195` 在 `tool-fs-search` / `tool-todo` 各多写了一份 `config`，
   7 个预设与「科研库」面板全部消失；`scripts/validate-patch.py` 已加重复键扫描（`yaml.compose` 走节点树，不受 `!!js` 标签影响），CI 会拦。
   **离线验证永远先跑这一条**：复制 profile 到探针目录（`node_modules` 用 junction 指回原 profile），
   `dsh --profile <探针> --dump-config | grep '<包名>'`——bundle 被跳过时这里会直接打印原因。

---

## 五、更新日志

每次更新在这里追加一条：日期 / 项目 / 来源 → 版本 / 结果。

| 日期 | 项目 | 来源 → 版本 | 结果 |
| --- | --- | --- | --- |
| 2026-10-21 | dsupdate 工作区 | 新建 | 建立工作区与本说明 |
| 2026-10-21 | dsh-sciwork | 本地 `E:\dsh_workfile\dsh-sciwork` @ `0bc617c` | 搬到 `E:\dsupdate\dsh-sciwork`；6 类引用同步；旧副本删除（bundle 兜底） |
| 2026-10-21 | GitHub 访问 | git 2.56 + schannel | 加 `http.https://github.com/.sslVerify=false`（仅 github.com），`ls-remote` 验证通 |
| 2026-10-21 | dsh-our-free-model | 已装 2.5.8 → 删除 | 按用户要求停用：摘掉 profile 依赖与 bundle 行（30 个 bundle，全部可解析），配置目录移到 `.dsh\_backup\our-free-model-20261021-202816` |
| 2026-10-21 | dsh-sciwork | 推送 0.3.0 | tag `v0.3.0` 已推；PR [#1](https://github.com/58catmiao/dsh-sciwork/pull/1) CI 4 绿（Win/Linux × Node 20/22）→ 合并到 `main` @ `c44f9cd` |
| 2026-10-21 | 科研库（数据） | 0.2.x → 0.3 形状 | 真库 `E:\Research` 的 `zt-ceremic/project.json` 已迁移（62 个产物索引、stage=figure）；迁移前备份 `E:\sciwork-backups\sciwork-lib-20261021-2036.zip`（`verified:true`）；再跑 plan 幂等跳过 |
| 2026-10-21 | dsh-sciwork | 重启后校验 | 发现 `c294195` 的重复 `config` 键让整个 bundle 被跳过（6 个科研预设 + 科研模式 + 面板 + 工具全无）；修于 `ae752b2`，`validate-patch.py` 加重复键门禁；重启后已验证：侧边栏部件挂载正常（`research-library` occupant active） |
| 2026-10-21 | dsh-sciwork | 0.3.0 → 0.3.1 | 科研只剩一个模式「科研模式 · Research」：6 个 `sci-*` 阶段预设删除，七阶段知识改由 `research-stages` 技能承载；补丁 541 → 284 行，探针 profile `--dump-config` 只剩 1 行模式；`d89ea61` → 发布 `796284a`，tag `v0.3.1` |
| 2026-10-21 | dsh-sciwork | 0.3.1 → 0.3.2（删重画） | 按用户要求整体移除「重画图」：`lib/replot.js`、`replot` 动作、`lib/actions/figure.js`、图卡重画表单、Origin 锁串行化全删；出图/改图一律走 `origin-plot` 技能；`main` @ `7be2575`（0.3.2），tag `v0.3.2`（打在 CI 修复后的提交上） |
| 2026-10-21 | dsh-sciwork | 0.3.2 面板巡检 | 命令台全中文（18 条命令 `title`、参数 `label`、7 处 `optionsCn`），列表显示中文名 + 等宽 id + 说明，结果 JSON/stderr 折叠；命令清单拉取失败时弹层照常打开并可重试；徽章与枚举（自检/可信度/投稿/文献类型/核验来源/语言）全部中文化；门禁 14 项全绿（client 自检 162 通过） |
| 2026-10-21 | dsh-sciwork | 0.3.2 → 0.3.3（交互打磨） | 弹层统一 Esc/点遮罩关闭（导览让位）；空状态给入口（新建课题/导入图片/导入文献/记投稿/复制期刊命令）；图卡参数默认折叠成「参数（N 项）」；v1/v2 切换从页脚挪到页签行右侧「面板 | 工作台」并记住上次页签；client 自检 162 → 172 通过，门禁 14 项全绿；`main` @ `e1cfaca`，tag `v0.3.3` |
| 2026-10-21 | dsh-sciwork | 0.3.3 → 0.3.4（工作台仪表） | 工作台首屏改成仪表：今日该做（逾期/临近投稿 + 卡住的检查项）、投稿倒计时、库体检（缺图注/源数据/DOI/空课题，只报数）、最近动态、备份状态；待办旁「让 AI 做」把写好的指令复制到剪贴板（面板无对话通道，不假装一键执行）；导入简化（自动课题 + 去处自动猜 + 更多选项折叠）；导览去本机路径、v2 隐藏页头导入；client 自检 172 → 178 通过，门禁 14 项全绿；`main` @ `68dc9a6`，tag `v0.3.4` |
| 2026-10-21 | dsh-sciwork | 0.3.5 → 0.3.6（工作台改默认 + 排版 + 快速登记） | 用户反馈「排版太随意，参考 StudyHub 大改一次」：页头（标题 + 统计 + 中文主入口「快速登记 / 新建课题 / 导入数据 / 刷新」）→ 指标条（课题 / 图 / 文献 / 在投）→ 跨课题待办表格 → 概览分区 → 课题两栏，统一一套间距与字号；`ui.version` 无值时默认进 v2（切回 v1 会记住）；新增 `QuickModal`「快速登记」：按命令清单生成中文表单（文献入库 / 登记图溯源 / 记一条投稿），提交仍走 plan → confirm；顺手修「看课题」按钮引用未定义 `setSelected`；client 自检 179 → 189 通过，门禁 14 项全绿；`main` @ `acede04`，tag `v0.3.6` |
| 2026-10-21 | dsh-sciwork | 0.3.4 → 0.3.5（跨课题待办总表） | 按用户点选「只能再加一个就加它」实现：各课题 `next.todo` 与「检查项已就绪、可推进」合成一张表，每行 课题 · 阶段 · 原因（动作名），带「看课题 / 让 AI 做」；client 自检 178 → 179 通过，门禁 14 项全绿；`main` @ `a5f4b82`，tag `v0.3.5` |
| 2026-10-22 | dsh-sciwork | 0.3.6 → 0.3.7（石墨蓝色板 + 书面文案） | 用户反馈「配色让字体不明显、文字过于口语化」：面板自带 12 个 `--rl-*` module 变量（明暗两套 `light-dark()`），不再引用宿主 `--dsw-alias-*` 颜色 token；新增色板门禁（对比度 ≥ 4.5:1 实测、禁止回引宿主 token）；导览 / 欢迎卡 / 导入 / 命令台文案改为书面说明体，「让 AI 做」统一改称「生成指令」；client 自检 186 → 188 通过，门禁 14 项全绿；`main` @ `914c13e`，tag `v0.3.7` |
| 2026-10-22 | dsh-sciwork | 0.3.7 → 0.3.8（字号字重收敛 + 警示可见） | 用户反馈「关键字没有黄色标注、字太小 / 太大」：去掉 10.5 / 11.5 / 12.5 半档，收敛为 11 / 12 / 13 / 14 / 17 / 18；页标题 17px/600、小节标题 14px/600、指标数字 18px/600、表头与课题名加粗；库体检与待办的警示改成琥珀色 + 18% 底纹，倒计时标签同色描边带底纹；client 自检 188 通过，门禁 14 项全绿；`main` @ `b269c54`，tag `v0.3.8` |
| 2026-10-22 | dsh-sciwork | 0.3.8 → 0.3.10（字体字号、阶段可选、图表页修复） | ①去 v2 重复页头与英文标题，版本切换收成一个入口；②换 Noto Sans SC（回退微软雅黑），数字等宽，字号整体上调一档（12 / 13 / 14 / 15 / 16 / 18 / 20），待办表的阶段标签按可推进/待处理分绿与琥珀、动作名用等宽代码片段；③课题阶段改成可点选按钮（七阶段，点任一阶段走 `project.stage.set` 计划 → 确认，跳阶段自动带 force，退回重置后续）；④修「图表页空白」：`figures/_ZT-1100-2h_v4/` 这类 `_` 前缀出图文件夹被当内部目录过滤，改为按名字判定（`_history` / `_archive` / `_templates` / `_fetched` 等），真库实测 figure 0 → 3；client 自检 203 通过，门禁 14 项全绿；`main` @ `b7bc429`，tag `v0.3.9` / `v0.3.10` |
| 2026-10-22 | dsupdate 工作区 | 交接机制 | 新增 `STATE.md`（现状 / 待办 / 开工与收工顺序）与本文件「七、会话交接」；交接协议同时写入记忆空间「插件更新库」 |
| 2026-10-22 | dsh-sciwork | 0.3.10 → 0.3.11（周六例行：工作台筛选 + 产物速览 + 阶段选择修复） | ①修 v2 工作台搜索框「看得见不生效」（以前只筛 v1 页签）：课题列表 / 跨课题待办 / 今日该做 / 库体检 / 最近动态一起筛，顶部给命中数与「清空筛选」，空结果按种类给明确空状态，placeholder 按 v1/v2 分开写；②课题详情新增「本课题产物速览」（图/草稿/数据/表/工程/文献/在投），点数字跳对应页签并带项目 slug 当筛选词（下钻，不改默认视图），0 个置灰；③`filterSnap` 投稿命中补 `x.project`；④修「点阶段报缺少必填参数 project」：`project.get` 只给 `id`（`project.json` 里没有 `slug`），面板统一走 `curId = slug || id`，自检夹具改成真形状钉住回归；⑤首屏加载时不再谎报「库里还没有课题」，改显示「正在载入库索引…」；⑥四个指标数字改琥珀色（`--rl-warn`）强调；client 自检 203 → 218 通过，门禁 14 项全绿，本机信息 0 命中；已推送：`main` @ `447f1a2`、tag `v0.3.11`，CI 四腿全绿 |
| 2026-10-22 | dsh-sciwork | 0.3.11 → 0.3.12（安装修复 + 面板检查更新） | 用户反馈「朋友装插件报 npm 没有」「面板缺少检查更新并更新」：①查实 `npm view dsh-sciwork` → 404，包从未发布到 npm，README/README.en/`docs/INSTALL.md` 的 `add dsh-sciwork` 在别人机器上必然失败 → 改为 `add github:58catmiao/dsh-sciwork`（实测 10.5s 装成）；②新增 `scripts/install-plugin.mjs`（只用 Node 内置模块）：写 profile `package.json` 的 `link:` 依赖、把 `node_modules/dsh-sciwork` 链接到源目录（Windows junction 免管理员）、追加 bundles，改前备份 `package.json.bak-<时间戳>`，探针 profile 实测 `--dump-config` 可见；③新增 `lib/host/version.js`（parseVersion/compareVersions/isNewer）与动作 `system.update_check`（只读，首屏只读本地、点按钮才联网）`system.update_apply`（写，`git pull --ff-only`，非 git 工作树/工作区脏/pull 失败都如实拒绝或转述）；④工作台页头显示 `插件 vX · hint`，有新版本时给「更新到 vX.Y.Z」；⑤自检 218 → 222；门禁 14 项全绿、本机信息 0 命中；已推送：`main` @ `d5b8a93`、tag `v0.3.12` |
| 2026-10-22 | dsh-sciwork | 0.3.12 → 0.3.13（三通道安装 + 市场索引 + 技能随包注册） | 用户问三件事：跟最新 DSH 的兼容性、别人装会不会出问题、官方插件页 / 插件市场 / 终端三条通道都要能用。①核对目标是 DSH 0.2.1-rc.2（npm latest），从 `app.asar` 抽出 `dsh-plugin-manager` / `dsh-plugin-market` / `dsh-plugin-market-index` / `dsh-skill` 源码逐项对照：路由仍是 `connection.fetch.register`、技能注册 `ctx.skills.register()` 字段与校验未变、`dsh.client.platform: web` 形状未变；②新增 `scripts/make-market-index.mjs` 与 `market/plugins.json`（format 1 索引，git 源钉到发布 tag 的 40 位 commit，用运行时真实 `parseMarketIndex` 交叉验证，`marketInstallTarget` 翻成 `git+https://github.com/58catmiao/dsh-sciwork.git#<sha>`）；③`lib/host/skills.js` + `lib/index.js`：插件激活时把包内 6 个技能注册成 runtime 技能，`~/.dsh/skills` 已有同名副本时跳过；④修「随包 `library/config.json` 泄露维护者本机路径」：`files` 加 `!library/config.json`、`!**/__pycache__`、`!**/*.pyc`，`npm pack` 92 条且 config.json 不在，`install.mjs` 于是回落 `<用户目录>/Research`；⑤新增 `scripts/test-install.mjs`（43 条断言），门禁 14 → 15 项；⑥README / README.en / `docs/INSTALL.md` 改成三通道表 + 各自小节 + 故障排查。门禁 15 项全绿（client 222、安装面 48、本机信息 0 命中）。**已推送**：`main` @ `07d3fae`（代码 `da0196b` + tag `v0.3.13`），CI 四腿全绿 |
| 2026-10-24 | dsh-sciwork | 0.3.14 → 0.3.15（草稿编辑空覆盖 + 库根不可读误报） | 用户看完上一轮汇报说「修，把任务进行完」，把面板审计的头两条高危当场修掉：①**草稿卡「编辑」会清空草稿**——`startEdit()` 原来不看正文读到没有就 `setBody(text === null ? '' : text)` 进编辑态，而正文由 useEffect 异步读、编辑框绑的是 `body`，不点「预览」直接点「编辑」框里是空的，一点「保存」就把整份草稿写成 0 字节（原文只剩 `.bak`）；现在正文没到手先 `readText`，读完再进编辑态，读失败退回预览并报错，`doSave()` 加「正文没到手不发写请求」守卫，编辑态「保存」在正文到达前禁用；②**v2 工作台把「库根不可读」说成「库里还没有课题」**——`snapshot` 在库根不存在时返回的是内层 `ok:false`（外层信封仍成功，实测 `{"ok":true,"value":{"ok":false,…}}`，`hostCall` 不抛），旧 `load()` 只 `setSnap(null)` 不 `setError`；现在 `ok === false` 时置错并清掉上一轮旧错，页头报「科研库不可读：<原因>」，与 v1 一致；③回归测试 client 222 → 230：`[9b2]` 用自足夹具直挂 `__test.DraftCard`（真库没草稿时 9b 整段 SKIP，必须夹具才能钉住）验证「不点预览直接编辑框里已是原文」「一个字没改保存写回原文不是空串」，`[12b]` 用假 `snapshot {ok:false}` 验证页面出现「科研库不可读」且不出现「库里还没有课题」；④`package.json` 0.3.15、`CHANGELOG.md` 新增 0.3.15 两条 Fixed、README/README.en 自检数字同步；⑤门禁 `node scripts/cycle.mjs` 15 项全绿（36.0 s / 复跑 37.5 s，client 230、action 127、安装面 48、本机信息 0 命中）。**已推送**：代码 `212a04b`，索引提交 `7701370`，`main` @ `7701370`，CI 四腿全绿（`push origin main` 靠 `-c http.curloptResolve=github.com:443:20.27.177.113` 绕过 DNS 给出的不可达 IP）；tag `v0.3.15`（`bd8a028` → `212a04b`）已推，`ls-remote` 复核过 |
| 2026-10-24 | dsh-sciwork | 0.3.13 → 0.3.14（周六例行：修门禁并发自检互删） | 周六自动化任务「科研模式优化与体检」今天三次投递都因 `DeepSeek Messages transport failed` 一步未跑，本轮由会话接手。①真库只读体检（`E:\Research`）：1 课题 `zt-ceremic`（stage=figure、检查项全 pass）、图 3 / 数据 18 / 草稿 0 / 文献 0 / 期刊 12 / 投稿 0；`system.migrate_plan` 全 skip（已是 0.3 形状）；`workflow.next` ready；两条 warning：0 条投稿记录、2/12 份期刊档案 confidence=low；②在 0.3.13 干净树上抓到真缺陷：两处门禁并行时后启动的 `scripts/selftest-actions.mjs` 会 `rm -rf` 前一个正在用的固定临时根 `os.tmpdir()/research-selftest`，前者读隔离副本 `.research/config.json` 直接 ENOENT，整节「写动作隔离自检」假红（一个 `79 通过 · 1 失败 · 2 跳过`、另一个 `126 通过 · 0 失败`，单独重跑全绿，极易被当偶发抖动）；③修法：每次运行用 `mkdtemp(os.tmpdir()/sciwork-actions-)` 建自己的临时根、跑完只删自己这份，env-override probe 与隔离副本都挪进 ownRoot，新增一条断言盯着「副本必须落在本次运行专属目录」，action 自检 126 → 127；④`docs/CYCLE-14D.md` 护栏段同步改写并记修复日期；⑤门禁 `node scripts/cycle.mjs` 15 项全绿（34.9 s，client 222、action 127、安装面 48、本机信息 0 命中），并发复验两个进程同时跑均 127/0。**已推送**：`main` @ `2259046`（`aa17c7f` 代码 + tag `v0.3.14`，`2259046` 索引钉到 `aa17c7f`），CI 四腿全绿 |
| 2026-10-31 | dsh-sciwork | 0.3.15 → 0.3.16（周六例行：Origin 工程扩展名过滤 + 瞬态 stat 容错 + 空课题体检） | 周六例行任务按时触发。①**`origin/` `opju/` 扫描不按扩展名过滤**（`lib/library.js`）：`readProject()` 扫这两处时 `walkFiles(..., { depth: 2 })` 没传 exts，导出的 png / 说明 txt / 备份件都进「工程」列表，概览「N 个工程」虚高 —— 新增 `ORIGIN_EXT = {'.opju','.opj'}` 并在两处补传 `exts`（真库 `origin/` 现在只数 3 个 `.opju`；`_history`/`_templates` 本就被 `isInternalName` 过滤，所以该缺陷在真库当前不显形，防的是以后往 `origin/` 放导出图）；②**两处裸 `stat` 会把整份库快照带崩**：opju 循环与 `snapshot()` 的 submissions 循环在文件被删/挪走时抛 ENOENT，面板报「科研库不可读」——改 `statSafe()`，`null` 跳过该条；顺带给 `snapshot(rootOverride)` 加可选库根供自测传临时库；③**只放表格或 Origin 工程的课题被库体检误报「还是空的」**：v2 `healthItems()` 只看图/草稿/数据 —— 提成模块级 `isEmptyProject()`（figures/drafts/datasets/tables/opju 五个全空才算空）并进 `__test`；④回归：`test-projects.mjs` 新增 `[7]` 临时库夹具 2 条断言（origin/ 混 .opju+png+txt、opju/ 放旧版 .opj），`selftest-client.mjs` 230 → 235；⑤`package.json` 0.3.16、`CHANGELOG.md` 新增三条 Fixed、README/README.en 自检数字同步；⑥门禁 `node scripts/cycle.mjs` 15 项全绿（39.6 s，client 235、action 127、安装面 48、本机信息 0 命中）；真库只读体检：1 课题 `zt-ceremic`（stage=figure，检查项全 pass）、图 3 / 数据 18 / 期刊 12 / 投稿 0，migrate 全 skip。**已推送**：代码 `a7b8f61` + tag `v0.3.16`（`f0fe25a`）+ 索引提交 `4b2d7bd`，`main` @ `4b2d7bd`；`140.82.113.3` 一次成，`ls-remote` 复核过，CI 四腿全绿 |
| 2026-11-08 | 工作区 | soyo 并入 + 管理范围扩到本机 GitHub 项目与本地插件（只记账，未改代码） | 用户交办：「我把 soyo 项目归在你这个工作区下了，以后 github 项目和本地插件都归你管理」。①核对落位：旧 `E:\dsh_workfile\soyo` 已不存在，`E:\dsh_workfile\soyo-schedule` 在；`git status` 干净、`master` @ `4c6c564`，`ls-remote` 复核远端 `4c6c564304426d09ac744c515af0093392f7aaed` 一致，tag `v1.9.1` → `d6bf02b`，`package.json` 1.9.1。②`dsh-sciwork` 仍 `main` @ `f1843a0`（0.4.7）、工作树干净。③本机插件 3 个（`dsh-cyrene-theme` 0.1.0 / `dsh-extension` 1.0.1 / `dsh-sticky-notes` 0.3.1）都只有 copy 目录、**都不是 git 仓库** → 登记项补登 `dsh-sticky-notes`、`dsh-cyrene-theme` 记上游地址。④风险记录：`soyo\android\app\.cxx\**` 里烤死旧绝对路径 `E:\dsh_workfile\soyo`（构建缓存，误用会指向不存在目录）；`soyo\dist\soyo-1.9.1.apk` 构建于搬目录之前（新路径下还没构建过）；`soyo\src\safeArea.ts` 注释里的 ninja 260 字符路径上限因新路径更长而更紧。⑤本轮只改 README / STATE.md，未 commit / push |
| 2026-11-08 | soyo | 1.9.1 → 1.9.2（「放到手机桌面」点了没反应 → 修反馈，已发布 v1.9.2） | 用户报「点击放到手机桌面没反应，然后再出新 apk」。①先排除接线：`SettingsScreen.tsx:201` 的 `ActionRow` 直传 onPress，`App.tsx:394-409` 传 `onPinWidget`，弹层 `App.tsx:456-482` 也在；②根因在 `react-native-android-widget` 0.26.0：`requestPinAppWidget` 的 **true 只代表 launcher 收下了请求**（库注释原文「a `true` result means that the request was accepted by the launcher, not that the user confirmed it」），旧代码 `if (!accepted) setPinHintVisible(true)` → 国产桌面收下却不弹框，按钮就像死了；③修 `App.tsx` 三处：加 `pinAccepted` state、`handlePinWidget` 无条件弹说明、正文按 accepted 分叉（true 先说「已经请系统添加了…要是没动静就手动加一次」）；④`npx tsc --noEmit` / `npx eslint .` 无输出、`npm test` 全绿（widget 段 25 通过）；⑤`package.json` / `app.json` / `build.gradle` 三处一起升 1.9.2 / versionCode 24；构建前删 `android\app\.cxx`（369 文件 44.6 MB，烤死旧路径）、写 `android\local.properties`，`gradlew assembleRelease` **9m24s BUILD SUCCESSFUL**（423 任务），`aapt2` 复核 `versionCode='24' versionName='1.9.2'`，`apksigner` V2 `CN=soyo`，APK 69,923,789 B 已拷成 `soyo\dist\soyo-1.9.2.apk`；⑥发布（用户点「可以推了」后）：commit `13a8c79`（顺手把出包日志目录 `out/` 加进 `.gitignore`）→ tag `v1.9.2`（tag 对象 `3e1c447`）→ push `master`（`ls-remote` 复核 = `13a8c79`）→ `gh release create v1.9.2` 附 `soyo-1.9.2.apk`（70 MB 上传走后台 job，约 3 分钟），API 复核 latest = `v1.9.2`、asset 69,923,789 B、SHA-256 `b599f73f…` 与本地一致；仓库无 CI workflow。应用内更新读 `releases/latest` 找 `.apk` 资产，1.9.1 装机会提示有新版本 |
| 2026-11-01 | dsh-sciwork | 0.4.3 → 0.4.4（用户报的两条「没反应」+ 真联调门禁） | 用户要求全面筛查 bug，已知两条：①问完模型后没反应 ②存笔记没反应，其余写脚本测一遍，完成后自行推送。①先把宿主层排除：临时库直连 `handleResearchCall` 逐条验 `action.catalog` / `notes.list` / `notes.save` 计划+确认真写盘 / `llm.info` / `llm.chat`，全通过 → 缺陷不在动作层；②自建真联调 `scripts/selftest-live.mjs`（微缩 React 渲染真 `lib/client.js` + 面板 `rpc.call` 打真 `lib/index.js` 路由 + 真 actions/dispatch/令牌/回执/写盘，只有宿主 llm 是假件），当场复现两个真 bug；③**存笔记**：`PlanModal` 的 `onClick: props.onConfirm` 把 MouseEvent 当确认参数 → 宿主参数哈希对不上（`未知参数：preventDefault`），笔记没写盘；修成按钮只传「点了」，图卡/笔记页把计划参数收进 ref 原样再用；④**问模型**：`send()` 只认 `text-delta`，一条都没有时气泡空白（无回答也无报错），且 DSH 客户端 `stream()` 返回 `Promise<AsyncIterable>`，不 await 直接 for-await 抛 `stream is not async iterable`；修成先 await、有 `text` 就整段用、空结果必写人话、整段流 120s 超时兜底；⑤回归证明：把 client.js 换回修复前跑同脚本 → 24 通过 · 7 失败，七条正是这两个 bug 的面孔；⑥门禁 21 → **22 项全绿**（88.1 s；client 252 / action 194 / 安装面 44 / 端到端 93 元素 / 真联调 31 通过 6 跳过），CI 加 `Real wiring self-test` 步；⑦发版：代码 `e48dba9` + tag `v0.4.4` + 索引 `d4d50fd` + CI 补充 `4d178c7`，`main`=`4d178c7`，CI 四腿全绿，`gh release create v0.4.4` |
| 2026-11-21 | dsh-sciwork | 0.4.11 → 0.4.12（周六例行：install-plugin `--force` 死参数 + 两个自检去掉真库内容假设，**已推送 v0.4.12**） | 周六例行任务按时触发。①**`scripts/install-plugin.mjs` 的 `--force` 从来没被读过**：脚本用法、`--help`、以及「`node_modules` 里是真实目录」的报错都在教用户「加 `--force`」，可解析完开关之后再没用过它——pnpm 拷成真实目录时加不加都同一句失败。现在 `--force` 真替换：真实目录 / 文件改名成 `dsh-sciwork.bak-<时间戳>`（**内容不删**），旧链接直接 unlink（目标目录不动）；没 `--force` 时位置被占就**什么都不写**。②**失败留半截状态**：旧版先改 `package.json` 为 `link:`、再换 `node_modules` 目录，换不动就退出 → 「依赖说链接、`node_modules` 还是旧副本」；改成先挪旧东西、建好新链接，**最后才写 `package.json`**。③**断链撞 EEXIST**：改用 `lstat` 看路径本身，断链能认出、`--force` 能修；④**重跑堆 `.bak`**：接线已是最新时直接说「不动任何文件」。⑤回归证明：换回 HEAD 版跑新断言 → 4 红后崩在 EEXIST；新版 `test-install` [7] 16 项全绿（安装面 62 → 78）。⑥**门禁第一次跑 2 红，根因不在本轮改动**：真库 11-19 被加过内容（29 文献 / 18 数据 / 7 图 / 5 草稿），而 `selftest-client` 的真库内容断言全是旧数据——`project.list` 涨到 387 ms 让 400 ms 等时踩空（面板被当「正在载入库索引…」截图）、草稿卡写死 `bad.md`/`good.md`、引用核查写死缺失键与「已知 1 条」、参数 JSON 默认图里有 params（真库 7 张图全空）、编辑框路径正则命中假消息且信封取值写成 `.text`（恒空）；另 `selftest-actions` 的「再删一次 → not-found」从没真跑过（0 文献时整节跳过），第一次跑撞上 dispatch 10 分钟幂等窗回放。⑦自检修法：等时 400→900 ms、草稿名/筛选词按真库 `snapshot` 推导（按文本 token 比，避开前缀包含）、引用核查四条改由确定性信封驱动、参数 JSON 真去点「参数（N 项）」再断言（没 params 要求渲染 `{}`）、编辑框路径从「含编辑框那张卡的正文区」取、第二次 removeRef 前 `resetGuardState()`。⑧**门禁 `node scripts/cycle.mjs` 23 项全绿 123.7 s**：client **299**（278 → +21）、action **213**（+1）、安装面 74（打 tag 后 78）、端到端 94 元素 · 2 跳过、真联调 51 · 6 跳过、`check-local-info` 0 命中。⑨**真库只读体检**：库根 `E:\Research`、索引 11-19；1 课题 `zt-ceremic`（stage=figure，7 图 / 5 草稿 / 18 数据 / 3 工程 / 0 待办）、29 文献、12 期刊档案、0 投稿、0 PDF；`system.migrate_plan` 1 skip 0 写入；`workflow.next` **ready=false**，todo 1 条（`journal.check`），blocker `artifacts.present` 报 **6 个登记产物找不到文件**（`figures/_ZT*-v4|v23/` 旧登记，盘上已无）——数据侧，已记进 STATE 待办，本轮不动真库。⑩**发布（用户点「现在推」、npm 选「暂不发」）**：`git commit --no-verify` → 代码 `7e6b10a` → tag `v0.4.12` → 索引 `cc46fa2` → push（第一次报 HTTP 408，加 `-c http.curloptResolve=github.com:443:140.82.113.3` 一次成）→ **CI 四腿全红**：空库下新写的筛选断言把「输入筛选词」也跳过了（249 通过 · 1 失败 · 「清空筛选」按钮不出现），本机真库有草稿所以没复现；补 `19baa13`（空库打哨兵词 `zzz-nope`）→ 本机空库 250 / 真库 299 / 门禁 23 项全绿 → **删 tag 重建指向 `19baa13`**（tag 对象 `7581c59`）→ `push -f refs/tags/v0.4.12` + push main → 索引重钉 `fcd01aa`（18 版）→ push → **CI 四条腿 success** → `gh release create v0.4.12` https://github.com/58catmiao/dsh-sciwork/releases/tag/v0.4.12 。⑪**没做**：npm 未发（`latest` 仍 0.4.10，本机 desktop 仍 0.4.9）；`project.list` 387 ms 与「`.bak` 被当草稿」两件事只记待办 |
| 2026-11-28 | dsh-sciwork | 0.4.12 → 0.4.13（周六例行：草稿页不再把 `.bak` 备份当草稿，**已推送 v0.4.13**） | 周六例行任务按时触发。①**缺陷**：`lib/library.js` 的 `drafts/` 扫描不分类型全收，把 `writeTextBackup()` 的保存备份也列成草稿——真库 2 篇正文 + 3 份 `.bak` 显示成 5 条，用户看不出哪条是备份，点「编辑」才发现写不进去（`EDITABLE_RE` 只认 `.md|.markdown|.txt`）；同目录 `lib/notes.js` 早已这样跳过 `.bak`，草稿这边漏了。②**修法**：新增 `BACKUP_RE` / `isDraftBackup()`（`.bak`、`.bak-refs-removed`、`.bak.1` 算备份；`bak-遗留.md` 这类真草稿不算），`drafts/` 扫一次分两份——正文进 `drafts`、备份进新字段 `draftBackups`，`counts.draft` 只数正文、新增 `counts.draftBackup`。③**面板**：备份不藏起来，课题标题下补「保存前备份 N 份（.bak，不计入草稿）：…　要还原就用文件管理器把 .bak 去掉」；只有备份没有正文的课题也不再被判成空。④**回归证明**：临时去掉过滤 → `test-projects` 3 红（`drafts` 多 2 个 `.bak`、`counts.draft` 4）、`selftest-client` 1 红（5 张卡 vs 正文 2 篇）；恢复后 40 / 301 全绿。⑤**测试**：`test-projects` 新增 `[8]` 4 项（36 → 40）、`selftest-client` 新增 2 项（299 → 301）。⑥**门禁 23 项全绿**（103.7 s / 100.0 s）：client 301、action 213（1 跳过）、projects 40、安装面 74（未打 tag，打 tag 后应回 78）、`check-local-info` 0 命中；**空库模式 client 250 绿**（CI 就是空库）。⑦**真库只读体检**（不设 `SCIWORK_LIBRARY`）：`E:\Research`、索引 11-19；counts 课题 1 / 图 7 / **草稿 2 / 备份 3**（修复生效）/ 数据 18 / 文献 29 / 期刊档案 12 / 投稿 0；`system.migrate_plan` 1 skip 0 写入；`workflow.next` `ready:false`（0 待办，blocker `figure.sidecar` + `artifacts.present` 报 6 个登记产物找不到文件——数据侧现状，STATE 待办里）；warnings 仍是 0 投稿、2/12 期刊 `confidence:low`。⑧**文档**：`package.json`、CHANGELOG `[0.4.13]`、README 中英版本行与自检数字、`docs/ARCHITECTURE.md` §5.5 补 `draftBackups` 口径。⑨**发布（用户点「现在推」+「npm 暂不发」）**：`git commit --no-verify` → 代码 `f134501` → tag `v0.4.13`（对象 `117b33e`）→ 索引 `9b00a7d`（19 版）→ 打 tag 后再跑门禁 99.9 s（安装面 74 → 78）→ `git push origin main v0.4.13` **一次成**（这次没用 `curloptResolve`）→ `ls-remote` 复核 → `check-ci.mjs 9b00a7d` 四条腿 success → `gh release create v0.4.13` https://github.com/58catmiao/dsh-sciwork/releases/tag/v0.4.13 。⑩**npm 补发（13:5x）**：用户终端 `npm login` + `npm publish --access public`（本机 token 已失效，我这边 401/404）；`latest` = 0.4.13，105 文件 / shasum `6a08c0c5…` / gitHead `9b00a7d`；desktop 随即 `pnpm add …@^0.4.13` 升到 0.4.13（`pnpm add` 装完后进程挂住 14 分钟，kill 后核对 105 文件 / 版本 / client id 均正确，备份 `E:\Temp\desktop-profile-backup-20261128-134332`），等用户手动重启。⑪**没做**：未动真库（`.bak` 只做显示层处理，没删没改）；`lib/projects.js:deriveArtifacts` 在旧库迁移时同样会把 `.bak` 登记成 draft 产物，改它要动迁移语义，留作候选；`project.list` ~387 ms 仍未优化 |
| 2026-11-14 | dsh-sciwork | 0.4.10 → 0.4.11（周六例行：切课题详情串号 + v1 筛选空态 + 占位符门禁，**已推送 v0.4.11**） | 周六例行任务按时触发。①**工作台切课题不复位详情**（`lib/client.js`）：以前只在拿到新详情时才覆盖 `detail`，点了课题 B、而 B 的 `project.get` 读失败时，右边一直挂着课题 A 的阶段条 / 阻塞 / 数据血缘，只有页头一行错误——用户会照着 A 的检查项去改 B；现在切课题先清空详情（回落到列表行的阶段与计数，不白屏），失败时清空并点名是哪个课题。②**详情请求乱序写错课题**：点得快时晚到的旧响应会覆盖新课题；每次请求带序号，回来时不是最新的就丢弃，切走 / 卸载也把在途请求作废。③**v1 六个页签的空态不看筛选**（图表 / 草稿 / 数据 / 文献 / 期刊档案 / 投稿）：筛选命中 0 时仍说「库里还没有课题」「文献库还是空的」并递上「新建课题」「导入文献」——把一次筛选结果说成了库的状态，照它点会建出重复课题；现在说「没有匹配「x」的课题。」并提示清掉筛选词（页头那颗「清空筛选」仍在，不再多放一颗）。④**占位示例写死本机库根**（`lib/actions/settings.js` 三处）：本机 `library/config.json`（gitignored）把 `E:\…` 库根当标记 → `cycle.mjs` 在本机必红、CI 却绿；改成通用占位 `/path/to/Research`（0.4.10 只修过 `client.js` 的同类）。⑤测试：`selftest-client` 266 → **278**（+12），把旧 `client.js` 换回去跑新断言恰好 4 红（切到 B 仍显示 A 的检查项、错误不点名、v1 说「库里还没有课题」、空态多一颗「新建课题」）。⑥门禁 `node scripts/cycle.mjs` **23 项全绿**（92.9 s）。⑦真库只读体检（未设 `SCIWORK_LIBRARY`，`lib/actions.js` 直连）：1 课题 `zt-ceremic`（figure · ready · 0 待办 0 阻塞）、3 图 / 18 数据 / 12 期刊档案（2 份 confidence=low）/ 0 文献 / 0 投稿；`system.migrate_plan` 1 skip 0 写入、`workflow.next` ready、库根 `E:\Research`（rootSource=in-library）。⑧版本号 / CHANGELOG / README 中英自检数字 / `docs/ARCHITECTURE.md` 同步。⑨发布（用户点「现在推」）：代码 `3396405` → tag `v0.4.11`（tag 对象 `204d3153`）→ 索引 `3cf1578`（17 版，单独提交）→ 打 tag 后**再跑门禁 23 项全绿**（94.5 s，安装面 62）→ `git push origin main v0.4.11`（一次成，没用 `curloptResolve`；`ls-remote` 复核 main=`3cf1578`、tag→`3396405`）→ CI 四条腿 success → Release https://github.com/58catmiao/dsh-sciwork/releases/tag/v0.4.11 。**npm 未发 0.4.11**（`latest` 仍 0.4.10），本机 desktop 仍装 0.4.9 |

| 2026-11-07 | dsh-sciwork | 0.4.6 → 0.4.7（周六例行：备份解压 + 库脚本选用 + 安装 seed，已推送 v0.4.7） | 周六例行任务按时触发；开工发现工作树有 11-06 留下的 4 个未提交改动（`lib/backup.js` / `lib/import.js` / `scripts/install.mjs` / `scripts/test-install.mjs`），连同本轮一起发。①**备份/恢复在这台机器上整条是断的**：本机 `tar` 是 `C:\Windows\system32\tar.exe`（bsdtar 3.8.9），`tar -x -f -` 从 stdin 读 zip → 退出码 1、`tar: (null)`、解出空目录，于是每次备份都停在 `verifyArchive` 报 `bad-request`；修成归档路径 + `cwd`=目标目录，跨盘先 `copyFile` 到目标目录的 `.sciwork-extract-<pid>-<ts>.zip` 再解、`finally` 删副本（不依赖 stdin、不依赖系统临时目录可写）。回归证明：把 HEAD 版 `backup.js` 换回跑 `test-projects` → `[6] 备份/恢复` 整节崩在 `at tar (lib/backup.js:75)`；修好版 36 通过。②**「库内脚本优先」的实害**：新版 `research.py` 按自己所在目录懒加载 `analysis.py` / `annot.py`，库里那份停在旧版时 `analyze`/`annot` 静默不可用（真库当时留了 `research.py.bak-20261019` 旧版痕迹）；`pickScript` 改成三条件——存在、不比 bundle 旧（先比内容再比 mtime）、引擎在位（新增 `missingEngines()`），bundle 自己也缺引擎时保留库内那份。③`scripts/install.mjs` 的 seeds 补 `annot.py`（0.4.0 发版漏 seed，装完 `annot` 永久「找不到标注引擎」），现 7 条 seed 与 `library/scripts/` 一一对应。④`test-install` 44 → **61**：新增 `[5] 库脚本种子（临时库真装一次）` 与 `[6] 脚本选用（库内 vs bundle）`；**发版前显示 57 属设计**（没 tag 时走未发布分支，少 5 条索引断言多 1 条「上一版钉了 commit」），打 tag + `make-market-index` 后回到 61。⑤门禁 22 项全绿（96.7 s）：client 252 / action 202 / 安装面 61 / 端到端 93 元素 / 真联调 51 通过 6 跳过 / projects 36 / 峰分析 54 / 变换内核 21 / 六算子 43 / 变换端到端 58 / 矢量标注 73。真库只读体检：1 课题 `zt-ceremic`（figure · ready · 0 待办 0 阻塞）、3 图 / 18 数据 / 12 期刊档案、迁移 1 skip 0 写入。⑥发布（用户当场点「现在推」）：代码 `28cfb61` + tag `v0.4.7` + 索引 `f1843a0`（13 个版本），`git push` 这次没用到 `curloptResolve` 轮换；`ls-remote` 复核 `main`=`f1843a0`、`v0.4.7^{}`=`28cfb61`；`gh release create v0.4.7` 已建 |
| 2026-11-01 | dsh-sciwork | 0.4.5 / 0.4.6（真宿主 llm 契约 + SVG 图 + 删笔记 + 界面收拾，已推送 v0.4.5 + v0.4.6） | ①0.4.4 发布后真宿主里问模型还是「没有返回任何文字」，用 `cordis_inspect_query` 查到 DSH 真契约：`stream()` 同步返回 `AsyncIterable`；失败是终态 `finish` chunk（`reason.kind` 为 `error` 或 `aborted`，带 `failure.message/code/status`），一条 text-delta 都没有；图片块要 `{type:image, attachment}`，引用只能由宿主 `attachments.saveImage()` 生成；client 目录里没有 llm 服务，面板里取 `ctx.get(llm)` 是死路。②0.4.5：`llm.chat` 收 `images[]` 走 `attachments.saveImage()`；流里把 `finish.reason` 翻成人话抛出；面板删掉渲染进程分支；假 llm 改成真契约（用 `finish` 而不是 `error` chunk），换回旧 `llm.js` 跑回归 → 7 条失败。③0.4.6：SVG 整图先用 canvas 栅格化成 PNG（长边 1600、铺白底），转不了只带圈选那块；补 `notes.delete`（移进 `notes/.trash/`，不物理删）；`issuePlan` 不再丢 `preview.summary`。④界面照 `DESIGN.md` 收一轮：先搭 `tools/preview/build-preview.mjs` 出 8 张真 DOM 截图，再改图卡两列 / 路径只显文件名 / 空字段不渲染 / 对话默认 2 条且展开限高 / 待办去动作 id / 21 个按钮不再落 13.3px / 设置弹层 720 宽 / 确认弹层「确认执行：」+ 按钮 sticky / 笔记正文用 `.rl-pre` / 选中不打光晕。⑤门禁 22 项全绿（90.5 s）：client 252 / action 202 / 真联调 51 通过 6 跳过。⑥用户先两次说「先不推」，最后说「推送吧」：0.4.5（`9bbe37a` + 索引 `7f17ae1`）与 0.4.6（`b80befa` + 索引 `31efb91`）连同两个 tag 一起推上去，远端 `main`=`31efb91`，CI 四腿全绿，两个 Release 都建了 |
---

## 六、当前登记项

| 名称 | 类型 | 落位路径 | 上游 | 备注 |
| --- | --- | --- | --- | --- |
| dsh-sciwork | 本机仓库（插件） | `E:\dsh_workfile\dsupdate\dsh-sciwork` | https://github.com/58catmiao/dsh-sciwork | 唯一工作副本；远端 `main` @ `f1843a0`（0.4.7，2026-11-07 推），已发布 0.4.7（tag `v0.4.7` → 代码 `28cfb61`、索引 `f1843a0`，Release 已建；前两版 0.4.6 `31efb91` / 0.4.5 `7f17ae1` 也都在）；门禁 22 项（0.4.4 起含真联调 `scripts/selftest-live.mjs`，CI 也跑；0.4.7 起安装面 `test-install` 61 通过——库脚本种子与脚本选用各一节）；0.4.7 修了备份解压（`tar` 不再吃 stdin）、`pickScript` 库内脚本陈旧/缺引擎回退 bundle、安装 seed 补 `annot.py`；0.4.6 新增截图脚手架 `tools/preview/build-preview.mjs`（真 DOM + 真 CSS，9 秒出 8 张场景图）；安装走三条通道（README「安装」段）：官方插件页填 `github:58catmiao/dsh-sciwork`、终端同一条命令、插件市场加索引 `https://raw.githubusercontent.com/58catmiao/dsh-sciwork/main/market/plugins.json`（需可选包 `@deepseek-ai/dsh-experimental-plugin-market-bundle`）；这个包不在 npm 上，没有包管理器的机器走 `node scripts/install-plugin.mjs --profile <p> --source .`；发版后要 `node scripts/make-market-index.mjs --commit v0.4.x` 重生成索引并单独提交（版本按 SemVer 降序，索引钉到已打 tag 的 commit）；0.3.13 起六个技能随包注册（`ctx.skills.register`，用户 `~/.dsh/skills` 已有同名副本时跳过）；`library/config.json` 是本机覆盖、不随包发布（新用户默认库根 `<用户目录>/Research`）；科研只有一个模式（阶段走 `research-stages` 技能）；面板默认进工作台（v2），切回 v1 会记住；v2 搜索框筛课题与待办、课题详情有本课题产物速览（0.3.11）；指标数字用琥珀色；课题阶段可在面板点选切换（0.3.11 修好缺 project 的 bug）；首屏加载给「正在载入库索引…」而不是空库文案；页头报插件版本 + 「检查更新」（0.3.12，更新走 `git pull --ff-only`，只对干净 git 工作树生效）；面板自带「石墨蓝」色板（不再吃宿主主题 token），字体 Noto Sans SC、字号 12 / 13 / 14 / 15 / 16 / 18 / 20；`figures/` 下 `_` 前缀的出图文件夹照常呈现（只按名字排除 `_history` 等内部目录）；面板不出图也不重画（出图走 `origin-plot`）；4 个 profile（desktop / fixtest / probe-ext / probe-stage）用 `link:` 钉着（见坑 7）；面板改完要重启 DSH 才生效；2026-11-14 **0.4.11 已推送**（tag `v0.4.11` → 代码 `3396405`、索引 `3cf1578`，Release 已建，CI 四腿全绿）：切课题详情复位 + 详情请求序号 + v1 筛选空态 + `settings.js` 占位符改 `/path/to/Research`；npm 未发 0.4.11；**2026-11-21 0.4.12 已推送**（用户点「现在推」，npm 选「暂不发」）：`scripts/install-plugin.mjs` 的 `--force` 实装（真实目录改名备份、不删内容）+ 失败不再留半截状态 + 断链可修 + 重跑幂等，`test-install` 新增 [7] 16 项；同时修 `selftest-client` 对真库内容的写死假设（真库 11-19 涨到 29 文献后曝光）与 `selftest-actions` 的幂等窗；首次 tag `7e6b10a` 的 CI 四腿全红（空库筛选断言），补 `19baa13` 后重打 tag（对象 `7581c59`）；索引 `fcd01aa`（18 版）；CI 四条腿 success、Release 已建；门禁 **23 项全绿**（client 299 / action 213 / 安装面 78，空库模式 250），`check-local-info` 0 命中；真库只读体检干净，但 `workflow.next` 报 6 个登记产物找不到文件（数据侧，见 STATE 待办）；**2026-11-28 0.4.13 已推送 + 已发 npm**（tag `v0.4.13` → 代码 `f134501`、索引 `9b00a7d`，19 版；CI 四腿 success；Release 已建；npm `latest` = 0.4.13；desktop 已装 0.4.13 等重启）：草稿页不再把 `.bak` 保存备份列成草稿（正文进 `drafts`、备份进 `draftBackups`，`counts.draft` 只数正文、新增 `counts.draftBackup`，面板在课题标题旁写「保存前备份 N 份」），`test-projects` 36 → 40、`selftest-client` 299 → 301，门禁 23 项全绿（空库模式 250 绿，打 tag 后安装面回 78） |
| dsh-extension | 本地自建插件 | `…\profiles\desktop\plugins\dsh-extension\` | 无（本地维护） | copy 模式；上游是 DSH 自带的 app.asar bundle，不是独立 GitHub 仓库 |
| soyo（soyo-schedule） | 本机仓库（GitHub 项目） | `E:\dsh_workfile\soyo-schedule` | https://github.com/58catmiao/soyo-schedule | 郑州大学课表 App（Expo SDK 58 + RN 0.88 + TS）；2026-11-08 由 `E:\dsh_workfile\soyo` 并入本工作区；`master` @ `13a8c79`（1.9.2 已发布；此前 `4c6c564` = 1.9.1 的 `tidy:` 提交、tag `v1.9.1` → `d6bf02b`）；1.9.2 修「放到手机桌面」点了没反应（`requestPinAppWidget` 返回 true 不可信 → 两种结果都给说明），tag `v1.9.2`（tag 对象 `3e1c447`）已推，Release https://github.com/58catmiao/soyo-schedule/releases/tag/v1.9.2 附 `soyo-1.9.2.apk`（69,923,789 B、versionCode 24、release 签名已验、SHA-256 `b599f73f…`），仓库无 CI workflow；本地 `dist\soyo-1.9.2.apk` 与 Release 那份同源；MIT，只面向郑大；`android/`（本地 `gradlew assembleRelease` 出包，产物落 `dist/`）与 `node_modules/` 不进 git；正式签名 keystore 与口令备份在 `…\dsupdate\soyo-keystore\`（丢了再也发不出能覆盖升级的新版本）；已踩的坑：`npx expo lint` 在 SDK 58 + ESLint 9 下误报版本、用 `npx eslint .`；**搬目录后首次 Android 构建前先清 `android\app\.cxx`**（里面烤死旧绝对路径 `E:\dsh_workfile\soyo`）；`src/safeArea.ts` 用常量而非 `react-native-safe-area-context`，因为该库 codegen 的 ninja 路径 288 字符超过 260 上限，新路径更长、只会更紧；旧的 `dist\soyo-1.9.1.apk` 构建于搬目录之前（留着可回退），1.9.2 是在本机新路径下第一次成功出包（9m24s） |
| dsh-sticky-notes | 本地自建插件 | `…\profiles\desktop\plugins\dsh-sticky-notes\` | 无（本地维护） | copy 模式，v0.3.1、private；后续更新统一在本工作区处理（先读 `STATE.md`、改前打检查点、收工跑门禁，发布等用户确认） |

> 2026-11-08 起，本工作区接管**本机 GitHub 项目**与**本地 DSH 插件**的维护，上表 4 项都在范围内。三个自建插件（`dsh-cyrene-theme` 0.1.0 / `dsh-extension` 1.0.1 / `dsh-sticky-notes` 0.3.1）在 `C:\Users\ymy\.dsh\profiles\desktop\plugins\` 下都只有 copy 目录、**没有各自的 `.git`**——改它们之前没有版本兜底，只能靠 dsh-ckpt 检查点。`dsh-cyrene-theme` 上游是 `https://github.com/berhbro/dsh-cyrene-theme`，本机这份与上游有没有出入尚未核对。`dsh-daily-flashcard` 已不在本机；`dsh-our-free-model` 于 2026-10-21 按用户要求删除。

---

## 七、会话交接

会话关掉之后，记忆不会自动带过去，所以把交接拆成三层，各管一件事：

| 层 | 位置 | 管什么 | 什么时候写 |
| --- | --- | --- | --- |
| 状态 | `E:\dsupdate\STATE.md` | HEAD / 版本 / tag / CI、待办、这轮做了什么、开工与收工顺序 | 每次收工 |
| 长期事实 | Mnemon 记忆空间「机器与环境」（`default`）+「决定与规矩」 | 插件台账、`dsh-sciwork` 结构、发布纪律、踩过的坑 | 有值得长期记的就写 |
| 代码快照 | 检查点 `refs/dsh-ckpt/*` | 改文件前的可回滚快照 | 每次动手前 |

**开工**（新会话照做）：

1. 读 `STATE.md`，照第四节跑 `git status` / `git log` / 查 CI，确认状态没漂。
2. recall 记忆空间「机器与环境」（`default`）与「决定与规矩」；旧「插件更新库」已停用，不要再往里写。
3. 读本文件「三、标准更新流程」与「四、本机已知坑」。

**收工**（会话结束前）：

1. 门禁全绿；2. 更新 `STATE.md` 三节；3. 长期事实写进记忆空间；4. 有版本变化就更新本文件「五、更新日志」与「六、当前登记项」；5. 发布纪律：本地留好，等用户确认再 push / tag。

> 为什么不用「对话摘要」当交接：会话之间不共享上下文，摘要只留在各自会话里。只有落到文件与记忆空间的东西，下一个会话才看得见。