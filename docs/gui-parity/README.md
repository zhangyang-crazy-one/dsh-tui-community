# DSH GUI 与社区 TUI 的接续能力

2026-12-11。在 GUI 与终端之间切换后，用户能否找到同一对象、查看状态、继续操作并在另一端看到结果，是本次比对的验收标准。

## 比对基准

| 对象 | 版本与取证方式 |
| --- | --- |
| 社区源码 | `ccch1mneyyy/dsh-TUI` 的 `main`，提交 `1d543e01ff062bc9fee9d041a385bd8d2f99a914`，包版本 `0.20.2`。本报告的相对源码链接指向这份 clone。 |
| 终端实测 | 早期使用社区 `0.20.2` 发布包和 DSH `0.2.1-rc.2`。后续从本 clone 编译社区 TUI，在真实 PTY 上测试了首要适配线 DSH `0.2.2-rc.5`。[真实模型复测](#真实模型复测) · [版本契约](../../ADAPTER.md)。 |
| 图形端实测 | Web 使用 `dsh-web-app@0.2.1-rc.3` 和 `0.2.2-rc.5` 的隔离 profile。Desktop 使用本地组装的 `0.2.1-rc.2` 和 `0.2.2-rc.5` Linux AppImage，在 Fedora 44 x86_64 上实测。[Desktop 验收](#fedora-appimage-验收)。 |
| 自研参照 | `@crazyhappyone/dsh-tui@0.1.0-alpha.55`。此前使用隔离工作目录、共享会话存储及确定性模型验证了调度和多端续聊。模型回显只证明进入请求的上下文；它不能检验远端模型质量或账号认证。 |

本次重新取得了 GUI 任务页、窄屏 TUI 和 130 列 PTY 面板选择器的证据。下表标为「前轮实测」的结果来自同一任务之前的运行记录，临时会话已清理。组件清单逐行取自本机 GUI 发布包，标记了组合条件，见[清单](gui-components.tsv)。组件声明和源码入口只证明设计与接线。

## 按用户操作比对

| GUI 工作流 | 社区 TUI 实际覆盖 | 证据与剩余验收 |
| --- | --- | --- |
| 继续聊天和查看历史 | 已验证。前轮 GUI 建会话 → 社区版续聊 → 自研版续聊 → GUI 再续聊，四个输入标记落入同一份 V4 日志。 | 前提为原写入者已释放会话；需保留跨版本恢复回归。 |
| 图片、文本文件、工具结果和轨迹 | 已验证。GUI 上传 PNG，社区 TUI 的下一次模型请求仍有 image 块；GUI 拒绝的 Bash 调用和结果可回看。`/trace` 显示 5 轮、35 行和一次失败。 | 前轮实测。本地短文本文件用真实模型双向回读，修复分支将文件正文移出 Desktop 用户气泡。[文本文件复测](#会话内文本文件引用)。 |
| 等待中的审批 | 同版 Desktop 实测拒绝。混合 Host 上由 TUI 发起的审批可在 Web 刷新后允许一次，TUI 收到结果。独立 TUI Host 遇到已被 Desktop 持有的会话时正确退出，但启动提示误报为日志损坏。 | [审批、计划和会话接续](#同版审批计划和会话接续)。[同一宿主的竞答](#混合宿主的待决请求竞答)已验证两个 Web 页只结算一次，修复分支也通过了 TUI 接管与双端结算。 |
| 自动化任务 | `/schedules` 已在混合 Host 上验收，也可让独立 TUI 连接正在运行的 Desktop。双端可管理同一 ID，手动创建、定时及立即投递均已实测。 | [同一 Host 的任务管理](#同一-host-的任务管理) · [独立 TUI 连接 Desktop](#独立-tui-连接-desktop-调度)。标准预设的模型调度工具转发待验。 |
| 后台作业、目标、子代理 | TUI 启动后台作业，Web 查看实时输出并停止，TUI `/jobs` 收到 `killed`。目标已验证跨端恢复、编辑、继续、暂停和清除，继续目标会启动 Magpie 模型回合。`Ctrl+A` 可从父会话进入失败子代理的详情。 | TUI 实时作业输出与反向停止待验。[后台作业记录](evidence/rc5-interaction-handoff.txt) · [目标与归档](#同版目标与归档) · [宽屏实录](evidence/tui-panels-130.txt) · [窄屏截图](evidence/tui-panel-narrow.png) |
| 工作区、会话导航 | Desktop 已验证重命名、归档筛选、取消归档及回读。在会话仍归档时，Desktop 阻止打开，独立 TUI 仍可按完整 ID 恢复并追加模型回合。 | [两端工作区互认和改名](#工作区互认排序与文件预览) · [同版归档验收](#同版目标与归档)。TUI 归档行为待对齐。 |
| 文件树、文档预览、交付物 | 已验证同一份 PDF 和 XLSX 可以在 GUI 侧栏预览，也可以从恢复后的 TUI 交付卡逐个用系统应用打开。GUI 从本轮列表选文件看 diff；TUI 在各 `Edit` 卡内显示对应 diff。 | [跨端文件预览和回读](#工作区互认排序与文件预览) · [多文件交付与改动](#多文件交付与改动)。TUI 的按轮汇总跳转入口待验。 |
| 会话内交互终端、浏览器 | Desktop → `dsh-tui terminal` → Desktop 已验证可接续同一活体 PTY（PR #34）。配套 Desktop 构建与 `dsh-tui browser` 实测可接续原标签和表单，切换会话后可重新选中原页（PR #41）。 | [接续实测](#活动终端与浏览器接续) · [功能跟踪 #26](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/26) |
| Workflow 分阶段追踪 | 同版 Desktop 能展开两个阶段并从页首进入失败子会话。社区 TUI 的父会话详情显示成功成员回复，但失败成员详情为空。按失败子会话完整 ID 恢复，可读到输入和错误原文。 | [Workflow 成员回看](#workflow-成员回看) · [同版复测](#同版-workflow-复测)。 |
| 模型、权限、提问、计划 | Desktop 切换到 Magpie 后完成真实请求，TUI 恢复同一会话并继续使用该模型。Desktop 新会话使用设置的只读权限，既有会话仍显示工作区写入。混合 Host 的 TUI 可提交计划并接收 Web 的决定。 | [模型与设置](#同版模型切换与设置写回) · [审批、计划和会话接续](#同版审批计划和会话接续)。TUI 独立审核计划、跨进程未决问卷仍待验。 |
| 插件、设置和快捷键 | Desktop 和 TUI 都完成了本地插件安装、启用、停用和卸载。插件索引实现分支与 Desktop 从同一索引安装指定版本，并通过 Git 固定提交更新与失败回滚实测。 | [插件生命周期与索引](#同版插件生命周期与索引) · [模型与设置](#同版模型切换与设置写回) · [快捷键实测](#同版快捷键设置)。Desktop 本地目录卸载仍留有链接。TUI 在本轮 Git 更新后需重启才加载新版代码。 |
| 逐消息反馈与会话外部应用 | 反馈实现分支已验证 TUI 提交差评 → Desktop 读回并改为好评 → TUI 读回评级、分类及说明并撤销 → Desktop 读回撤销。Desktop 的 `Open in` 与独立及混合 profile 的 TUI `/open-in` 均列出 Files、Cursor、VS Code、Ghostty，并以 Files 打开会话工作目录。 | [反馈双端实测](evidence/rc5-message-feedback-cross-surface.txt) · [反馈 PR #10](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/10) · [外部应用实测](evidence/rc5-goal-feedback-open-in.txt) · [外部应用 PR #11](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/11) |

## 同版侧栏与工作区导航

2026-12-12 在 Fedora 44 上用 Linux computer-use 操作 Desktop `0.2.2-rc.5` AppImage，并观察同版宿主上社区 TUI `0.20.2` 的 Ptyxis 窗口。两端使用隔离配置。

| 操作 | 实测结果 |
| --- | --- |
| Desktop 左侧栏与视图选项 | 在 View options 选择 `Workspace Tree` 和 `Manual`，展开菜单读到两项勾选。折叠左侧栏后，导航缩为图标，内容区扩展。重启同一隔离配置并重新跳过欢迎页后，侧栏展开，视图菜单仍勾选 `Workspace Tree` 和 `Manual`。此轮桌面工作区为空。带会话的复测见下表。 |
| TUI 会话导航 | 通过测试 PTY 提交 `/home`，Ptyxis 实际窗口显示当前目录、已登记工作区和该工作区的会话，另有 `New session` 入口。 |

### 工作区互认、排序与文件预览

同日复测创建 `alpha` 和 `beta` 两个隔离工作区，两端顺序使用同一 `DSH_HOME`。TUI 通过 Magpie 的 `workbuddy/deepseek-v4.1-flash` 分别写入 `PARITY_NAV_ALPHA_731` 和 `PARITY_NAV_BETA_462`。Linux computer-use 操作 Desktop 并观察真实 Ptyxis 窗口。Desktop 的改名输入经本机调试接口提交，TUI 输入经 PTY 提交。

| 操作 | 实测结果 |
| --- | --- |
| 工作区改名和会话切换 | TUI `/workspace rename Parity Alpha` 持久化新名称。Desktop 展开两个工作区，能打开各自的会话与回复。Desktop 把 `beta` 改名为 `Parity Beta`，退出后，TUI `/home` 显示新名称，选择 Beta 下的会话可恢复原回复。 |
| 工作区树和手动排序 | Desktop 选择 `Workspace Tree` 与 `Manual` 后，用鼠标把 `Parity Alpha` 拖到 `beta` 之前。重启同一隔离配置，两者仍依此次序显示。 |
| 预览和跨端回读 | Desktop 在 Alpha 会话通过 `Workspace files` 展开 `src/deep/check.txt`，预览显示 `PARITY_FILE_TREE_ALPHA_731`。切到 Beta 会话，文件面板根目录切换到 Beta，打开同名文件得到 `PARITY_FILE_TREE_BETA_462`。TUI 从 `/home` 恢复同一 Beta 会话，用 `@check` 选中 `check.txt` 后送出。V4 的第 28 至 29 号事件记录 `read` 调用和同一文件内容，第 32 号事件是 Magpie 回复。再次启动 Desktop，文件预览、聊天和 Trajectory 都显示同一标记。 |

初次并行启动两个 TUI 时，结束后登记表只剩 Alpha。Beta 的首个会话日志仍在，Desktop 将其列为 `Ungrouped`，TUI 在登记 Beta 后按工作目录列出了它。串行重启 Beta 后登记表包含两条。本次只记录这一轮的现象。

### 活动终端与浏览器接续

2026-12-12 在 Fedora 44 测试 Desktop `0.2.2-rc.5` AppImage 与同版宿主上的社区 TUI `0.20.2`。Linux computer-use 观察 Desktop 和 Ptyxis 窗口，文本经隔离 Electron 调试接口与测试 PTY 提交。两端使用 Magpie 的 `workbuddy/deepseek-v4.1-flash` 和同一隔离会话 `session-79cf52d9-6e59-45c1-858a-966ee4db6b46`。

| 操作 | 实测结果 |
| --- | --- |
| Desktop 启动终端与浏览器 | Bash PID `2180724` 回显 `GUI_PTY_814`。浏览器先后打开本地测试页 `SIDEBAR_FIRST_562`、`SIDEBAR_SECOND_715`，第二页可后退；Desktop 把最后访问的地址保存在同会话的客户端记录。 |
| Desktop 在线时尝试 TUI 接续 | 独立 TUI 按 `DSH_TUI_RESUME_SESSION` 启动，被活跃写入者拒绝，退出码 1。Bash 仍在。 |
| Desktop 退出后 TUI 续聊 | 原 Bash PID 和 Desktop 测试端口均消失。TUI 恢复原 ID，读到 `SIDEBAR_CHAT_562`，续聊得到 `SIDEBAR_TUI_263`。两条回复对应同一 V4 日志 #18 和 #32。121 列全屏窗口可打开面板选择器，输入 `/panel terminal` 和 `/panel browser` 均未出现资源接续入口。 |
| 回到 Desktop | 按原 ID 读到 TUI 的回复。原终端标签显示 `This terminal no longer exists`。浏览器显示保存的第二页标题和地址，点 `Restore page` 后本地夹具收到新的 `/second` 请求，新页面的 Back 按钮禁用。 |
| 只刷新 Desktop 界面 | 在同一宿主新开 Bash，PID `2225486`。刷新渲染页面后能看到原输出，执行后续命令得到 `RELOAD_POST:RETAIN_PTY_411:2225486`，验证 shell 和环境未重建。 |

同日使用新的隔离会话 `session-d0bd3489-37e0-4af5-90fb-55ab812cbeea` 继续验证。在同一 AppImage 上通过 Magpie 发出真实模型请求，V4 第 19 号事件记录 `workbuddy/deepseek-v4.1-flash` 的回复 `LIVE_RESOURCE_PAGE_546`。Linux computer-use 观察 Desktop 和装有终端探针的 Ptyxis 窗口。

| 操作 | 实测结果 |
| --- | --- |
| Desktop → 终端探针 → Desktop | 探针通过已认证 Host 的 `terminal/list` 找到终端 `d856a316-2fd5-4d50-a11f-a6287bc9dc07`，用 `terminal/attach` 读到 `DESKTOP_PRE` 的输出快照。探针写入 `TUI_POST` 后收到序号 1 的确认，Desktop 显示只读并可看到新输出。探针断开后，Desktop 选择 `Take control` 并写入 `DESKTOP_POST`。三次回显均为 Bash PID `2807105`、同一个隔离工作目录，环境变量值均为 `RETAIN_ORIGINAL_835`。 |
| Desktop 浏览器切换标签和会话 | 本地夹具依次打开 `/first` 和 `/second`。在 `/second` 输入 `GUEST_DRAFT_284`，切换到 Bash 标签、建立另一个聊天会话，再返回原会话。读回同一个 Electron guest ID `3`、第二页标题 `LIVE_BROWSER_SECOND_918`、可用的 Back 按钮和原表单值。夹具只收到各一次页面请求。 |

2026-12-12，使用 [PR #34](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/34) 的正式 `dsh-tui terminal` 入口复测。Fedora 44 上的 Desktop `0.2.2-rc.5` AppImage 通过 Magpie 的 `workbuddy/deepseek-v4.1-flash` 收到 `LIVE_TUI_TERMINAL_PARITY_589`。Desktop profile 显式启用本机 Unix socket，CLI 在测试会话 `session-a4fe943f-6808-4375-80d6-631688575e49` 列出 Bash 终端 `d7460dd6-6f32-480e-9043-8f068c37115a`，查询另一会话返回空列表。

| 操作 | 实测结果 |
| --- | --- |
| Desktop → `dsh-tui terminal` → Desktop | `GUI_PRE`、`TUI_POST`、`GUI_POST` 三段回显来自同一个 Bash PID `3321394`、同一个工作目录，环境变量 `DSH_HANDOFF_MARKER` 均为 `LIVE_ENV_671`。TUI 接管时 Desktop 显示只读，`Ctrl+]` 分离后 Desktop 用 **Take control** 接回。 |
| 最终构建复测 | Linux computer-use 从 Ptyxis 读到三段回显。正常分离退出 0 并恢复 TTY。关闭隔离 Desktop 时，已接管的 CLI 报告宿主断开，退出 1 并恢复 TTY。 |

活动浏览器接续需要支持本机控制套接字的 Desktop 构建。[功能跟踪 #26](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/26)

#### 活动浏览器的渲染和输入边界

2026-12-12，使用 Fedora 44、原始 Desktop `0.2.2-rc.5` AppImage 和本地两页夹具复测。会话 A 的日志和 Desktop 窗口都显示 Magpie `workbuddy/deepseek-v4.1-flash` 的回复 `BROWSER_SESSION_A_319`。独立 Ptyxis 运行临时 CDP 探针，Linux computer-use 观察两个真实窗口。

| 操作 | 已验证的结果 |
| --- | --- |
| Desktop 切到会话 B | A 的 guest `3` 仍存在，Chromium 保留两条历史和 `DESKTOP_DRAFT_319`。外层 Sidebar 把它放在 `display: none` 的容器内，webview 布局尺寸为 `0 × 0`。直接发输入得到成功响应，表单值保持原样。开启 Chromium 焦点模拟后可以写入字符，截图请求仍超时。 |
| 从终端继续 A | 系统焦点保持在 Ptyxis。通过探针重新选中 Desktop 的会话 A 后，同一个 guest `3` 恢复为 `575 × 685`，截图返回非空 PNG 数据。探针点击表单并追加 `TERMINAL_DRAFT_742`，切回 Desktop 后原标签显示完整表单值。 |
| 后退、前进和标签隔离 | guest `3` 的 Chromium 历史按原条目 ID 前进、后退，服务器未收到重载请求，表单值保留。独立的 guest `4` 另做真实链接点击和 Desktop 原生 Back、Forward，工具栏状态随导航更新，guest `3` 的内容保持。 |
| 刷新 Desktop 渲染进程 | 旧 guest `3` 和 `4` 均销毁，Sidebar 显示 `Restore page`。恢复原地址后获得 guest `5`，表单为空，历史只有当前页。 |

#### 正式浏览器入口与生命周期

2026-12-12 在 Fedora 44 的 `0.2.2-rc.5` 源码上加入 Desktop、预加载桥和 Sidebar Browser 的配套改动，重建 AppImage 并校验 31,444 个运行时文件。使用 [PR #41](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/41) 的 `dsh-tui browser` 接管 `session-480c3489-a8b3-41ba-9421-ec6c3d677c2d` 的 `tab3`，Linux computer-use 读回 Desktop 和 80 列 Ptyxis。

| 操作 | 观察结果 |
| --- | --- |
| 输入和历史 | 原页面里的 `DSH_GUI_1221` 经终端追加为 `DSH_GUI_1221_TUI_661`。两轮 `back`、`forward` 后，两端的标题、URL 和导航方向一致，历史长度 3，草稿仍在。真实链接点击、重载和手动刷新也已验证。 |
| 会话和标签隔离 | 另一会话的目录为空，第二个控制端被拒绝。切走时 `tab3` 显示 `hidden` 并拒绝输入。`reveal` 回到原页。另开 `tab5` 后两页可分别列出，切回 `tab3` 后读到原来的 `ALPHA_LOCK_74`。 |
| 退出与恢复 | 真实 PTY 收到 Sixel 帧并能往返导航。`quit` 退出 0，刷新 Desktop 窗口后退出 1，两条路径都恢复备用屏幕和 TTY 属性。刷新后目录为空，Desktop 的 **Restore page** 产生新页面，表单为空，历史长度 1。 |

原始 AppImage 的浏览器只支持界面内操作。以上正式入口的验收使用启用了 `DSH_DESKTOP_BROWSER_SOCKET` 的配套构建。

## 预设、插件入口与会话日志设置

2026-12-12，在 Fedora 44 使用 Desktop `0.2.2-rc.5` AppImage 和社区 dsh-TUI `0.20.2`。TUI 使用同一 AppImage 内置的 `dsh`，两端均使用隔离 profile。Linux computer-use 观察 Desktop 与 80 列 Ptyxis。文件夹选择器键盘输入遇到桌面 portal 超时，测试工作区通过隔离 Desktop 的 `workspace/create` 接口登记。其余 Desktop 操作使用窗口点击，TUI 命令从测试 PTY 输入。

| 功能 | 实测结果 |
| --- | --- |
| Agent preset | Desktop 的预设页和新会话菜单显示 Standard、PTC、Minimal、Creator。Minimal 详情列出 `read_image`、自动压缩和 `/compact`。AppImage 内的 `minimal.patch.yml` 配置了图像读取和 `command-compact`。TUI 基线只显示 ID。[PR #36](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/36) 的修复版显示四项名称和说明，可在空白会话切换 Standard 和 Minimal。偏好文件读回 `minimal`，执行 `/compact` 返回 `Nothing to compact`。另在 Desktop 创建的 Standard 会话中追加真实模型回合后执行 `/compact`，重开后验证摘要和续聊，见下文。 |
| 插件入口 | 左侧 More 的 `Browse other plugins` 打开 Plugins 页面。`Create your plugin` 在无工作区时提示选择工作区，登记工作区后进入 Creator，并放入 `Create a DSH plugin with a left sidebar entry.` 草稿，未发送消息。会话其他位置的 More 入口及 TUI 对应操作待验。 |
| 会话日志开关 | Desktop Settings → General 与 [PR #38](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/38) 的 TUI `/settings` → General → Session log 均可关闭上传，各自隔离 profile 写入 `session-log-deepseek.config.enabled: false`。TUI 重启读回关闭，并保留原有 `maxBytes: 8192`。同一 TUI Host 使用合成会话调用 AppImage 内置的官方请求构建器，界面切换关、开、关时，`dsh_session_log` 依次缺席、出现（1 个事件）、缺席。另用本机 HTTP 服务校验开关及送达回执，见下文。 |
| 首页动画与未登录入口 | Desktop 点击首页空白处出现鲸鱼点阵，稍后画布像素读回为空。Desktop 侧栏有 `Sign in`，TUI 初次引导显示尚无订阅账号并提供登录选择与跳过。已登录账号详情、授权与退出待验。 |

### 压缩后重开与日志上传回执

- 真实模型。使用 PR #36 的 TUI 重开上述 `session-480c3489-a8b3-41ba-9421-ec6c3d677c2d`，补入项目名 `juniper` 和标记 `JN-494`。`/compact` 的 V4 事件序号为 36 `compaction/start`、37 `compaction/summary`、39 `compaction/end`，三者的 `compactionId` 均为 `7fc80c87-8515-4312-a57b-a65ecbe15311`。退出后在新进程中用同一 ID 恢复。Ptyxis 显示 `Summary folded`，仅询问项目名和标记，Magpie 经一次限流重试后回复了这两个值，见第 52 条 `assistant/message`。Minimal 的空会话与本次 Standard 有历史会话分别验收。
- 合成会话和回环 HTTP。用同版官方 DeepSeek 适配器与 `session-log-deepseek` 组合，关闭时没有 `dsh_session_log`，开启时发送 `synthetic-test-1221` 的 V4 第 0 条事件。HTTP 400 后 `acceptedThrough` 为 -1，重试的日志字段与首次完全一致。HTTP 200 后只追加一条 `session-log-deepseek/delivery-accepted`，其 `sessionId` 为 `synthetic-test-1221`，`sessionFormatVersion` 为 4，`throughSeq` 为 0。后续请求 `afterSeq` 为 0，只含更晚事件。与现有上传和扩展回归合计 58 项通过。

## 同版快捷键设置

2026-12-12，在 Fedora 44 上对比 Desktop `0.2.2-rc.5` 与社区 TUI `0.20.2`。Linux computer-use 观察 Electron 和真实 Ptyxis 窗口，输入分别经本机调试接口和测试 PTY 提交。两端顺序使用同一隔离 `DSH_HOME`，快捷键分别保存在各自配置中。

| 操作 | 实测结果 |
| --- | --- |
| Desktop 改键、重启及恢复 | `Ctrl+/` 打开快捷键编辑，右侧栏绑定 `Ctrl+B` 时提示已被左侧栏使用。改为 `Alt+J` 后重启仍生效，旧 `Ctrl+Alt+B` 失效。将 `New Session` 改为 `Alt+N` 后，可从现有会话进入空白会话。取消恢复默认时设置文件不变，确认恢复后 `Ctrl+N` 和 `Ctrl+Alt+B` 再次生效。 |
| TUI 改键和重启 | 侧栏绑定 `ctrl+r` 被拒且设置文件不变。改为 `alt+k` 即生效，旧 `Ctrl+B` 失效，重启后仍读回 `alt+k`。 |
| TUI 新建会话 | 修复分支在 `/settings` → `Shortcuts` 保存 `Alt+N` 后，启动页和聊天页均能新建会话。两个会话的 V4 第 16 号事件各有一条 Magpie `workbuddy/deepseek-v4.1-flash` 回复。设置弹层优先接收输入，重启后绑定仍有效，原会话可通过 `/resume` 恢复。此动作默认留空。[修复 PR #28](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/28) |

## 多文件交付与改动

2026-12-11 的复测使用临时工作区和本地确定性模型，由模型调用实际的 `present`、`read`、`edit` 和 `workflow` 工具。GUI 与 TUI 共用隔离的 V4 存储，每次切换前退出原宿主。GUI 使用有界面的 Chrome 和 Playwright，TUI 使用 135 列的真实 PTY，通过 Linux computer-use 点击交付卡并检查系统应用窗口。

| 操作 | GUI | 恢复同一父会话后的社区 TUI |
| --- | --- | --- |
| 打开一次 `present` 交付的两个文件 | 分别点击预览，`report.pdf` 第 1 页显示 `Delivery A - 731`，`review.xlsx` 的 A1 显示 `Delivery B - 462`。[PDF](evidence/gui-pdf.png) · [表格](evidence/gui-sheet.png) | `Present(2 files)` 保留两行。在各自文件行选择 `Open file`，GNOME Papers 的正文和 LibreOffice Calc 的 A1 均读到相同标记。[Calc 窗口](evidence/tui-sheet.png) · [终端实录](evidence/workflow-and-files.txt) |
| 查看第四轮对两个文件的修改 | 在「已编辑 2 个文件」列表中选择 `beta.txt`，侧栏选中该文件并显示 `beta before` → `beta after`，计数 `+1 -1`。[GUI 改动视图](evidence/gui-diff.png) | `Edit alpha.txt`、`Edit beta.txt` 两张卡分别显示各自的删除行和新增行，与两份文件落盘内容一致。[终端实录](evidence/workflow-and-files.txt) |

## 会话内文本文件引用

2026-12-12，在 Fedora 44 上用 Desktop `0.2.2-rc.5` AppImage 和通过该 AppImage 内置 Host 启动的社区 TUI `0.20.2` 顺序打开同一会话 `session-c60c930e-aca2-46d3-a55a-58bd3fdb478c`。模型经 Magpie 使用 `workbuddy/deepseek-v4.1-flash`。Linux computer-use 观察 Desktop 与真实 Ptyxis，附件选择和文本输入由隔离 Electron 调试接口和测试 PTY 提交。

| 操作 | 实测结果 |
| --- | --- |
| Desktop 选择本地 `.txt` | 在输入区显示 `parity-note.txt` 引用。V4 #8 保存绝对 `@` 路径。#17 至 #18 的 `read` 读取位于工作区外的隔离文本文件，#22 的 Magpie 回复为 `DSH_FILE_ATTACHMENT_PARITY_573`。 |
| TUI 恢复同一会话并提交新文件 | Ptyxis 回读到 Desktop 的工具结果和回复。键入 `@parity-return`，按 Tab 选中工作区文件。V4 #31 同时保存用户文字及 `<attached-file>` 正文。#36 的 Magpie 回复为 `DSH_TUI_FILE_PARITY_RETURN_641`，这次未使用 `read`。 |
| Desktop 重开原会话 | 读到 TUI 回复和文件引用。用户气泡还显示 `<attached-file>` 标签及正文，和 Desktop 自己提交的路径引用呈现不同。[显示缺口 #31](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/31) |

修复分支（[PR #32](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/32)）在同一 Fedora 44 和 AppImage 上用 Linux computer-use 复测。TUI 提交 `@handoff-snapshot.txt#L2` 后，Magpie 回答选中行的末三位 `716`。删除夹具后 Desktop 的 Chat 显示引用和输入，Trajectory 显示快照。Desktop 从该上下文续聊得到 V4 #41 的 `DESKTOP_RESTORED_716`，TUI 恢复同一会话并读回。最终构建提交新的选行，V4 #50 保存输入，#51 紧随该输入保存独立快照，#57 回复 `943`。再次删除夹具后，Desktop 的 Trajectory 仍读到保存的第 2 行。两个界面全程读取同一会话 `3ff8761f-ffca-4f06-b334-d96c45ce3a95`。

本次验证覆盖本地短文本文件。仍需验收大文件截断、其他附件格式和浏览器端非本地文件上传。

## Workflow 成员回看

同一条 `Parity review` 运行的 `Read` 阶段有成功的 Reader，`Check` 阶段有故意触发错误的 Checker。父记录保存的运行结果是 `completed`，第二个成员结果是 `failed`。[V4 事件摘录](evidence/workflow-and-files.txt)

| 入口 | 已验证的结果 |
| --- | --- |
| GUI 父会话 | 展开运行和两个阶段，可见各成员状态。点击卡内 Checker 后仍停留在父会话。从页首「2 个子智能体」选择第二项，进入 `Parity review child 2`，能看到 `MEMBER_FAIL` 和错误 `Parity checker fixture failed`。[阶段与成员](evidence/gui-workflow.png) · [失败子会话](evidence/gui-workflow-child.png) |
| TUI 父会话 | Workflow 卡显示运行完成、共 2 个成员。`/agents` 列出两个 ID，状态均为 `unknown`；`Ctrl+A` 面板显示 1 成功、1 失败。选择第二个成员可看到正确的 ID 前缀 `9fb6e1cb` 和 `failed`。[终端实录](evidence/workflow-and-files.txt) |
| TUI 成员详情与独立恢复 | 详情的 `Transcript` 页和 `v` 打开的主视图都显示 `The subagent transcript is empty`，按 `o` 加载更早记录后仍为空。退出父会话后，以完整 ID `9fb6e1cb-51f1-42d8-9a54-98258d7999d4` 启动 TUI，能看到同一输入和错误。子记录第 8、16 号事件分别保存了这两项内容。[终端与持久化记录对照](evidence/workflow-and-files.txt) |

### 同版 Workflow 复测

2026-12-11 至 2026-12-12，在 Fedora 44 上用 Desktop `0.2.2-rc.5` 运行两阶段夹具，Checker 在产生回复前故意报错。Desktop 的 Workflow 卡显示 Reader 成功、Checker 失败。从页首进入 Checker 后，可见 `RC5_MEMBER_FAIL` 和 `RC5 checker fixture failed`。退出 Desktop 后，社区 TUI 按父会话 ID 恢复。`Ctrl+A` 的 Reader 转录显示 `RC5_READER_ACK`。Checker 的 `Transcript` 和 `v` 主视图均为空，独立恢复同一 Checker 后，输入和错误都可见。[PTY 实录与 V4 事件](evidence/rc5-workflow-goal-archive.txt)

对同一组持久化记录运行实际 `readChildTranscriptPage` 和翻译器，用内存 range handle 记录读取结果。Checker 的 19 条事件全部读到，`user/message` 和失败的 `turn/end` 分别转换为 `user.message` 和 `turn.end`。当前子会话详情只保留助手消息、工具调用和工具结果，因此页面收到 0 条事件。作为对照，Reader 分页保留 1 条助手消息。现有子转录回归的 65 项断言通过，其中包含这三类事件的过滤契约。[子会话读取与过滤](../../src/dsh-adapter/channel/subagent-transcript.ts) · [现有回归](../../scripts/verify-dsh-child-transcript.ts)

## Fedora AppImage 验收

2026-12-11，Fedora 44 x86_64、GNOME Wayland。上游 `apps/desktop` 的打包入口会返回 `unsupported target linux-x64`。本次用 AppDir 组装本地测试包，将源码工作区已有的 Desktop 主进程、preload 和私有 Desktop Host 编译产物与 npm 发布的 `@deepseek-ai/dsh@0.2.1-rc.2` 及其同版 Web 前端配套。Electron 为 `44.7.0`，随包的 Node 为 `24.21.0`，Python 为 `3.12.14`，pnpm 为 `11.28.5`。

先按 `scripts/primary-runtime/lock.json` 的 `linux-x64` 条目准备运行时并执行其冒烟检查，再用 DSH 的 `writeDesktopRuntime` 生成 Host 文件清单。解包目录启动通过后，以 `appimagetool` 和 x86_64 Type 2 runtime 生成单文件。直接执行 AppImage，确认 Electron 进程来自只读 FUSE 挂载，并在挂载内用 `verifyDesktopRuntime` 重新校验全部 61,744 个 Host 运行时文件。

| 实际操作 | 已验证的结果 |
| --- | --- |
| 首次启动 | 通过欢迎页的 `Add API Key` → `Set up later` 进入工作区，打开 `Automation tasks`，看到状态筛选、搜索和新建按钮。 |
| Electron → 社区 TUI → Electron | 使用独立测试 profile 和本地确定性模型。Desktop 提交 `DESKTOP_HANDOFF_731` 并取得回复。点击窗口关闭按钮后，Host 端口仍在监听。终止桌面主进程并确认 Host 端口释放后，社区 TUI `0.20.2` 在同一工作目录按完整 ID 恢复并提交 `TUI_HANDOFF_462`。退出 TUI、重新启动 AppImage，两轮输入和两条回复均可见，同一条 V4 日志的四个消息事件序号为 8、16、26、31。[双端会话截图](evidence/fedora-appimage-handoff.png) |
| 会话侧栏 | Browser 打开两个标题不同的本地 HTTP 页面，后退返回第一页；重启后可见保存的标题、地址和恢复入口。终端执行算术命令得到 `FEDORA_PTY_437`，切换标签后输出仍在，最后 `exit` 返回 0。[浏览器截图](evidence/fedora-appimage-browser.png) |

本地构建产物为 `DeepSeek-Harness-0.2.1-rc.2-linux-x86_64-local.AppImage`，SHA-256 为 `bbf42823e46a0cd2451fa93613c83611ed20c82a86591ae4bdb5703ef3016f52`。发布签名、自动更新及官方账号登录待验。

### 同版 AppImage 复测

2026-12-11，使用上游 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）的 Desktop、私有 Host 和同版 npm 运行时，复用前一次打包的 Electron 壳和锁定的 Linux 运行时。通过 AppDir 与 `appimagetool` 生成 `DeepSeek-Harness-0.2.2-rc.5-linux-x86_64-local.AppImage`。直接执行后，Electron 来自只读 FUSE 挂载，挂载内的 `verifyDesktopRuntime` 核对了全部 31,383 个 Host 文件。协议版本为 4，SHA-256 为 `9a7d634721e060f4ebbbed5801b56553c8aef1f6c2cc45a59206db9f227453a6`。

| 操作 | 已验证的结果 |
| --- | --- |
| Desktop 实际聊天 | 通过 Magpie 调用 `workbuddy/deepseek-v4.1-flash`，收到 `FEDORA_RC5_MAGPIE_731`。Linux computer-use 取证与 V4 日志第 18 号 `assistant/message` 一致。[桌面截图](evidence/fedora-rc5-appimage-reply.png) |
| Desktop 手动建任务 | 在 Automation tasks 手动创建一次性任务 `FEDORA_RC5_TASK_462`，规则页显示北京时间 2026-12-11 23:38，隔离任务库保存同一计划。[桌面任务截图](evidence/fedora-rc5-appimage-schedule.png) |
| Desktop → TUI | 桌面退出并释放 Host 端口后，TUI 用 `session-c1e90e1c-57fb-4da0-ae6e-b30ab6d33155` 恢复对话并显示桌面回复。临时挂载官方调度插件的 TUI 使用 `schedule_view` 读取 `schedule-b2c17578-70d4-43f5-8d5b-02c39bbdaaae`，同一 V4 日志第 33、34 号事件保存工具调用和任务标题。输入 portal 超时后用测试 PTY 提交指令。验证截至工具结果，任务投递和桌面回读本轮结果待验。[TUI 恢复截图](evidence/fedora-rc5-tui-resume.png) |

#### Fedora 应用菜单与 Workflow 执行器

2026-12-12，同一 AppImage 在默认「工作区可写」下，如果 FUSE 挂载位于 `/tmp`，Workflow 会在第一阶段启动前返回 `sandbox-unavailable`。Node PTC 运行时默认取 `process.execPath`，而该模式的 bubblewrap 配置会用一个新的 tmpfs 覆盖 `/tmp`。同一个可执行路径在宿主和只读沙箱中可见，在复现工作区可写挂载规则的探针中不可见。

用 `TMPDIR` 把 AppImage 挂载父目录选在 `$XDG_RUNTIME_DIR` 的 tmpfs 后，Desktop 保持「工作区可写」并跑完同一 Workflow 的两个阶段。Fedora 应用菜单的 `DeepSeek Harness` 启动项用这个目录，按该入口的 `Exec` 另行启动，GNOME 识别到应用 ID `deepseek-harness-local.desktop`。[错误、探针和复跑记录](evidence/rc5-workflow-goal-archive.txt)

## 真实模型复测

2026-12-11，Desktop `0.2.1-rc.2` 与社区源码构建的 TUI `0.20.2`（DSH `0.2.2-rc.5`）均通过 Magpie 本机网关访问 `workbuddy/deepseek-v4.1-flash`。隔离 profile 使用 `openai-completions` 和 `Authorization: None` 请求无凭证的本机网关。截图通过 Linux computer-use 获取，GNOME 输入 portal 超时后，通过本机 Electron 调试接口提交文本。以下记录以 GUI 状态、PTY 输出和同一份 V4 日志核对。

| 操作 | 结果 |
| --- | --- |
| 桌面首轮、TUI 恢复、桌面回读 | 桌面得到 `DESKTOP_MAGPIE_REPLY_462`。桌面退出释放写锁后，TUI 按同一 ID 恢复，请模型复述第一条回复，得到相同标记。退出 TUI 并再次打开桌面端，能看到 TUI 新增的回合。[桌面模型截图](evidence/desktop-magpie-reply.png) · [会话事件](evidence/magpie-primary-handoff.txt) |
| TUI 独立工作区的模型及文件工具 | TUI 得到 `TUI_MAGPIE_REPLY_731`，下一轮使用 `read` 读取夹具 `parity-marker.txt`，工具结果与回复均显示 `PARITY_FILE_731`。[TUI 模型截图](evidence/tui-primary-magpie-reply.png) · [终端与会话记录](evidence/magpie-primary-handoff.txt) |
| 桌面创建、投递和查询任务 | `schedule_create` 创建一次性任务 `PARITY_SCHEDULE_731`。任务到时从 Enabled 变为 Inactive，Records 显示投递记录，原会话获得 `PARITY_DELIVERY_731`。社区 TUI 可恢复并看到回复。[任务目录](evidence/desktop-magpie-schedule.png) · [投递记录](evidence/desktop-magpie-schedule-delivery.png) |
| 桌面编辑、搜索和删除任务 | 第二条临时任务可在 Rules 修改标题与指令并保存，搜索能按新标题找到同一 ID。取消删除保留记录，确认删除后列表和持久化目录均移除此 ID。[操作记录](evidence/magpie-primary-handoff.txt) |
| TUI 任务入口 | 默认 standard 会话的 `request/header` 缺四个 `schedule_*` 工具。`/schedules` 被送出为用户消息。此前 Desktop 的四项工具存在于同一会话的原请求头，恢复历史成功与调度管理缺口均已复现。[请求头摘录](evidence/magpie-primary-handoff.txt) |
| 桌面仍持有会话时恢复 | `--resume` 正确拒绝且退出码为 1。错误先报告现有写入者，随后误加日志损坏建议。退出 Desktop 后同 ID 恢复通过。[同 ID 的结果](evidence/magpie-primary-handoff.txt) |
| 两端回答问卷 | `ask_user_question` 让两端分别进入等待状态。Desktop 点击第二项后提交，TUI 按下方向键后提交，两端的工具结果和最终回复均记录 `BETA_462`。[TUI 问卷](evidence/tui-magpie-question.png) · [会话事件](evidence/magpie-primary-handoff.txt) |

### 同版模型切换与设置写回

2026-12-12 在 Fedora 44 上，以 Desktop `0.2.2-rc.5` 和同版 DSH 运行时上的社区 TUI 顺序打开同一隔离会话。Linux computer-use 观察 Desktop 与 Ptyxis，输入分别经 Electron 的本地调试接口与真实 PTY 提交。[设置与 V4 事件摘录](evidence/rc5-model-settings.txt)

| 操作 | 实测结果 |
| --- | --- |
| Desktop 切换模型并编辑 provider | 夹具首轮成功。Magpie 测试配置的 `65536` 上下文被默认压缩预留耗尽，首次切换报 `MODEL_SWITCH_COMPACTION_FAILED`。按 Magpie 模型目录填入 `1000000`，将路由配置置于 Desktop profile 后，Models 页可保存显示名和 Base URL。下一请求走 `workbuddy/deepseek-v4.1-flash`，中继记录 HTTP 200。测试只发送了短请求。 |
| TUI 恢复模型并回写对话 | TUI 显示 Magpie 为选中模型，下一轮得到 `RC5_TUI_MAGPIE_RESUME_612`，Desktop 重新打开可见。TUI `/model` 能选中夹具，但下一请求报夹具无有效上下文容量。给测试夹具的 `listModels()` 补窗口后仍复现。切回 Magpie 后两端模型栏显示 Magpie。 |
| Desktop 外观、字号、缺省权限 | Dark、字号 15、`Read Only` 保存后重启读回。新会话发送首条消息后权限仍显示 `Read Only`，原会话保持 `Workspace Write`。 |
| Desktop 插件页和设置 | 内置清单可展开 `time-context`。Plugins 页显示第三方安装入口，可进入 Shell、Agent loop、Subagent 和 Web search and fetch。前三者的数值覆盖已写回 profile 并在重启后读回。Shell 的 10 秒探针在 `7123 ms` 转后台，随后正常完成。输出上限 `8192 bytes` 只验证了写回和读回。 |
| TUI 本地偏好和插件清单 | `/settings` 保存简体中文和关闭全屏，重启时取消测试用语言环境变量后读回两项。`/plugin list` 显示该 profile 暂无额外安装项，并列出可启用的实验插件。 |

### 同版插件生命周期与索引

2026-12-12 在 Fedora 44 上使用 Desktop `0.2.2-rc.5` 和社区 TUI `0.20.2`，分别在隔离 profile 操作同一个无依赖测试 bundle。Linux computer-use 捕获实际 Desktop 和 Ptyxis 窗口。通过界面状态、profile 组合、依赖清单、锁文件和插件写入的加载标记交叉核对。[界面与配置摘录](evidence/rc5-plugin-lifecycle.txt)

| 操作 | Desktop | 社区 TUI |
| --- | --- | --- |
| 安装本地目录 | Plugins → Add plugin 安装后初始停用，点击 `Enable now` 后组合清单加入 bundle 并写入加载标记。 | `/plugin install` 确认后显示 `applied`，同一次安装激活 bundle 并写入加载标记。 |
| 停用与再次启用 | 切换至停用后组件详情显示 `1 total · 1 off`，组合清单移除 bundle，依赖仍在。 | `/plugin disable` 移除组合项并保留依赖，`/plugin enable` 重新加入组合并产生第二条加载标记。 |
| 卸载本地目录 | 确认后界面、依赖、组合和锁文件均移除该插件，`node_modules` 仍保留指向夹具的符号链接。 | `/plugin remove` 确认后返回 `applied`，依赖、组合、锁文件与链接均移除。夹具缺少 TUI 声明，界面提示无法判定插件自有数据的残留。 |
| 自定义索引与指定版本 | 启用 Custom plugin indexes，添加回环地址的索引并打开条目详情。从本地 registry 安装 `1.0.0`，索引与安装态在重启后读回。卸载该 registry 安装的插件会移除包路径。删除索引后 Discover 回到空状态。 | 社区基线的 `/plugin market` 返回 `Unknown subcommand`。[实现 PR #5](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/5) 在同版宿主验证了索引管理、查询、版本详情与确认安装。两端从同一索引选 `1.0.0` 后，profile 均写入精确版本并保持停用。[同索引实测](evidence/rc5-market-parity.txt) |
| 固定提交安装、更新与回滚 | 通过同一个本地 HTTPS Git 源安装 `1.0.0`。启用后更新至 `2.0.0`，同进程加载新版。索引故意把 `1.0.0` 的提交标记为 `3.0.0` 时，宿主拒绝替换并恢复已启用的 `2.0.0`。 | [实现 PR #5](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/5) 的 `/plugin market update` 确认前可取消；确认后换成同一 `2.0.0` 提交并保留启用态。同进程的加载标记仍是 `1.0.0`，重启才加载新版。伪标 `3.0.0` 同样被拒绝，依赖、锁文件、模块版本和启用态均恢复。[Git 实测](evidence/rc5-git-market-parity.txt) |

Discover 由可选的 `@deepseek-ai/dsh-experimental-plugin-market-bundle` 挂载，单独记录验收结果。52 项基础 GUI 组件矩阵按原发布组合统计。

### 同版审批、计划和会话接续

2026-12-11，在 Fedora 44 上使用 Desktop `0.2.2-rc.5` 和同版运行时上的社区 TUI 测试，模型为 Magpie 路由的 `workbuddy/deepseek-v4.1-flash`。Desktop 与混合 Host 顺序接续同一隔离会话，混合 Host 内 Web 与 TUI 同时在线。Linux computer-use 捕获 Desktop、Ptyxis 和 Chrome 窗口，通过本地调试接口及 PTY 输入。[终端和 V4 事件摘录](evidence/rc5-interaction-handoff.txt)

| 操作 | 实测结果 |
| --- | --- |
| Desktop 退回再批准计划 | 提交计划 `PARITY_PLAN_RC5` 后点 `Request changes`，计划模式保持开启。提交修订指令，批准 `PARITY_PLAN_RC5_REVISED` 后退出计划模式。 |
| Desktop 拒绝、TUI 恢复 | Desktop 在只读模式拒绝 Bash 的 `workspace-write` 升级请求，夹具文件未创建。Desktop 仍在线时，独立 TUI 的启动恢复以状态 1 退出，并将写入者占用误称为日志损坏。Desktop 退出后，同 ID 恢复可在 `/permission` 看到只读档位，历史保留之前的拒绝。 |
| TUI 发起工具调用，Web 允许一次 | TUI 显示等待审批。Web 打开同一会话，刷新后仍看到同一命令的审批卡。点击「允许一次」后才创建标记文件，V4 记录同一审批 ID 只有一条决定，TUI 收到 `PARITY_TUI_APPROVED_RC5`。 |
| TUI 提交计划，Web 同意执行 | TUI 显示计划正文和等待答复，Web 显示评审操作。Web 同意后，TUI 显示计划已批准，下一步读取标记文件，V4 中退出计划模式的事件先于文件读取。 |
| TUI 启动作业，Web 查看并停止 | Web 展开该作业，读取到实时输出 `PARITY_JOB_OUTPUT_RC5`，确认停止后同 ID 在 TUI `/jobs` 显示 `killed`。TUI 面板显示 21 B 及等待镜像输出的提示。 |
| TUI → Desktop 回读 | 退出 TUI 并确认混合 Host 端口释放。重新打开同版 AppImage，在原会话读到 TUI 新增的回复 `PARITY_TUI_APPROVED_RC5`、计划标题和作业停止结果。 |

同一 Host 中，审批和计划的操作按钮出现在 Web，TUI 呈现等待状态。双端竞答、TUI 独立处理审批和计划、TUI 查看实时作业内容及从 TUI 停止 Web 启动的作业仍待验。

### 混合宿主的待决请求竞答

2026-12-12 在 Fedora 44 上用 Desktop AppImage 携带的 DSH `0.2.2-rc.5`、同版 Web bundle 和社区 TUI `0.20.2` 启动一个混合 Host。模型为 Magpie `workbuddy/deepseek-v4.1-flash`。用 Linux computer-use 观察真实 Chrome 和 Ptyxis 窗口，通过 CDP 点击隔离 Chrome 页面，通过 PTY 输入终端键。

| 操作 | 实测结果 |
| --- | --- |
| 两个 Web 页面回答同一问卷 | 会话 `f80dd963-e634-4379-ae64-c974890cec9e` 的 V4 #18 为 `ask_user_question`。Web 刷新后仍可选答。两个页面分别选 `RACE_ALPHA_418` 和 `RACE_BETA_602` 并触发提交。#21 只有一条工具结果，接受 `RACE_BETA_602`，#25 的模型回复与结果一致。两页关闭问卷，TUI 回显获选项。待决时在当前 TUI 按方向键与 Enter 未提交答案。 |
| 两个 Web 页面决定同一审批 | 同一会话的 #41 为 `workspace-write` 请求。关闭两个页面，TUI 仍显示工具在运行，按 Enter 后没有审批决定，工作区标记文件也不存在。重连两页均读回同一待决审批。两页分别触发允许一次和拒绝，#42 仅记录 `allowed-once`。#45 的工具结果与工作区文件均为 `APPROVAL_RACE_723`。 |
| 两个 Web 页面评审同一份计划 | TUI 通过 `/plan` 提交 `PLAN_RACE_237`，Web 要求修改后保持计划模式。修订稿 `PLAN_RACE_237_REVISED` 对应 V4 #81。两个页面分别触发同意执行和要求修改，#82 仅记录一次退回，两个评审卡消失，计划模式保持开启。TUI 回显退回结果。 |
| 本地 Peer 与 Web 同时接收问卷 | 临时夹具用公开的 `connection.createPeer` 和 `wireStream.open` 订阅同一请求。一次由 Web 先应答，夹具收到 `cancel`，V4 #25 仅记录 `PEER_WEB_819`。另一次经 `createSharedFetchHandler` 提交 `PEER_LOCAL_563`，Web 撤下已选中但尚未提交的表单。V4 #25 只记录 `PEER_LOCAL_563`，#29 为 Magpie 回复。夹具未接入 TUI 控件。[TUI 接入 Issue #29](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/29) |

#### TUI 与 Web 共用待决请求

2026-12-12 使用同一 Fedora 44、AppImage 携带的 DSH `0.2.2-rc.5` 与同版 Web bundle，重新编译 TUI 并测试其本地 Peer。Linux computer-use 捕获 Chrome 和 Ptyxis 窗口，按键由测试 PTY 提交，浏览器按钮由隔离 CDP 操作。Magpie `workbuddy/deepseek-v4.1-flash` 在同一会话 `c2fe7843-8f4b-4bfb-a264-3c1e532f3f24` 生成实际工具调用和后续回复。

| 操作 | 实测结果 |
| --- | --- |
| 双向问卷和竞答 | Web 刷新仍读回原问卷。第一次 TUI 先答，#21 仅记录 `PARITY_TUI_711`。第二次 Web 先答，#36 仅记录 `SECOND_WEB_228`，TUI 收起问卷。重启并恢复会话后，在 56 列 inline 终端和 Web 同时发送相反选择，#176 仅记录 `INLINE_TUI_951`，浏览器撤卡。 |
| 工具审批及断线接管 | Web 在 #56 的审批待决时断开，TUI 允许一次后 #57 才记录 `allowed-once`，目标文件才出现。Web 重连读回结果，无可重复操作的审批卡。下一次 Web 拒绝 #81 的请求，#82 仅记录 `rejected`，终端撤卡且目标文件不存在。 |
| 计划批准和退回 | TUI 批准时 #106 结算，#108 退出计划模式。下一次 TUI 按 Esc，#137 记录退回，计划模式保持开启，Web 撤卡。Web 批准修订稿后，#148 只记录一次批准，#150 退出计划模式，终端撤卡。 |
| 独立 TUI 对照 | `dsh-base` 加修复版 TUI 的独立 profile 仍通过直接问卷入口选中 `STANDALONE_B_164`，独立会话的 V4 #19 记录获选项。 |

[修复 PR #30](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/30)

### 同版待审批会话的恢复对照

2026-12-12 在 Fedora 44 使用 Desktop 和 DSH 运行时 `0.2.2-rc.5`、社区 TUI `0.20.2`。Magpie 路由 `workbuddy/deepseek-v4.1-flash` 在隔离会话 `4e263576-4500-481c-a12f-cc990a382264` 中生成首轮回复。Desktop 恢复该会话，切到 `Read Only`，以无害的标记文件触发 `workspace-write` 审批。Linux computer-use 观察审批卡和真实 Ptyxis 窗口，提示文本通过本机调试入口和测试 PTY 输入。

| 操作 | 实测结果 |
| --- | --- |
| 审批仍待决时从启动入口恢复 | `--resume` 状态码为 1，先报告 `is already owned by an active write handle`，随后错误要求修复日志。恢复前后会话日志 SHA-256 一致，已持久化会话数量不变。 |
| 审批仍待决时从菜单恢复 | 在 `/resume` 选原会话，显示 `Another DSH process is writing this session` 和释放后重试说明，选中条目保持。原日志哈希仍一致，Desktop 仍显示同一审批卡，标记文件不存在。 |
| 拒绝后释放，从菜单重试 | 在 Desktop 点击 Reject，V4 第 39、40 号事件为同一审批 ID 的请求和 `rejected` 结果。退出 Desktop 的测试 Host 进程并确认端口关闭，保留桌面外壳以供 TUI 使用其运行时挂载。在同一菜单条目按 Enter 打开原会话，读到 `SANDBOX_ESCALATION_REJECTED`。TUI 继续发送短请求，同一 V4 日志的第 58 号事件为 `RESUME_AFTER_REJECTION_462`，标记文件仍不存在。 |
| 无写入者的损坏对照 | 在另一隔离 `DSH_HOME` 把副本首个帧的 magic 替换为无效值，原日志通过 `zstd -t`。同版 `--resume` 对副本以状态 1 退出，原始原因是 `corrupt Zstandard session log: invalid frame magic at byte 0`。损坏记录的菜单路径待验。 |

### 同版技能与输入引用

2026-12-12 在 Fedora 44 使用 Desktop 和 DSH 运行时 `0.2.2-rc.5`、社区 TUI `0.20.2`。隔离工作区包含 `.agents/skills/parity-rune/SKILL.md` 和 `parity-reference.txt`，模型为 Magpie 路由的 `workbuddy/deepseek-v4.1-flash`。Linux computer-use 操作 Desktop 并观察真实 Ptyxis 窗口。Desktop 文本由本机调试接口输入，终端由测试 PTY 输入。

| 操作 | 实测结果 |
| --- | --- |
| 界面发现与调用项目技能 | TUI `/skills` 显示 `/parity-rune` 和 `project` 来源，选择只把技能插入草稿。输入 `TUI_ARG_462` 并发送后，模型返回 `PARITY_SKILL_BODY_731 TUI_ARG_462`。Desktop 恢复源会话，输入 `/par` 能筛出同一技能，点击插入后带 `DESKTOP_ARG_584` 提交。V4 第 15、35 号事件均含同一技能正文，第 21、38 号回复分别保留两端参数。 |
| Desktop 文件及会话补全 | 在新会话输入 `@Parity` 同时看到 `Files & folders` 中的 `parity-reference.txt` 和 `Sessions` 中的 `Parity Skill Source`。从菜单插入两项后提交，目标会话 V4 第 11 号事件将源 ID `077995c1-43b7-4f8a-8249-845733ace828` 保存为 `session-reference`，截取至源事件 40。模型读到文件标记 `PARITY_REFERENCE_FILE_593`，并从引用快照取出 `DESKTOP_ARG_584`。 |
| TUI 回读与默认候选 | 同 ID 恢复 Desktop 的目标会话能回读模型结果与文件工具记录。输入同样的 `@Parity` 时，默认社区 profile 只显示三个文件或目录候选，没有 `Parity Skill Source` 会话项。[会话候选跟踪 #6](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/6) |
| TUI 宿主服务对照 | 仅在测试用 TUI profile 挂载 Desktop 使用的 `dsh-session-reference`。在另一条新会话直接输入宿主生成的 `@[label](dsh-session:…)` 引用后，V4 第 9 号事件记录相同源 ID 与同一截取序号，模型第 18 号事件返回 `DESKTOP_ARG_584`。默认 TUI 的候选和插入入口仍待对齐。 |

### 同版流式中断与双向回读

2026-12-12 在 Fedora 44 使用 Desktop 和 DSH 运行时 `0.2.2-rc.5`、社区 TUI `0.20.2`。隔离的回环 OpenAI 流式夹具发送一段文本后保持连接，直至客户端中断。两端顺序打开会话 `6fca2339-a33d-4756-9034-87bc1518a8a8`。使用 Linux computer-use 点击 Desktop 的发送和停止按钮，观察真实 Ptyxis 窗口，测试消息分别经本机调试接口和 PTY 输入。

| 操作 | 实测结果 |
| --- | --- |
| TUI 中断，Desktop 回读 | TUI 显示 `PARITY_TUI_PARTIAL_462` 后按 Esc，夹具记录该连接在送出结束标记之前关闭。TUI 可继续发送并收到 `PARITY_TUI_CONTINUED_593`。退出 TUI 后，Desktop 打开同一会话，部分回复带 `Stopped`，后续回复完整。V4 第 27、29、35、37 号事件分别记录部分回复、中断、后续回复和完成。 |
| Desktop 中断，TUI 回读 | Desktop 显示 `PARITY_DESKTOP_PARTIAL_604` 后点击停止按钮，夹具再次记录未完成的连接关闭。Desktop 保留部分回复并显示 `Stopped`，下一轮收到 `PARITY_DESKTOP_CONTINUED_715`。退出 Desktop 后，TUI 按原 ID 恢复，显示部分回复、`Interrupted` 与后续回复。对应 V4 事件序号为 49、51、57、59。 |

两次被中断的 `assistant/message` 均有 `interrupted: true`，对应 `turn/end` 的原因为 `aborted`，来源为 `user`。两次续聊均为 `completed`。本轮共有五轮对话，模型输出由本地夹具控制。

### 同版目标与归档

| 操作 | 实测结果 |
| --- | --- |
| Desktop 创建目标，TUI 恢复并编辑 | 本地确定性模型不主动完成目标，Desktop 到 256 轮后显示 `Blocked Goal`。TUI 按同 ID 恢复后显示 `blocked · 256/256` 和 `round-limit`，`/goal edit` 保存新目标文案。Desktop 重启读到新文案，点击 `Clear goal` 后面板消失，V4 保存 `goal/change` 的 `clear`。 |
| Desktop 暂停目标，TUI 继续并再次暂停 | TUI 从 `/resume` 选中同一会话，读到 `paused`。`/goal resume` 启动 Magpie 的 `workbuddy/deepseek-v4.1-flash` 回合，`/goal pause` 中止当前回合。Desktop 重启读回 `Paused Goal`，在目标栏再次继续并暂停。[界面与 V4 事件记录](evidence/rc5-goal-feedback-open-in.txt) |
| Desktop 重命名、归档和取消归档 | 在侧栏把夹具会话重命名为 `RC5 parity archive 951` 并归档。`Archived only` 找到同一条目，点击后提示先取消归档。取消归档后会话回到普通列表，同 ID 历史可见。 |
| 独立 TUI 恢复归档会话 | Desktop 已退出，隔离工作区的归档列表仍包含该 ID。独立 TUI 按完整 ID 启动后能提交 `RC5_ARCHIVED_SEND_PROBE`，并在同一 V4 记录保存模型请求和回复。Desktop 取消归档后能看到这一回合。 |

[目标和归档事件记录](evidence/rc5-workflow-goal-archive.txt)

### 调度版本对照

| 组合 | 实验结果 |
| --- | --- |
| 社区 TUI `0.2.2-rc.5`，临时 patch 挂载官方 `dsh-schedule` | 该版本只需补宿主调度服务，已有标准 preset 即暴露 `schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`。创建需要 `rrule` 与 `target`。使用一次性 RRULE 创建成功，随后列表可读到同一任务。默认社区 profile 仍缺调度管理。 |
| Desktop `0.2.1-rc.2` 读取 `0.2.2-rc.5` 写入的任务库 | 显示 `Could not load tasks`，任务文件哈希一致。旧版模型工具使用 `schedule_update`、`schedule_delete`，两端的任务存储不应混用。[旧版 Desktop 实际错误](evidence/desktop-old-schedule-store.png) |
| 同版 Web GUI `0.2.2-rc.5` 与挂载官方调度的 TUI | TUI 创建 → Web GUI 查到相同 ID 并编辑标题和指令 → TUI 用 `schedule_view` 读回新值，按该记录的 `updatedAt` 用 `schedule_edit` 删除。持久化任务库已移除该 ID。每次交接先退出上一宿主。[Web GUI 回读](evidence/web-rc5-schedule-handoff.png) · [任务 ID 与结果](evidence/magpie-primary-handoff.txt) |
| 两个 `0.2.2-rc.5` Host 同时运行 | TUI 创建任务后，持久化目录已存在新任务，已运行的 Web Host 再打开「已开启」仍显示空列表。两份 Desktop 复现了任务覆盖。并发投递次数待验。 |

### 两个 Desktop Host 共享任务库

2026-12-11，两份 `0.2.2-rc.5` AppImage 进程使用独立 Electron 数据目录、同一隔离 `DSH_HOME`。两端先打开空任务目录。A 创建 `PARITY_DUAL_A` 后，持久化文件只有 `schedule-0a496050-32bd-4542-bddc-74ea2f89d6d4`，B 仍显示空列表。B 创建 `PARITY_DUAL_B` 后，文件只有 `schedule-78ee6776-b615-4c91-b501-b89d6ff4335a`，A 仍显示已被覆盖的 A 任务。两个写操作均由 GUI 显示成功。上游 JSON 的单文件存储在打开时读取一次，写入时从本 Host 的缓存重新发布整份文件。两端并行投递仍待验。[Host A](evidence/fedora-rc5-parallel-host-a.png) · [Host B](evidence/fedora-rc5-parallel-host-b.png)

### 同一 Host 的任务管理

退出两份 Desktop 后，启动一个由正式 `dsh-base`、`dsh-web-app` 和当前 TUI 源码组成的 `0.2.2-rc.5` 混合 Host，继续使用相同隔离任务库。Web 与终端共用一个调度服务。

| 操作 | 已验证的结果 |
| --- | --- |
| `/schedules` 和详情 | 80 列终端读到 B 的任务，Enter 展开，显示原任务 ID、目标会话以及带 `Asia/Shanghai` 的 RRULE。[TUI 目录](evidence/tui-schedules-80.png) |
| Web、TUI 同时编辑 | 保持 TUI 草稿打开，在 Web 把同一 ID 改名。TUI 提交旧草稿收到冲突且原指令保持。`r` 重读后在 120 列 TUI 修改指令，Web 重开详情得到新指令，时区与目标会话保持。 |
| 暂停、启用及投递记录 | TUI 暂停并重新启用。Web 点「立即执行」，宿主保存一条投递回执，TUI 历史读到对应时间和指令，目标 V4 日志也保存了该消息。TUI 从任务详情打开同一会话。 |
| 取消及确认删除 | TUI 进入确认页再按 Esc，持久化文件保留同一任务。再次进入确认并删除后，Web 和 TUI 都移除了该 ID，关联会话的 V4 日志仍在。 |
| 修改 RRULE、重启及一次性投递 | 在 TUI 修改 `PARITY_RULE_EDIT` 的 `DTSTART` 为北京时间 2026-12-11 23:16:50。到期前重启同一混合 profile，隔离任务库在到期后保存一次回执，目标会话经 Magpie 获得真实回复。再次重启后核对仍只有一条回执、一条投递用户消息和一条模型回复。[120 列投递历史](evidence/tui-schedules-120.png) · [事件记录](evidence/shared-host-schedule.txt) |
| 无调度服务的 DSH profile | 同版仅加载 `dsh-base` 与 TUI，`/schedules` 留在本地并说明当前宿主未提供兼容服务，任务文件哈希保持一致。 |

### 独立 TUI 连接 Desktop 调度

2026-12-12 在 Fedora 44 同时运行 Desktop `0.2.2-rc.5` AppImage 和独立 dsh-TUI `0.20.2`，用 Linux computer-use 核对两个窗口。Desktop profile 显式启用调度 socket，TUI 连接该宿主。

| 操作 | 已验证的结果 |
| --- | --- |
| 双端创建、编辑和删除 | Desktop 手动创建 `schedule-6a0cde0e-b847-4690-9d11-23c0af868885`，独立 TUI 读到同 ID。Desktop 修改指令后，TUI 的旧草稿被拒绝；刷新后 TUI 改名，Desktop 读回新名称。取消删除保留该 ID，确认后两端移除。 |
| 立即投递和历史 | TUI 确认立即投递，Desktop 的 Records 读到同一条指令。目标 V4 日志第 13 号请求使用 Magpie `workbuddy/deepseek-v4.1-flash`，第 15 号回复为 `PARITY_RUNNOW_462`。 |
| 定时、重复和重启 | TUI 创建的单次任务在 Desktop 重启后投递一次，V4 回复 `PARITY_AUTO_DELIVERY_462`。每日任务首轮投递后，下一次时间推进到 2026-12-13 15:05:08（北京时间），V4 回复 `PARITY_DAILY_DELIVERY_746`。再次重启后，两条任务均保留同一条回执和同一个投递消息 ID。每日任务的暂停与恢复已实测。 |
| 断开和恢复 | 停止 Desktop 宿主后，TUI 刷新显示连接错误。宿主重启后，同一个 TUI 进程可重新读取和操作任务。 |

每日任务的第二次实际投递及模型调度工具转发待验证。[PR #40](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/40)

## 处理顺序

1. 调度接续。补齐操作入口、四项工具和同一份宿主数据，再做双向验收。
2. 会话占用提示。修正已证实会误导用户的异常说明，验收释放后的同 ID 重试。
3. 混合 Host 已验证 TUI 发起、Web 刷新后结算。继续验证双端可操作时的竞争结算，以及 TUI 独立模式的审批、计划审核。
4. 同版复测已定位子会话详情丢失输入和错误的过滤规则。对齐失败成员转录及独立 TUI 的归档限制，分别沿用宿主的持久化事件和归档事实。

## 复核方式

新建临时 HOME 和 DSH_HOME，仅在测试 profile 链接本机已安装包。先开 `dsh --profile dsh-tui`，按 Esc 跳过首次设定，在窄窗运行 `/panel`，再设 130 列复试。另以 `dsh --profile web --host 127.0.0.1 --port 0 --no-open` 进本地 GUI，关闭首次使用对话框，点 Automation tasks。截图均取自应用界面。复测任务生命周期时使用确定性模型、相同工作区和相同 DSH_HOME；记录 session ID、task ID、工具清单和两端实际状态，退出写入方再打开另一端。
