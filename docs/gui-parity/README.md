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
| 图片、工具结果、轨迹 | 已验证。GUI 上传 PNG，社区 TUI 的下一次模型请求仍有 image 块；GUI 拒绝的 Bash 调用和结果可回看。`/trace` 显示 5 轮、35 行和一次失败。 | 前轮实测。图片像素展示质量、非图片附件及长文件另验。 |
| 等待中的审批 | 已验证存在交接限制。GUI 卡片等待时，独立 TUI Host 按同 ID 启动，报告已有写入者并退出。拒绝请求、释放会话后可恢复。启动错误还会建议检查损坏日志。 | [启动恢复](../../src/dsh-adapter/plugin.ts)；[交互恢复](../../src/dsh-adapter/channel/session-resume.ts)。应先区分占用和损坏。跨界面直接回答仍需要连接同一 Host 的独立验证。 |
| 自动化任务 | 已验证缺口。GUI 的目录、搜索、启用/结束筛选和新建入口可见。前轮社区 `/schedules` 作为消息提交；标准预设实际请求缺 `schedule_create/list/update/delete`。自研版可按原任务 ID 取消 GUI 提醒，GUI 重开后目录为空。 | [GUI 实际页面](evidence/gui-schedules.png)。迁入三项插件后，GUI 的 31 个工具中社区覆盖 27 个，差集正是这四项。该分母只适用于当次标准预设的模型工具。 |
| 后台作业、目标、子代理 | 部分覆盖。GUI 分别有 jobs、goal、subagent。社区有 Jobs、Todo、Agents 面板。130 列可打开选择器，窄屏收到宽度提示。`Ctrl+A` 可从父会话进入失败子代理的详情，历史正文的实测见下文。 | [宽屏实录](evidence/tui-panels-130.txt) · [窄屏截图](evidence/tui-panel-narrow.png) · [内置面板](../../src/components/sidePanel/builtinPanels.tsx)。停止作业和恢复目标待验。 |
| 工作区、会话导航 | 代码覆盖工作区列表、会话数和全屏导航。社区 Workspace 面板以工作区及其会话为对象。 | [Workspace 面板](../../src/components/sidePanel/WorkspacePanel.tsx)。跨工作区重命名、归档和恢复后的选中状态待验。 |
| 文件树、文档预览、交付物 | 已验证同一份 PDF 和 XLSX 可以在 GUI 侧栏预览，也可以从恢复后的 TUI 交付卡逐个用系统应用打开。GUI 从本轮列表选文件看 diff；TUI 在各 `Edit` 卡内显示对应 diff。 | [多文件交付与改动的验收记录](#多文件交付与改动)。TUI 的按轮汇总跳转入口与工作区文件树仍待验。 |
| 会话内交互终端、浏览器 | Desktop 在会话侧栏打开 bash、得到计算结果，切换标签后仍可回看；内置浏览器能在两个本地页面间导航、后退。默认 Web profile 禁用浏览器，Desktop 默认启用。 | [Desktop 浏览器](evidence/fedora-appimage-browser.png) · [交互终端与双端对话](evidence/fedora-appimage-handoff.png)。社区 TUI 重连同一个活动 PTY 或浏览器标签仍待验。 |
| Workflow 分阶段追踪 | GUI 能展开两个阶段并从页首进入失败子会话。社区 TUI 能恢复父会话、查看运行结果、定位同一成员。该成员的详情转录为空，按子会话完整 ID 单独恢复可读到错误原文。 | [Workflow 成员回看的验收记录](#workflow-成员回看)。 |
| 模型、权限、提问、计划 | 有模型/权限选择、plan 及提问处理入口。历史中图片和工具结果的恢复已验证。 | [权限呈现](../../src/dsh-adapter/approvals.ts) · [提问](../../src/dsh-adapter/questions-answerer.ts)。未测试 GUI 改模型后的下一请求、计划审核或跨进程未决问卷。 |
| 插件、设置和快捷键 | 社区有插件安装管理、设置编辑和快捷键。迁移的 Obsidian 工具曾在模型请求中出现。 | [插件管理](../../src/dsh-adapter/plugin-manage.ts) · [设置](../../src/dsh-adapter/settingsEditor.ts)。应分别测试宿主设置与 TUI 本地偏好；账号登录、市场目录和所有字段的写回未验证。 |
| 消息反馈、外部应用和界面偏好 | GUI 发布包声明逐消息反馈和外部应用入口。社区文件操作支持系统打开，主题和快捷键另有实现。 | 待验能否对同一消息附原因提交反馈、能否按会话选定应用。测试反馈使用隔离服务。界面风格不作为会话接续通过条件。 |

## 多文件交付与改动

2026-12-11 的复测使用临时工作区和本地确定性模型，由模型调用实际的 `present`、`read`、`edit` 和 `workflow` 工具。GUI 与 TUI 共用隔离的 V4 存储，每次切换前退出原宿主。GUI 使用有界面的 Chrome 和 Playwright，TUI 使用 135 列的真实 PTY，通过 Linux computer-use 点击交付卡并检查系统应用窗口。

| 操作 | GUI | 恢复同一父会话后的社区 TUI |
| --- | --- | --- |
| 打开一次 `present` 交付的两个文件 | 分别点击预览，`report.pdf` 第 1 页显示 `Delivery A - 731`，`review.xlsx` 的 A1 显示 `Delivery B - 462`。[PDF](evidence/gui-pdf.png) · [表格](evidence/gui-sheet.png) | `Present(2 files)` 保留两行。在各自文件行选择 `Open file`，GNOME Papers 的正文和 LibreOffice Calc 的 A1 均读到相同标记。[Calc 窗口](evidence/tui-sheet.png) · [终端实录](evidence/workflow-and-files.txt) |
| 查看第四轮对两个文件的修改 | 在「已编辑 2 个文件」列表中选择 `beta.txt`，侧栏选中该文件并显示 `beta before` → `beta after`，计数 `+1 -1`。[GUI 改动视图](evidence/gui-diff.png) | `Edit alpha.txt`、`Edit beta.txt` 两张卡分别显示各自的删除行和新增行，与两份文件落盘内容一致。[终端实录](evidence/workflow-and-files.txt) |

## Workflow 成员回看

同一条 `Parity review` 运行的 `Read` 阶段有成功的 Reader，`Check` 阶段有故意触发错误的 Checker。父记录保存的运行结果是 `completed`，第二个成员结果是 `failed`。[V4 事件摘录](evidence/workflow-and-files.txt)

| 入口 | 已验证的结果 |
| --- | --- |
| GUI 父会话 | 展开运行和两个阶段，可见各成员状态。点击卡内 Checker 后仍停留在父会话。从页首「2 个子智能体」选择第二项，进入 `Parity review child 2`，能看到 `MEMBER_FAIL` 和错误 `Parity checker fixture failed`。[阶段与成员](evidence/gui-workflow.png) · [失败子会话](evidence/gui-workflow-child.png) |
| TUI 父会话 | Workflow 卡显示运行完成、共 2 个成员。`/agents` 列出两个 ID，状态均为 `unknown`；`Ctrl+A` 面板显示 1 成功、1 失败。选择第二个成员可看到正确的 ID 前缀 `9fb6e1cb` 和 `failed`。[终端实录](evidence/workflow-and-files.txt) |
| TUI 成员详情与独立恢复 | 详情的 `Transcript` 页和 `v` 打开的主视图都显示 `The subagent transcript is empty`，按 `o` 加载更早记录后仍为空。退出父会话后，以完整 ID `9fb6e1cb-51f1-42d8-9a54-98258d7999d4` 启动 TUI，能看到同一输入和错误。子记录第 8、16 号事件分别保存了这两项内容。[终端与持久化记录对照](evidence/workflow-and-files.txt) |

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

### 调度版本对照

| 组合 | 实验结果 |
| --- | --- |
| 社区 TUI `0.2.2-rc.5`，临时 patch 挂载官方 `dsh-schedule` | 该版本只需补宿主调度服务，已有标准 preset 即暴露 `schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`。创建需要 `rrule` 与 `target`。使用一次性 RRULE 创建成功，随后列表可读到同一任务。默认社区 profile 仍缺调度管理。 |
| Desktop `0.2.1-rc.2` 读取 `0.2.2-rc.5` 写入的任务库 | 显示 `Could not load tasks`，任务文件哈希一致。旧版模型工具使用 `schedule_update`、`schedule_delete`，两端的任务存储不应混用。[旧版 Desktop 实际错误](evidence/desktop-old-schedule-store.png) |
| 同版 Web GUI `0.2.2-rc.5` 与挂载官方调度的 TUI | TUI 创建 → Web GUI 查到相同 ID 并编辑标题和指令 → TUI 用 `schedule_view` 读回新值，按该记录的 `updatedAt` 用 `schedule_edit` 删除。持久化任务库已移除该 ID。每次交接先退出上一宿主。[Web GUI 回读](evidence/web-rc5-schedule-handoff.png) · [任务 ID 与结果](evidence/magpie-primary-handoff.txt) |
| 两个 `0.2.2-rc.5` Host 同时运行 | TUI 创建任务后，持久化目录已存在新任务，已运行的 Web Host 再打开「已开启」仍显示空列表。跨 Host 实时同步未通过。并发投递次数与并发写入冲突待验。 |

## 处理顺序

1. 调度接续。补齐操作入口、四项工具和同一份宿主数据，再做双向验收。
2. 会话占用提示。修正已证实会误导用户的异常说明，验收释放后的同 ID 重试。
3. 活体接管另做技术验证。在同一 Host 上，用模拟提问打开 GUI 审批，再通过已认证客户端订阅和回答；验证双端竞答只结算一次、断线后仍可处理。独立 Host 间持锁时不应抢锁。通过后再立实现提案。
4. 在社区首要适配的 `0.2.2-rc.5` 上复查失败成员转录，保留父会话面板与子会话完整 ID 两个入口作对照。Fedora 的桌面行为可用上面的本地 AppImage 复核。

## 复核方式

新建临时 HOME 和 DSH_HOME，仅在测试 profile 链接本机已安装包。先开 `dsh --profile dsh-tui`，按 Esc 跳过首次设定，在窄窗运行 `/panel`，再设 130 列复试。另以 `dsh --profile web --host 127.0.0.1 --port 0 --no-open` 进本地 GUI，关闭首次使用对话框，点 Automation tasks。截图均取自应用界面。复测任务生命周期时使用确定性模型、相同工作区和相同 DSH_HOME；记录 session ID、task ID、工具清单和两端实际状态，退出写入方再打开另一端。
