# DSH GUI 与社区 TUI 的接续能力

2026-12-11 至 2026-12-15。在 GUI 与终端之间切换后，用户能否找到同一对象、查看状态、继续操作并在另一端看到结果，是本次比对的验收标准。

## 2026-12-15 · DSH 0.3.0-rc.2

在 Fedora 44 上实测本地 AppImage、同版官方 Web 和社区 TUI 0.21.2 的 [#69](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/69) 分支。宿主适配基线为 [#67](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/67)。终端安装包来自 `f2cd0750`。测试使用隔离的配置、工作区和会话目录。

### 桌面和终端共用自动化任务

| 操作 | 在另一端核对的结果 |
| --- | --- |
| Web 修改任务标题时，在 TUI 编辑指令 | 终端保留 `LOCAL-DRAFT-729` 和宿主当前值。按 `r` 复核并保存后，Web 读回新的标题和指令。[冲突画面](evidence/rc2-tui-conflict.png) |
| TUI 修改任务名、设置时区和投递目标 | Desktop 读到 `Fedora-Desktop-0315`、工作日 09:15、关联工作区和每次新建会话。Desktop 暂停后 TUI 自动显示已暂停。 |
| TUI 恢复并确认立即运行 | Desktop 记录中出现 11:36 的第三次投递。打开会话可见通过 Magpie 转发的 WorkBuddy DeepSeek V4.1 Flash 回复 `SCHEDULE_B0D7_OK`。[桌面回复](evidence/rc2-appimage-reply.png) |
| TUI 停在历史页，Desktop 点击 Run now | 11:52 的第四次投递自动出现在 56×19 终端。两端的日期为 2026-12-15，桌面显示上海本地时间，终端显示 UTC。计划时间 `03:52:43.549Z`，宿主确认投递 `03:52:43.563Z`。[桌面四条记录](evidence/rc2-desktop-four-records.png) · [终端记录 1/4](evidence/rc2-tui-live-deliveries.png) |
| 从 TUI 打开第四条记录 | Desktop 持有会话时只读预览显示同一回复。Desktop 退出后按 `r` 恢复该会话。V4 记录中模型为 `workbuddy/deepseek-v4.1-flash`，第 17 号 `turn/end` 原因为 `completed`。 |

桌面和终端均通过 Linux Computer Use 观察。桌面使用窗口定向点击，终端按键通过专用 PTY 发送。自动接入使用同一 `DSH_HOME` 下的用户专属 socket。本机启动器在打开终端时检测当前用户持有的 socket 并配置连接，显式环境变量优先。任务执行和会话写锁由宿主管理。

### 组件和运行时回归

[0.3.0-rc.2 清单](gui-components-0.3.0-rc.2.tsv) 来自桌面包和同版 Web 内容一致的 `@deepseek-ai/dsh-web-app/cordis.patch.yml`。与 [0.2.2-rc.5 清单](gui-components.tsv) 比较，保留 54 个声明，新增 14 个，移除 `settings-plugin-inventory` 和 `settings-plugins` 两个独立声明。React、布局与插槽也在清单中。最后两列记录实际操作的范围和关联的浏览器测试文件。

| 检查 | 结果 |
| --- | --- |
| GUI 组件 | 默认组合的 68 个组件共 769 个文件、14,057 项用例通过，其中调度组件 784 项。可选插件市场另有 6 个文件、72 项通过。 |
| 浏览器 | 使用 `vitest.web.config.ts` 和匹配版本的 Chromium 单独执行 `ui-device-info/tests/built-lib.e2e.ts`，1 项通过。 |
| 宿主 | `vitest run packages/schedule/ apps/desktop-host/ packages/host/authentication-desktop/` 的 38 个文件共 972 项通过。 |
| 桌面运行时 | `verifyDesktopRuntime` 和 ASAR 核对覆盖 392 个共享包、21,664 个运行时文件。`smokePrimaryRuntime` 与 `smokePreparedRuntime` 验证解释器、PTY、搜索、图片处理、离线安装及移除插件、Office 技能、文档渲染、转换和重算。 |
| 终端 | `npm run typecheck`、`npm run compile:src`、108 项构建检查、两个调度回归、22 个手册文件、冒烟和打包检查通过。发布包包含 2,853 个文件和 45 个入口。历史分页重叠、无效游标、迟到响应、指令折叠及保留期限由无头终端夹具验证。 |

统计按 `cordis.patch.yml` 的包名匹配。`vitest run packages/client/ui-` 首轮通过 14,082 项。React、文档预览、终端和轨迹的四个测试文件需要发布产物，使用同版 npm 包的 `lib/client*.js` 和 source map 补跑这四个文件，14 项通过。按文件替换跳过项后共 14,096 项。扣除可选市场的 72 项，再计入 `vitest run packages/extensions/ui-cordis` 的 33 项，即为默认组合的总数。

本地 Linux x64 包使用官方标签 `dsh-v0.3.0-rc.2`（`3c8592f5`）的主进程、preload 和 Desktop Host，配合同版 npm 运行时和 Electron 44.11.5。整仓并行构建遇到内存压力后改用分包构建，复用了先前本地 AppImage 的 Type 2 启动器和同版 Python 与 pnpm 组件，更新了 Node 和 Python 依赖。该本地包未签名，SHA-256 为 `7396ca7236e181856951118ed12f5f386595781c6c1a435a8a08fcd80a71c82a`。

终端仍通过文本规则编辑频率。桌面引导式日期选择、会话列表的调度时钟标记、从工具卡直达任务和离开面板后的草稿恢复尚待逐项对齐。

### Chromium 端到端复测

使用 `vitest.web.config.ts`、`DSH_SNAPSHOT=replay` 和 Playwright 1.61.1 的 Chromium Headless Shell。运行官方标签下的 `apps/web/tests/` 用例，前端与宿主使用同版发布包构建产物。下表列出文件名，扩展名均为 `.e2e.ts`。这 42 个文件共通过 217 项，无失败或跳过。设备信息的单独测试见上表。

| 场景 | 通过用例 | 文件 |
| --- | ---: | --- |
| 自动化任务 | 33 | `schedule-after`、`schedule-header`、`schedule-manual`、`schedule-phone`、`schedule-pickers` |
| 对话输入、审批和问卷 | 21 | `approval-composer`、`composer-shortcuts`、`draft-attachment-session-switch`、`permission-policy-context`、`question-composer`、`question-composer-recommended` |
| 工作区和文件 | 23 | `workspace-management`、`workspace-new-session-folding`、`file-browser-composition` |
| 会话和侧栏 | 68 | `session-panel-layout`、`sidebar-alignment`、`sidebar-browser`、`sidebar-fullscreen`、`sidebar-right`、`sidebar-subagent-activity`、`sidebar-terminal` |
| 插件、推荐卡和连接器 | 6 | `action-cards-setting`、`connector-recommendations`、`connectors-tab`、`cordis-tool-round`、`creation-recommendations`、`plugin-recommendations` |
| 团队、任务、计划和技能 | 51 | `agent-team-panel`、`background-job-list`、`goal-bar`、`goal-command-presentation`、`jobs-panel-layering`、`plan-control-row`、`plan-review`、`skill-tool-row`、`skill-user-invoke`、`workflow-run` |
| 桌面设置和按键 | 15 | `desktop-locale`、`desktop-onboarding`、`shortcuts-desktop`、`shortcuts-panels`、`shortcuts-workspace` |

网页测试使用隔离宿主和测试夹具。带 Desktop 接口的浏览器用例使用测试用的 Electron 接口。原生窗口、真实模型与 TUI 的交互证据见本节开头的截图。

另用真实 Cordis 上下文加载内置调度场景两次。每次均由宿主打开，另一个插件无法打开、读取或关闭它。销毁注册作用域后，当前场景和注册列表均清空。内置场景通过 `sceneCtx.effect` 管理释放，第三方插件的注册与释放由插件接口记入效应账本。

## 2026-12-14 版本复测

社区上游 `main` 和 `v0.21.2` 当天都指向 `3c94e1d9`。从原基线 `1d543e01` 到该版本共有 175 个文件变化，其中 46 个也涉及本次组合版。逐一核对 28 个代码 PR 的远端提交号，均与[组合提交](https://github.com/zhangyang-crazy-one/dsh-tui-community/commit/07d1bf213f3f71f32f1536986f490afbb4a074ed)中的清单一致。上游 14 个新提交中，未发现与这些 PR 相对原基线的完整差异相同的补丁。上游提供 `/copy`、技能附图、半块缩略图等功能，`src/commands.ts` 中的 `/schedules`、`/open-in`、`/changes` 和 `/cordis` 由组合版注册。

| 代码位置 | 结果 |
| --- | --- |
| [#59](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/59) · `0b082f36` | 兼容 DSH 0.2 和 0.3 的工作区启动认证。两个宿主上的 `/open-in` 都能列出应用，测试启动器收到了各自的绝对路径。反馈与会话导出回归使用 0.3 的真实投影和子会话来源字段。 |
| [#61](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/61) · `d52e3b7b` | 在 #59 上修复 Fedora `xclip` 空选择误判。打包后核对相对上游的 157 个改动路径，交付分支与测试输入相同。 |
| [#63](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/63) · `1e9c33e4` | 在 #61 上隔离升级测试的命令搜索路径。保留系统 Node 旁的全局 `dsh`，127 项断言通过，实测只创建一份升级测试目录，退出后剩余 0 份。含该测试在内的 158 个改动路径与交付分支逐一吻合。 |
| [#65](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/65) · `ae383dab` | 在 #63 上为 `/feedback` 增加可选分类和多行说明。复核了原有 28 个 PR 的提交清单及 #59、#61、#63 的分支顶端。相对上游的 159 个变更路径与本次交付逐项一致。[会话反馈实测](#会话反馈与消息评分) |

本次在 Fedora 44 使用 Linux computer-use 检查 Desktop、Ptyxis 和 Web 窗口。按键经测试专用 PTY 发送，附件使用单独的 X11 剪贴板。各次打包都从正常 npm 入口启动，默认全局 TUI 另有安装。实际模型为 Magpie `workbuddy/deepseek-v4.1-flash`。图片测试的两个临时宿主配置均按照网关模型清单声明 `input: [text, image]`。

### 跨端实测

- **Desktop 0.2.2-rc.5**。会话 `cc50e1ac-ae48-48e6-97f6-c1704625e37c` 依次由 TUI 读取 `@input.txt`、执行技能、等待子代理。Desktop 在同一会话中返回 `KIWI_72948 NOTE_63012 LIME_2836 CHILD_1857 GUI_4731`。TUI 恢复后返回 `GUI_4731 TUI_852`。随后 Desktop 的 `read_image` 第 94、95 号事件按调用 ID 配对，`isError=false`，第 98 号回复正确识别粉色心形和黄色加号。[AppImage 读图](evidence/desktop-rc5-workbuddy-image.png)
- **Web 0.3.0-rc.1 的消息反馈**。会话 `bb2e5f9f-9c51-472b-9c85-d726b7c099f6` 的第 35、37、39 号事件分别是 TUI 好评、Web 改为差评和 TUI 撤销，消息 ID 都是 `dd361e74-cf83-42eb-a65f-3458258b827f`。Web 的 `messageFeedback/list` 读到了初始备注，TUI 恢复后读到 `WEB_QA_266`。首次评分使用合成数据，宿主默认反馈策略可能发送会话日志，外部送达情况未验证。之后改用本机回环地址。收集器支持分块传输后，新一轮评分和撤销分别收到 65,488 和 2,107 字节的解压数据，两者均含相同消息 ID。
- **剪贴板与技能**。`/copy` 读回带星号的原始 Markdown，`/copy 2` 读回上一条 21 个字符的回复，`/copy 999` 提示越界并保留原内容。先空粘贴再复制 PNG，修复后同一进程能读取全部 43,944 字节。`/model` 拒绝图片并保留草稿，改用 `/check-picture IRIS_6729` 后可提交。终端显示彩色半块缩略图，Web 打开原图。反向从浏览器内存上传第三张图片，TUI 恢复同一会话后显示原回复和图片引用。[TUI 发送](evidence/tui-0212-skill-image.png) · [Web 原图](evidence/web-03-skill-image.png) · [TUI 恢复](evidence/tui-0212-web-return.png)

会话 `3f20888c-3038-450d-8406-36fb069168a6` 的三次 `read_image` 均有匹配的成功回执。按原文件与导出 ZIP 逐字节比对，CRC 校验通过，ZIP 权限为 `0600`，重复导出生成独立文件。

| 来源 | 调用与结果序号 | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| TUI 技能附件 | 21 / 22 | 43,944 | `503eda45123ed6ba0d86eae85224919d4b460d55df160e08b5e59900096da109` |
| 工作区 PNG | 34 / 35 | 42,111 | `7bb2380dde69dff97e8f7aab19b8859a5a9ae032fd005cf794e5b6638a8cfe8d` |
| Web 内存上传 | 53 / 54 | 43,960 | `b0ef3667f2ad9a949754c15f718f239a215ce00e6f5296218774220a3b117ca6` |

### 会话反馈与消息评分

在同一份隔离的会话日志 `6aad67ad-e106-4239-8f55-9dba94625118` 中，TUI 和 Desktop 先后使用 AppImage 内的 `0.2.2-rc.5` 宿主。Magpie 的 Workbuddy 只执行了第 6 至 20 号事件间的一个模型回合，回复 `FORM_CONTEXT_845`。随后所有反馈均投向本机回环地址。下表按 V4 事件号计数，宿主可以合并投递多条事件。

| 操作 | 日志与界面核对 |
| --- | --- |
| 基线 TUI 输入 `/feedback` | 第 3、4 号是命令和用法错误。带文字时，第 22 至 24 号是命令、`feedback/record` 和成功回执。 |
| Desktop 打开表单 | 关闭后没有新增反馈。重新打开，选择产品功能及交互并提交，界面显示 `Thanks for your feedback`，第 26 号记录 `product-interaction` 和 `UI_FORM_714`。[Desktop 表单](evidence/desktop-feedback-session.png) |
| 英文全屏 TUI 提交 | 取消的草稿没有出现在日志或回环收集器中。再次打开，选同一分类，输入 `TUI_FORM_984`、`Ctrl+J` 和 `中文反馈`。连续两次回车只写入第 28 号，读回时保留换行。带文字的命令在第 29 至 31 号返回成功。回环端点收到两端的标记及分类。[多行说明](evidence/tui-feedback-multiline.png) |
| 中文 51×26 inline TUI 提交 | 第 33 号仅有分类，第 34 号是空对象。第 37 至 42 号覆盖其余六种分类，第 43 号仅有文字。逐一核对七种分类及跳过分类，合计共 13 条 `feedback/record`。[中文分类](evidence/tui-feedback-zh.png) |
| 选中回复并按 `f` | 第 35 号 `feedback/message-put` 为好评，分类 `task-result`。重新打开后读回两行备注。第 36 号 `feedback/message-delete` 撤销了同一条回复的评级，两条记录的消息 ID 相同。 |

### 本轮回归范围

TUI 组合版在 Node 24.22.3 上通过 108 项构建检查，打包检查覆盖 2,849 个文件、45 个入口。四组回归分别通过 `session-workspace` 82 项、`channel-ui` 249 项、`input-terminal` 63 项、`render-scroll` 108 项，共 502 项。首轮 `channel-ui` 的 Claude 路径对照要求 Node 位于 `/tmp` 外，换回系统 Node 后整组通过。`verify-btw-panel` 的并行失败在串行及整组复跑中通过。编译另有基线 `effort.changed` 重复分支警告。

#61 重新跑了构建、打包、剪贴板 80 项断言和 `input-terminal`。#63 在系统 Node 旁有全局 `dsh 0.2.1-rc.3` 的环境再跑 `input-terminal`，全部 63 项通过。

#65 通过同一套 108 项构建检查、502 项分组回归、冒烟和打包检查。`channel-ui` 首次发现两个手册副本过期，重新生成后 22 个文件与源文档逐字节一致，组内复跑通过。两次打包逐一核对 2,849 个文件，差异仅为两份手册。`input-terminal` 初次运行时临时脚本的 `umask 077` 将权限测试需要的 `0755` 目录建成了 `0700`。恢复本机默认 `0022` 后，63 项串行复测通过。反馈回归使用 0.3 的真实服务，在 100 列 inline 和 56 列全屏验证了重试、撤销权限、同名命令覆盖、过期绑定拒写、评分更新及撤销。

下文 10,063 项 GUI 用例来自 12 月 13 日的 Desktop 0.2.2-rc.5，12 月 14 日的 0.3 GUI 使用 Web 做跨端实测。

## 比对基准

| 对象 | 版本与取证方式 |
| --- | --- |
| 社区源码 | `ccch1mneyyy/dsh-TUI` 的 `main`，提交 `1d543e01ff062bc9fee9d041a385bd8d2f99a914`，包版本 `0.20.2`。本报告的相对源码链接指向这份 clone。 |
| 终端实测 | 早期使用社区 `0.20.2` 发布包和 DSH `0.2.1-rc.2`。后续从本 clone 编译社区 TUI，在真实 PTY 上测试了首要适配线 DSH `0.2.2-rc.5`。[真实模型复测](#真实模型复测) · [版本契约](../../ADAPTER.md)。 |
| 图形端实测 | Web 使用 `dsh-web-app@0.2.1-rc.3` 和 `0.2.2-rc.5` 的隔离 profile。Desktop 使用本地组装的 `0.2.1-rc.2` 和 `0.2.2-rc.5` Linux AppImage，在 Fedora 44 x86_64 上实测。[Desktop 验收](#fedora-appimage-验收)。 |
| 自研参照 | `@crazyhappyone/dsh-tui@0.1.0-alpha.55`。此前使用隔离工作目录、共享会话存储及确定性模型验证了调度和多端续聊。模型回显只证明进入请求的上下文；它不能检验远端模型质量或账号认证。 |

本次重新取得了 GUI 任务页、窄屏 TUI 和 130 列 PTY 面板选择器的证据。下表标为「前轮实测」的结果来自同一任务之前的运行记录，临时会话已清理。组件清单逐行取自本机 GUI 发布包，标记了组合条件，见[清单](gui-components.tsv)。组件声明和源码入口只证明设计与接线。

### 组件回归与实际操作

2026-12-13 从安装的 `0.2.2-rc.5` AppImage 内 `@deepseek-ai/dsh-web-app/cordis.patch.yml` 提取 56 个 `dsh-client-ui-*` 声明，按发布包行号更新[清单](gui-components.tsv)。与旧版 52 项相比，新增文件操作、右键菜单、账户通知、文件拖放和 Agent Team，移除了 `deepseek-model-label-1017` 临时徽标。

| 验证范围 | 结果与边界 |
| --- | --- |
| GUI 组件 | 两批 Vitest 报告覆盖 581 个不同文件，合计 10,063 个用例全部通过。清单的用例数按组件目录统计，交互栏只记录实际操作。 |
| 宿主功能 | 13 个包、110 个文件。首轮 2,451/2,457 通过。插件管理的 6 项 Git 测试超过 5 秒，移除测试进程代理变量、把单例超时调到 30 秒后，原文件 173/173 通过。 |
| 调度、浏览器和键盘 | 41 个文件、915 个用例通过，与上两组存在交集。 |
| 实机 | Linux computer-use 观察 Fedora 44 上的 Desktop 与 Ptyxis。按钮通过 AT-SPI 操作，聊天输入使用隔离 Electron 的本机调试入口和测试 PTY。使用合成凭据、模拟时钟或本地 HTTP 的条目在各节单列。 |

## 按用户操作比对

| GUI 工作流 | 社区 TUI 实际覆盖 | 证据与剩余验收 |
| --- | --- | --- |
| 继续聊天和查看历史 | 已验证。前轮 GUI 建会话 → 社区版续聊 → 自研版续聊 → GUI 再续聊，四个输入标记落入同一份 V4 日志。 | 前提为原写入者已释放会话；需保留跨版本恢复回归。 |
| 图片、文本文件、工具结果和轨迹 | 已验证。GUI 上传 PNG，社区 TUI 的下一次模型请求仍有 image 块；GUI 拒绝的 Bash 调用和结果可回看。`/trace` 显示 5 轮、35 行和一次失败。 | 前轮实测。本地短文本文件用真实模型双向回读，修复分支将文件正文移出 Desktop 用户气泡。[文本文件复测](#会话内文本文件引用)。 |
| 等待中的审批 | 同版 Desktop 实测拒绝。混合 Host 上由 TUI 发起的审批可在 Web 刷新后允许一次，TUI 收到结果。独立 TUI 遇到 Desktop 持有的会话会提示释放后重试，释放后可继续原 ID。[占用复测](#占用与损坏日志复测)。 | [审批、计划和会话接续](#同版审批计划和会话接续)。[同一宿主的竞答](#混合宿主的待决请求竞答)已验证两个 Web 页只结算一次，修复分支也通过了 TUI 接管与双端结算。 |
| 自动化任务 | `/schedules` 已在混合 Host 上验收，也可让独立 TUI 连接正在运行的 Desktop。双端可管理同一 ID，手动创建、定时及立即投递均已实测。 | [同一 Host 的任务管理](#同一-host-的任务管理) · [独立 TUI 连接 Desktop](#独立-tui-连接-desktop-调度)。[模型工具与改绑](#模型工具与改绑)。 |
| 后台作业、目标、子代理 | TUI 启动后台作业，Web 查看实时输出并停止，TUI `/jobs` 收到 `killed`。目标已验证跨端恢复、编辑、继续、暂停和清除，继续目标会启动 Magpie 模型回合。`Ctrl+A` 可从父会话进入失败子代理的详情。 | TUI 实时输出及反向停止见 [PR #19](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/19)。[后台作业记录](evidence/rc5-interaction-handoff.txt) · [目标与归档](#同版目标与归档) · [宽屏实录](evidence/tui-panels-130.txt) · [窄屏截图](evidence/tui-panel-narrow.png) |
| 工作区、会话导航 | Desktop 已验证重命名、归档筛选、取消归档及回读。修复版 TUI 拒绝打开归档记录，并可停止活动后归档当前会话。 | [两端工作区互认和改名](#工作区互认排序与文件预览) · [同版归档验收](#同版目标与归档)。[归档 PR #25](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/25)。 |
| 文件树、文档预览、交付物 | 已验证同一份 PDF 和 XLSX 可以在 GUI 侧栏预览，也可以从恢复后的 TUI 交付卡逐个用系统应用打开。GUI 从本轮列表选文件看 diff；TUI 在各 `Edit` 卡内显示对应 diff。 | [跨端文件预览和回读](#工作区互认排序与文件预览) · [多文件交付与改动](#多文件交付与改动)。[按轮查看改动](#按轮查看改动与导出)。 |
| 会话内交互终端、浏览器 | Desktop → `dsh-tui terminal` → Desktop 已验证可接续同一活体 PTY（PR #34）。配套 Desktop 构建与 `dsh-tui browser` 实测可接续原标签和表单，切换会话后可重新选中原页（PR #41）。 | [接续实测](#活动终端与浏览器接续) · [功能跟踪 #26](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/26) |
| Workflow 分阶段追踪 | 同版 Desktop 能展开两个阶段并从页首进入失败子会话。修复版 TUI 可以从父会话的 Transcript 打开成员输入、回复和错误，也可按子会话 ID 独立恢复。 | [Workflow 成员回看](#workflow-成员回看) · [同版复测](#同版-workflow-复测)。 |
| 模型、权限、提问、计划 | Desktop 切换到 Magpie 后完成真实请求，TUI 恢复同一会话并继续使用该模型。Desktop 新会话使用设置的只读权限，既有会话仍显示工作区写入。混合 Host 的 TUI 可提交计划并接收 Web 的决定。 | [模型与设置](#同版模型切换与设置写回) · [审批、计划和会话接续](#同版审批计划和会话接续)。同一宿主的 TUI 可批准或退回计划。两个独立宿主共享会话时，TUI 持有问卷，Desktop 显示问题，原端提交后另一端刷新读回。[实测和中断对照](#独立宿主查看正在作答的问卷)。 |
| 插件、设置和快捷键 | 两端安装、启用、停用并卸载本地插件。新进程导入验证了卸载结果。npm 和 Git 的更新都在同一进程释放旧版并加载新版，错误版本触发回滚。 | [插件生命周期与索引](#同版插件生命周期与索引) · [模型与设置](#同版模型切换与设置写回) · [快捷键实测](#同版快捷键设置)。本地链接清理和虚拟存储链接刷新需要配套的宿主修复。 |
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

初次并行启动两个 TUI 时，结束后登记表只剩 Alpha。Beta 的首个会话日志仍在，Desktop 将其列为 `Ungrouped`，TUI 在登记 Beta 后按工作目录列出了它。串行重启 Beta 后登记表包含两条。

### 两个宿主并发登记工作区

2026-12-13 在 Fedora 44 上让两个独立进程先打开同一个空的 `workspace.json`，依次创建 Alpha、Beta，分别关联 `sA`、`sB`，再由 B 置顶 `sB`、A 改名。第三个进程重新打开文件。

| 运行时 | 重开后工作区及会话 | 置顶 |
| --- | --- | --- |
| 旧 AppImage | `Alpha 2(sA)` | 空 |
| 加入[宿主 PR #6](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/6) 的 rc.5 | `Beta(sB)`、`Alpha 2(sA)` | `sB` |

旧版各进程持有自己的快照，每次写入替换整份文件。修复版在每次变更时取得文件锁并重读登记表。共享文件的写入方都要支持该协议，并使用相同的本地文件系统和 PID 命名空间。Desktop 重新订阅或本机再次编辑时读入其他宿主的变化，空闲窗口要等下一次刷新。

用 Linux computer-use 检查两个 Ptyxis 窗口和 Desktop。两个社区 TUI 共享隔离的 `DSH_HOME`，使用独立 profile。Magpie 的 `workbuddy/deepseek-v4.1-flash` 分别读取两个目录下的 `marker.txt`。Desktop 打开 Alpha 会话 `0b72c532-7f14-4fc4-91ad-5215c84a81e3` 和 Beta 会话 `bf7a5e9a-1741-4a4a-82e4-1cc5092682f6`，读到各自的 `WORKSPACE_ALPHA_417` 和 `WORKSPACE_BETA_417`。

Desktop 置顶 Beta 后，Alpha 端执行 `/workspace rename Concurrent Alpha`，Desktop 重连时名称与置顶都正确。另一端改名 `Concurrent Beta`，Desktop 取消置顶时也读到了新名称。再次置顶并从正式安装路径重启，两个名称和 Beta 的置顶都保留。最终包另用空库重跑，两个 TUI 的登记时间相差 27 毫秒，两个目录下各有一条会话。

工作区、控制器、存储和文件锁回归在私有分支通过 268 项，在 rc.5 通过 344 项。Cordis 工具另通过 17 和 18 项。两条线上新增的两条跨宿主回归均先复现旧版故障，再验证修复。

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
| 插件入口 | 左侧 More 的 `Browse other plugins` 打开 Plugins 页面。`Create your plugin` 在无工作区时提示选择工作区，登记工作区后进入 Creator，并放入 `Create a DSH plugin with a left sidebar entry.` 草稿，未发送消息。会话视图和右侧工具的 More 也可进入插件页，Creator 分别填入 `Create a DSH conversation view plugin.` 和 `Create a DSH plugin with a right sidebar entry.`，均停在草稿。 |
| 会话日志开关 | Desktop Settings → General 与 [PR #38](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/38) 的 TUI `/settings` → General → Session log 均可关闭上传，各自隔离 profile 写入 `session-log-deepseek.config.enabled: false`。TUI 重启读回关闭，并保留原有 `maxBytes: 8192`。同一 TUI Host 使用合成会话调用 AppImage 内置的官方请求构建器，界面切换关、开、关时，`dsh_session_log` 依次缺席、出现（1 个事件）、缺席。另用本机 HTTP 服务校验开关及送达回执，见下文。 |
| 首页动画与未登录入口 | Desktop 点击首页空白处出现鲸鱼点阵，稍后画布像素读回为空。Desktop 侧栏有 `Sign in`，TUI 初次引导显示尚无订阅账号并提供登录选择与跳过。本机模拟平台的登录与退出见[账号通知复测](#账号通知与资料余额)。 |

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

### 按轮查看改动与导出

- TUI 的 `/changes` 按回合和文件列出改动。真实会话第二轮的 `qa-mint.txt`、`qa-plum.txt` 各有一行增删，进入详情再返回能保留所选行。中文 inline、英文 fullscreen 从 56 列收窄到 42 列均可操作。另用 15 万行补丁验证大文件展开。[文件列表](evidence/tui-turn-files.png) · [改动详情](evidence/tui-turn-detail.png) · [PR #48](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/48)
- Desktop 导出含子会话、图片和纯日志的三份 ZIP。两个 TUI 构建分别用 `/export zip` 导出同一组三份会话。九份 ZIP 的 CRC 和条目名均通过检查，三份子日志和图片逐字节相同。Desktop 的主日志是 TUI 主日志的完整前缀，恢复时增加一次 `session/end-seed`，行数分别从 337、51、70 变为 338、52、71。两次 TUI 主日志哈希逐份一致。重名保留两份文件，权限 0600。`/export` 仍能导出 Markdown。[PR #53](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/53)
- Fedora Wayland 的 `wl-copy` 子进程原先继承 stderr，导致图片预览回归完成断言后仍不退出。修复后独立夹具在选区所有者存活时退出，检查了文件描述符和 UTF-8 原文。[PR #49](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/49)

### 图片附件、拖放与模型能力

同一张 48 × 48、3,095 字节的 PNG 在 Electron 的 Node 模式下触发 `sharp` 崩溃。Linux 安装包改用自带的独立 Node 启动宿主，实测下载、另存为和会话引用的 SHA-256 均为 `1f71b06b7f158169d097f2f14a2d12680a9d15e98790989089ec33d9e989aa45`。右键复制图片后，2,304 个像素的透明度和预乘颜色全部一致，12 个半透明像素的原始 RGB 有量化差异。文件菜单复制路径正确，Nautilus 打开预期目录。DSH `0.2.2-rc.5` 的 `packages/util/native-command/src/path-opener.ts` 第 303–305 行在原生 Linux 上将父目录传给 `xdg-open`，文件选中状态由文件管理器决定。

| 输入路径 | 结果 |
| --- | --- |
| Magpie 的 Workbuddy | `session-628221d6-bc88-4ae5-b070-6f6d4720e6b7` 第 60、61 号事件记录了 `read_image` 调用和错误。该次测试配置拒绝图像，移除附件后可以继续文本对话。12 月 14 日显式配置图片输入后，同一路由实测通过。[本轮回执](#跨端实测) |
| 本地支持图片的适配器 | TUI 恢复历史图片并续聊，适配器收到一张图。Desktop 将历史图片拖回输入框再发送，收到两份同哈希引用，侧栏与浮窗可查看图片。 |
| 外部窗口与 Desktop 双向拖放 | 在隔离 X11 桌面上，从独立 GTK 3 窗口拖入 `qa-drag.png`，Desktop 显示拖入提示和一张缩略图。会话 `session-9a4e6d0e-a1f6-4a05-8adf-8da9c8eb1e4c` 第 8 号消息带图，第 16 号回复为 `QA-DRAG-COUNT-1`。把会话里的图片拖回 GTK 接收区，收到同名文件。原件、Desktop 存储的附件和 GTK 读回的文件均为 3,095 字节，逐字节相同。[拖入](evidence/desktop-external-drop.png) · [拖出](evidence/desktop-external-drag.png) |
| 实际工具与本地适配器 | `64465229-cbe2-4d2b-86b9-10e49158890d` 第 17、19 号事件调用 `read_image` 并读回同尺寸和哈希，第 22 号回复为 `QA-VISION-RESULT-1`。Desktop 标题末尾的 0 来自单独的自动命名请求。[TUI](evidence/tui-read-image.png) · [Desktop 展开工具后](evidence/desktop-read-image.png) |

在 Fedora GNOME 上，Linux computer-use 确认两个窗口均为原生 Wayland。把同一会话第 8 号消息中的图片拖到 GTK 接收区，文件名、字节数和 SHA-256 与 X11 测试一致。再从 GTK 拖入 Desktop 发送，第 25 号消息和第 8 号消息引用相同哈希的附件。适配器在上下文中读到两张图，第 28 号回复为 `QA-DRAG-COUNT-2`。[Wayland 两轮对话](evidence/desktop-wayland-drag.png)

## 会话内文本文件引用

2026-12-12，在 Fedora 44 上用 Desktop `0.2.2-rc.5` AppImage 和通过该 AppImage 内置 Host 启动的社区 TUI `0.20.2` 顺序打开同一会话 `session-c60c930e-aca2-46d3-a55a-58bd3fdb478c`。模型经 Magpie 使用 `workbuddy/deepseek-v4.1-flash`。Linux computer-use 观察 Desktop 与真实 Ptyxis，附件选择和文本输入由隔离 Electron 调试接口和测试 PTY 提交。

| 操作 | 实测结果 |
| --- | --- |
| Desktop 选择本地 `.txt` | 在输入区显示 `parity-note.txt` 引用。V4 #8 保存绝对 `@` 路径。#17 至 #18 的 `read` 读取位于工作区外的隔离文本文件，#22 的 Magpie 回复为 `DSH_FILE_ATTACHMENT_PARITY_573`。 |
| TUI 恢复同一会话并提交新文件 | Ptyxis 回读到 Desktop 的工具结果和回复。键入 `@parity-return`，按 Tab 选中工作区文件。V4 #31 同时保存用户文字及 `<attached-file>` 正文。#36 的 Magpie 回复为 `DSH_TUI_FILE_PARITY_RETURN_641`，这次未使用 `read`。 |
| Desktop 重开原会话 | 读到 TUI 回复和文件引用。用户气泡还显示 `<attached-file>` 标签及正文，和 Desktop 自己提交的路径引用呈现不同。[显示缺口 #31](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/31) |

修复分支（[PR #32](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/32)）在同一 Fedora 44 和 AppImage 上用 Linux computer-use 复测。TUI 提交 `@handoff-snapshot.txt#L2` 后，Magpie 回答选中行的末三位 `716`。删除夹具后 Desktop 的 Chat 显示引用和输入，Trajectory 显示快照。Desktop 从该上下文续聊得到 V4 #41 的 `DESKTOP_RESTORED_716`，TUI 恢复同一会话并读回。最终构建提交新的选行，V4 #50 保存输入，#51 紧随该输入保存独立快照，#57 回复 `943`。再次删除夹具后，Desktop 的 Trajectory 仍读到保存的第 2 行。两个界面全程读取同一会话 `3ff8761f-ffca-4f06-b334-d96c45ce3a95`。

12 月 14 日用 TUI `0.21.2` 组合版与 `0.3.0-rc.1` Web 继续验证。会话 `568eec29-ebd1-4bd5-9ca1-c45113f09ca4` 的第 8 号事件保存输入，第 9 号事件包含两段快照。50,025 个 ASCII 字符的 Markdown 保留前 50,000 个字符和截断标记，包括边界上的 `RUBY_630`，末尾的 `TAIL_3189` 已排除。`@sample.csv#L2` 只保存 `1,CSV_6203`，第 3 行的 `CSV_8072` 已排除。删除两份源文件后，从 Web 续问上一轮回复未提及的 CSV 第一列，第 32 号事件为 `SNAP_108 1 RUBY_630`。两轮共 0 次工具调用。浏览器内存上传 PNG 的结果见[跨端实测](#跨端实测)。

## Workflow 成员回看

同一条 `Parity review` 运行的 `Read` 阶段有成功的 Reader，`Check` 阶段有故意触发错误的 Checker。父记录保存的运行结果是 `completed`，第二个成员结果是 `failed`。[V4 事件摘录](evidence/workflow-and-files.txt)

| 入口 | 已验证的结果 |
| --- | --- |
| GUI 父会话 | 展开运行和两个阶段，可见各成员状态。点击卡内 Checker 后仍停留在父会话。从页首「2 个子智能体」选择第二项，进入 `Parity review child 2`，能看到 `MEMBER_FAIL` 和错误 `Parity checker fixture failed`。[阶段与成员](evidence/gui-workflow.png) · [失败子会话](evidence/gui-workflow-child.png) |
| TUI 父会话 | Workflow 卡显示运行完成、共 2 个成员。`/agents` 列出两个 ID，状态均为 `unknown`；`Ctrl+A` 面板显示 1 成功、1 失败。选择第二个成员可看到正确的 ID 前缀 `9fb6e1cb` 和 `failed`。[终端实录](evidence/workflow-and-files.txt) |
| TUI 成员详情与独立恢复 | 详情的 `Transcript` 页和 `v` 打开的主视图都显示 `The subagent transcript is empty`，按 `o` 加载更早记录后仍为空。退出父会话后，以完整 ID `9fb6e1cb-51f1-42d8-9a54-98258d7999d4` 启动 TUI，能看到同一输入和错误。子记录第 8、16 号事件分别保存了这两项内容。[终端与持久化记录对照](evidence/workflow-and-files.txt) |

### 同版 Workflow 复测

2026-12-11 至 2026-12-12，在 Fedora 44 上用 Desktop `0.2.2-rc.5` 运行两阶段夹具，Checker 在产生回复前故意报错。Desktop 的 Workflow 卡显示 Reader 成功、Checker 失败。从页首进入 Checker 后，可见 `RC5_MEMBER_FAIL` 和 `RC5 checker fixture failed`。退出 Desktop 后，社区 TUI 按父会话 ID 恢复。`Ctrl+A` 的 Reader 转录显示 `RC5_READER_ACK`。Checker 的 `Transcript` 和 `v` 主视图均为空，独立恢复同一 Checker 后，输入和错误都可见。[PTY 实录与 V4 事件](evidence/rc5-workflow-goal-archive.txt)

对同一组持久化记录运行实际 `readChildTranscriptPage` 和翻译器，用内存 range handle 记录读取结果。Checker 的 19 条事件全部读到，`user/message` 和失败的 `turn/end` 分别转换为 `user.message` 和 `turn.end`。基线版子会话详情只保留助手消息、工具调用和工具结果，因此页面收到 0 条事件。作为对照，Reader 分页保留 1 条助手消息。现有子转录回归的 65 项断言通过，其中包含这三类事件的过滤契约。[子会话读取与过滤](../../src/dsh-adapter/channel/subagent-transcript.ts) · [现有回归](../../scripts/verify-dsh-child-transcript.ts)

## Fedora AppImage 验收

2026-12-11，Fedora 44 x86_64、GNOME Wayland。上游 `apps/desktop` 的打包入口会返回 `unsupported target linux-x64`。本次用 AppDir 组装本地测试包，将源码工作区已有的 Desktop 主进程、preload 和私有 Desktop Host 编译产物与 npm 发布的 `@deepseek-ai/dsh@0.2.1-rc.2` 及其同版 Web 前端配套。Electron 为 `44.7.0`，随包的 Node 为 `24.21.0`，Python 为 `3.12.14`，pnpm 为 `11.28.5`。

先按 `scripts/primary-runtime/lock.json` 的 `linux-x64` 条目准备运行时并执行其冒烟检查，再用 DSH 的 `writeDesktopRuntime` 生成 Host 文件清单。解包目录启动通过后，以 `appimagetool` 和 x86_64 Type 2 runtime 生成单文件。直接执行 AppImage，确认 Electron 进程来自只读 FUSE 挂载，并在挂载内用 `verifyDesktopRuntime` 重新校验全部 61,744 个 Host 运行时文件。

| 实际操作 | 已验证的结果 |
| --- | --- |
| 首次启动 | 通过欢迎页的 `Add API Key` → `Set up later` 进入工作区，打开 `Automation tasks`，看到状态筛选、搜索和新建按钮。 |
| Electron → 社区 TUI → Electron | 使用独立测试 profile 和本地确定性模型。Desktop 提交 `DESKTOP_HANDOFF_731` 并取得回复。点击窗口关闭按钮后，Host 端口仍在监听。终止桌面主进程并确认 Host 端口释放后，社区 TUI `0.20.2` 在同一工作目录按完整 ID 恢复并提交 `TUI_HANDOFF_462`。退出 TUI、重新启动 AppImage，两轮输入和两条回复均可见，同一条 V4 日志的四个消息事件序号为 8、16、26、31。[双端会话截图](evidence/fedora-appimage-handoff.png) |
| 会话侧栏 | Browser 打开两个标题不同的本地 HTTP 页面，后退返回第一页；重启后可见保存的标题、地址和恢复入口。终端执行算术命令得到 `FEDORA_PTY_437`，切换标签后输出仍在，最后 `exit` 返回 0。[浏览器截图](evidence/fedora-appimage-browser.png) |

本地构建产物为 `DeepSeek-Harness-0.2.1-rc.2-linux-x86_64-local.AppImage`，SHA-256 为 `bbf42823e46a0cd2451fa93613c83611ed20c82a86591ae4bdb5703ef3016f52`。发布签名、自动更新及官方账号登录待验。

### 最终安装品

Fedora 应用菜单的 `deepseek-harness-local.desktop` 指向 `DeepSeek-Harness-0.2.2-rc.5-linux-x86_64-local.AppImage`。本地构建提交 `f48d010967aafd6d7196e9f6efbbae84da324d38`，文件大小 356,755,960 字节，SHA-256 `6d9144eba1e4f9938cc3cdf8f67f22bf85bfba9d1ac628f6a697491ea9456415`。打包目录与只读挂载各校验 31,444 个宿主文件，本轮 8 个更新文件均属于 `dsh-session-query`，与构建结果一致。前两轮重启分别验证 Git 和 npm 插件的 `2.0.0` 版本，以及两个工作区的改名、会话归属和置顶。本轮从正式路径重启后，已回答和被中断的问卷分别保留 `completed` 和 `interrupted`，每个调用都只有一条工具结果。启动器将临时挂载放在当前用户的运行时目录，以便工作区沙箱能加载执行器。活动浏览器接续由 Desktop 宿主显式启用，私有目录权限 0700、套接字权限 0600。

以下改动依次加入本地 rc.5。对应草稿都以私有仓库 `0.2.1-alpha.2` 为基线，实机记录取自加入相应修复后的版本。

| 变更 | 本地 rc.5 提交 | 私有仓库 |
| --- | --- | --- |
| 活动浏览器接续 | `dcae520400` | [Desktop PR #1](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/1) |
| PNG 处理 | `0145f89515` | [Desktop PR #2](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/2) |
| 调度库单写入者 | `35ef63b36a` | [Desktop PR #3](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/3) |
| 卸载本地插件时清理原链接 | `c25830c041` | [宿主 PR #4](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/4) |
| 更新插件时解析虚拟存储中的新目录 | `cc10338d8b` | [宿主 PR #5](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/5) |
| 多宿主共享工作区时保留目录、成员和置顶 | `de7056672c` | [宿主 PR #6](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/6) |
| 查看另一端正在执行的会话时保留实际事件和游标 | `f48d010967` | [宿主 PR #7](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/7) |

### 同版 AppImage 复测

2026-12-11，使用上游 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）的 Desktop、私有 Host 和同版 npm 运行时，复用前一次打包的 Electron 壳和锁定的 Linux 运行时。通过 AppDir 与 `appimagetool` 生成 `DeepSeek-Harness-0.2.2-rc.5-linux-x86_64-local.AppImage`。直接执行后，Electron 来自只读 FUSE 挂载，挂载内的 `verifyDesktopRuntime` 核对了全部 31,383 个 Host 文件。协议版本为 4，SHA-256 为 `9a7d634721e060f4ebbbed5801b56553c8aef1f6c2cc45a59206db9f227453a6`。

| 操作 | 已验证的结果 |
| --- | --- |
| Desktop 实际聊天 | 通过 Magpie 调用 `workbuddy/deepseek-v4.1-flash`，收到 `FEDORA_RC5_MAGPIE_731`。Linux computer-use 取证与 V4 日志第 18 号 `assistant/message` 一致。[桌面截图](evidence/fedora-rc5-appimage-reply.png) |
| Desktop 手动建任务 | 在 Automation tasks 手动创建一次性任务 `FEDORA_RC5_TASK_462`，规则页显示北京时间 2026-12-11 23:38，隔离任务库保存同一计划。[桌面任务截图](evidence/fedora-rc5-appimage-schedule.png) |
| Desktop → TUI | 桌面退出并释放 Host 端口后，TUI 用 `session-c1e90e1c-57fb-4da0-ae6e-b30ab6d33155` 恢复对话并显示桌面回复。临时挂载官方调度插件的 TUI 使用 `schedule_view` 读取 `schedule-b2c17578-70d4-43f5-8d5b-02c39bbdaaae`，同一 V4 日志第 33、34 号事件保存工具调用和任务标题。输入 portal 超时后用测试 PTY 提交指令。该 ID 只核对至工具回执。后续独立任务的投递和读回见[调度接续](#独立-tui-连接-desktop-调度)。[TUI 恢复截图](evidence/fedora-rc5-tui-resume.png) |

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
| Desktop 插件页和设置 | 内置清单可展开 `time-context`。Plugins 页显示第三方安装入口，可进入 Shell、Agent loop、Subagent 和 Web search and fetch。前三者的数值覆盖已写回 profile 并在重启后读回。Shell 的 10 秒探针在 `7123 ms` 转后台，随后正常完成。会话 `11d24c0f-33de-4138-a2af-557e69b02d10` 第 23、26 号事件验证 `8192 bytes` 上限触发截断，完整输出文件为 12,001 字节。 |
| TUI 本地偏好和插件清单 | `/settings` 保存简体中文和关闭全屏，重启时取消测试用语言环境变量后读回两项。`/plugin list` 显示该 profile 暂无额外安装项，并列出可启用的实验插件。 |

### 同版插件生命周期与索引

2026-12-12 至 2026-12-13 在 Fedora 44 上使用 Desktop `0.2.2-rc.5` 和社区 TUI `0.20.2`，分别在隔离 profile 操作同一个无依赖测试 bundle。Linux computer-use 捕获实际 Desktop 和 Ptyxis 窗口。通过界面状态、profile 组合、依赖清单、锁文件、独立进程导入和插件写入的加载标记交叉核对。[界面与配置摘录](evidence/rc5-plugin-lifecycle.txt)

| 操作 | Desktop | 社区 TUI |
| --- | --- | --- |
| 安装本地目录 | Plugins → Add plugin 安装后初始停用，点击 `Enable now` 后组合清单加入 bundle 并写入加载标记。 | `/plugin install` 确认后显示 `applied`，同一次安装激活 bundle 并写入加载标记。 |
| 停用与再次启用 | 切换至停用后组件详情显示 `1 total · 1 off`，组合清单移除 bundle，依赖仍在。 | `/plugin disable` 移除组合项并保留依赖，`/plugin enable` 重新加入组合并产生第二条加载标记。 |
| 卸载本地目录 | 原版在 `hoisted` 下仍留下可加载的链接。宿主 PR #4 修复后，两个目录下的同名包先后卸载，原链接均移除，源文件摘要一致。重启后条目消失。 | `/plugin remove` 取消保留依赖、锁文件和链接。确认后返回 `applied`，两版均无法再由独立进程导入。夹具缺少 TUI 声明，界面提示无法判定插件自有数据的残留。 |
| 自定义索引与指定版本 | 启用 Custom plugin indexes，添加回环地址的索引并打开条目详情。从本地 registry 安装 `1.0.0`，索引与安装态在重启后读回。卸载该 registry 安装的插件会移除包路径。删除索引后 Discover 回到空状态。 | 社区基线的 `/plugin market` 返回 `Unknown subcommand`。[实现 PR #5](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/5) 在同版宿主验证了索引管理、查询、版本详情与确认安装。两端从同一索引选 `1.0.0` 后，profile 均写入精确版本并保持停用。[同索引实测](evidence/rc5-market-parity.txt) |
| npm 更新 | 在 Installed 中把运行中的 `1.0.0` 更新至 `2.0.0`，同一进程先释放旧版再加载新版。 | 社区 PR #5 从同一索引选取目标版本，取消后清单一致。确认后 `hoisted` 与修复后的 `isolated` 均在原进程加载新版。 |
| 固定提交安装、更新与回滚 | 回环 HTTPS Git 源更新至 `2.0.0`，详情显示 README 和正在运行的新版。索引把 `1.0.0` 的提交标记为 `3.0.0` 时，宿主拒绝替换并恢复已启用的 `2.0.0`。 | [社区 PR #5](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/5) 提供 `/plugin market update`。原版使用 `isolated` 时会重新加载旧版。宿主 PR #5 修复后，原测试配置、`isolated` 和 `hoisted` 均在同一进程加载新版。错误版本回滚单独在前轮核对。[Git 与 npm 更新实测](evidence/rc5-git-market-parity.txt) |

Discover 由可选的 `@deepseek-ai/dsh-experimental-plugin-market-bundle` 挂载，单独记录验收结果。旧版基础矩阵含 52 项，rc.5 组件清单按发布组合统计 56 项。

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

上述记录为基线。修复版的双端竞答见下节，作业反向停止见 [PR #19](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/19)。

### 独立宿主查看正在作答的问卷

2026-12-13，在 Fedora 44 上用 Linux computer-use 查看两个独立宿主的窗口。Ptyxis 中的社区 TUI 通过 Magpie 的 `workbuddy/deepseek-v4.1-flash` 发起 `ask_user_question`。Desktop 从相同的隔离 `DSH_HOME` 打开会话。以 TUI 的 `session.lock`、V4 记录、Desktop 中的文字和最终恢复结果交叉核对。

| 场景 | 事件与界面 |
| --- | --- |
| 旧包打开活动问卷 | 会话 `36b45744-88c2-4146-b5e8-4e2551cfebae` 的最后一条记录是第 18 号工具调用。TUI 持锁等待，Desktop 却显示 `Task stopped` 并提示进程已退出。原 TUI 仍能提交 `IRIS_554`，第 19 号是工具结果。 |
| 修复包打开活动问卷 | 会话 `283547f9-0039-4507-897a-229053d7ca62` 同样停在第 18 号。Desktop 显示 `Waiting for your action` 和与 TUI 相同的问题，展开后可见工具参数。在持锁的 TUI 选择 `IRIS_554`。第 19、22、24 号分别是工具结果、模型回复和 `completed`。Desktop 在刷新前仍显示等待，刷新后能读到答案和回复。 |
| 写入进程确实退出 | 隔离会话 `f6559c18-7548-46a4-8712-9ce5b55999ec` 在第 18 号调用后强制结束 TUI。Desktop 恢复会话时依次记录第 19 号工具结果、第 20 号步骤结束、第 21 号 `interrupted`，并显示 `Task stopped`。 |

[宿主 PR #7](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/7) 让订阅首帧、历史页和投影使用同一段已存事件。此前，读取端会在内存中给未结束的轮次补一条中断记录，占用写入者下一个序号。修复后由取得写入权的 Agent 负责中断恢复，独立的检索仍可在内存中补全记录。查询、索引、会话控制器和恢复回归在私有分支通过 49 个文件、1,176 项，在 rc.5 通过 58 个文件、1,360 项。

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
| 无写入者的损坏对照 | 在另一隔离 `DSH_HOME` 把副本首个帧的 magic 替换为无效值，原日志通过 `zstd -t`。同版 `--resume` 对副本以状态 1 退出，原始原因是 `corrupt Zstandard session log: invalid frame magic at byte 0`。已有菜单条目的复测见下节。 |

### 占用与损坏日志复测

2026-12-12 在 Desktop `0.2.2-rc.5` 的只读会话 `session-268cf3a5-8cd7-4430-8415-a2108fdd677d` 请求创建一个空标记文件。真实模型经 Magpie 使用 `workbuddy/deepseek-v4.1-flash`。[修复 PR #45](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/45)

| 场景 | 结果 |
| --- | --- |
| 等待审批 | 中英文 `--resume` 及 `/resume` 均显示占用和重试提示。56 列启动帧保留完整 ID，长标题不再挤掉菜单提示。持久化会话数为 10，目标日志 SHA-256 始终为 `e5413e17d3795f2c01d34c8535be5b20e4f1c6505c4c8086a650d99f2665e1c4`。桌面审批仍待决。 |
| 释放和重试 | Desktop 点击 Reject。第 24、25 号事件记录同一审批的请求与拒绝，标记文件不存在。退出 Desktop 后在原菜单条目按 Enter，读到 `SANDBOX_ESCALATION_REJECTED`。第 44 号助手消息为 `QA-RESUMED-771`。TUI 再次启动及 Desktop 重开均可读回。 |
| 真正的损坏 | 仅修改隔离副本的首帧。启动路径和列表加载后才损坏的菜单条目都保留 `invalid frame magic at byte 0`。在启动前已损坏的文件会被会话列表过滤。 |
| 兼容线 | `0.2.1-rc.2` 用两个独立 HOME 的 TUI 打开同一份隔离副本。持有期间直接启动返回 1，交互入口显示原 ID，释放后可重新读回两条标记。 |

### 同版技能与输入引用

2026-12-12 在 Fedora 44 使用 Desktop 和 DSH 运行时 `0.2.2-rc.5`、社区 TUI `0.20.2`。隔离工作区包含 `.agents/skills/parity-rune/SKILL.md` 和 `parity-reference.txt`，模型为 Magpie 路由的 `workbuddy/deepseek-v4.1-flash`。Linux computer-use 操作 Desktop 并观察真实 Ptyxis 窗口。Desktop 文本由本机调试接口输入，终端由测试 PTY 输入。

| 操作 | 实测结果 |
| --- | --- |
| 界面发现与调用项目技能 | TUI `/skills` 显示 `/parity-rune` 和 `project` 来源，选择只把技能插入草稿。输入 `TUI_ARG_462` 并发送后，模型返回 `PARITY_SKILL_BODY_731 TUI_ARG_462`。Desktop 恢复源会话，输入 `/par` 能筛出同一技能，点击插入后带 `DESKTOP_ARG_584` 提交。V4 第 15、35 号事件均含同一技能正文，第 21、38 号回复分别保留两端参数。 |
| Desktop 文件及会话补全 | 在新会话输入 `@Parity` 同时看到 `Files & folders` 中的 `parity-reference.txt` 和 `Sessions` 中的 `Parity Skill Source`。从菜单插入两项后提交，目标会话 V4 第 11 号事件将源 ID `077995c1-43b7-4f8a-8249-845733ace828` 保存为 `session-reference`，截取至源事件 40。模型读到文件标记 `PARITY_REFERENCE_FILE_593`，并从引用快照取出 `DESKTOP_ARG_584`。 |
| TUI 回读与默认候选 | 同 ID 恢复 Desktop 的目标会话能回读模型结果与文件工具记录。输入同样的 `@Parity` 时，默认社区 profile 只显示三个文件或目录候选，没有 `Parity Skill Source` 会话项。[会话候选跟踪 #6](https://github.com/zhangyang-crazy-one/dsh-tui-community/issues/6) |
| TUI 宿主服务对照 | 仅在测试用 TUI profile 挂载 Desktop 使用的 `dsh-session-reference`。在另一条新会话直接输入宿主生成的 `@[label](dsh-session:…)` 引用后，V4 第 9 号事件记录相同源 ID 与同一截取序号，模型第 18 号事件返回 `DESKTOP_ARG_584`。会话候选和插入入口见 [PR #7](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/7)。 |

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
| 社区 TUI `0.2.2-rc.5`，临时 patch 挂载官方 `dsh-schedule` | 该版本只需补宿主调度服务，已有标准 preset 即暴露 `schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`。创建需要 `rrule` 与 `target`。使用一次性 RRULE 创建成功，随后列表可读到同一任务。基线版社区 profile 缺少调度管理。修复后可在面板操作或连接 Desktop。 |
| Desktop `0.2.1-rc.2` 读取 `0.2.2-rc.5` 写入的任务库 | 显示 `Could not load tasks`，任务文件哈希一致。旧版模型工具使用 `schedule_update`、`schedule_delete`，两端的任务存储不应混用。[旧版 Desktop 实际错误](evidence/desktop-old-schedule-store.png) |
| 同版 Web GUI `0.2.2-rc.5` 与挂载官方调度的 TUI | TUI 创建 → Web GUI 查到相同 ID 并编辑标题和指令 → TUI 用 `schedule_view` 读回新值，按该记录的 `updatedAt` 用 `schedule_edit` 删除。持久化任务库已移除该 ID。每次交接先退出上一宿主。[Web GUI 回读](evidence/web-rc5-schedule-handoff.png) · [任务 ID 与结果](evidence/magpie-primary-handoff.txt) |
| 两个 `0.2.2-rc.5` Host 同时运行 | TUI 创建任务后，持久化目录已存在新任务，已运行的 Web Host 再打开「已开启」仍显示空列表。两份 Desktop 复现了任务覆盖。同一个提醒也会投递两次，修复后的双进程对照见下节。 |

### 两个 Desktop Host 共享任务库

2026-12-11，两份 `0.2.2-rc.5` AppImage 进程使用独立 Electron 数据目录、同一隔离 `DSH_HOME`。两端先打开空任务目录。A 创建 `PARITY_DUAL_A` 后，持久化文件只有 `schedule-0a496050-32bd-4542-bddc-74ea2f89d6d4`，B 仍显示空列表。B 创建 `PARITY_DUAL_B` 后，文件只有 `schedule-78ee6776-b615-4c91-b501-b89d6ff4335a`，A 仍显示已被覆盖的 A 任务。两个写操作均由 GUI 显示成功。上游 JSON 的单文件存储在打开时读取一次，写入时从本 Host 的缓存重新发布整份文件。[Host A](evidence/fedora-rc5-parallel-host-a.png) · [Host B](evidence/fedora-rc5-parallel-host-b.png)

2026-12-13，两个真实 AppImage 使用不同的 `--user-data-dir`，共享同一个隔离任务库。测试插件通过公开的 `ctx.schedule` 创建仅投递一次的 `at` 任务，目标为新会话，本地模型固定回复 `QA-CLOCK-OK`。比对每个宿主的生命周期、任务库与全部目标会话。[调度修复](https://github.com/zhangyang-crazy-one/deepseek-harness/pull/3)

| 场景 | 实测结果 |
| --- | --- |
| 旧包单宿主 | `schedule-8b6eb8cc-bffd-45a3-97d1-83f8ef942074` 产生一条投递和一次回复。 |
| 旧包双宿主 | `schedule-f5a64c47-3a4b-40de-9eac-2a285917e9c2` 到期后产生两份不同会话，各有第 9 号投递和第 15 号回复，磁盘只剩一条回执。 |
| 修复包双宿主 | 第二个宿主载入服务时返回 `unit-in-use`。`schedule-a0d0bf29-26b6-44f2-801f-698456edb600` 仅生成 `session-ca7604b8-34c2-4df7-9785-829b0281b683`。消息 `17cac770-19c3-46ed-94cb-2fc9f3268fe6` 和唯一回执一致，仍是第 9、15 号事件。全部退出后重开，状态为 `ended`，消息数和记录均一致。 |
| 强制结束持锁进程 | 安装包的 JSON 后端使用 0600 的 `schedule.lock`。另一个目录可独立打开。持锁子进程收到 `SIGKILL` 后，接管进程在同一 inode 重新取得锁并读回 `ended`。 |

Linux 和 macOS 的 JSON 后端在读取任务前取得写入权。所有写入端都需要支持此锁。实机覆盖 Linux，其他平台与其他后端仍需自行确认单写入者。两个源码分支分别通过 938 和 978 项存储与调度测试。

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

#### 真实跨日投递与重启

2026-12-13 用[社区 PR #40](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/40) 的 `/schedules` 创建任务 `schedule-596fa35b-b4da-42c6-b7ec-bca1a8d5a85d`，以 `reuse` 投递到同一会话 `session-7f61c091-b574-4cfc-a237-4ab4b2423c01`。任务使用 `America/Noronha`，系统使用北京时间。规则限定两次，跨过当地午夜，相隔 8 分钟。

```text
DTSTART;TZID=America/Noronha:20261212T235210
RRULE:FREQ=DAILY;BYHOUR=0,23;BYMINUTE=0,52;BYSETPOS=1,-1;COUNT=2
```

| 任务当地实际投递时间 | 消息 ID | 同一会话中的 V4 事件 |
| --- | --- | --- |
| 2026-12-12 23:52:10.090 UTC−02 | `487abb6e-4335-4c74-af43-db03f393715d` | 第 9 号投递，第 13 号 `initial`，第 15 号回复 |
| 2026-12-13 00:00:10.119 UTC−02 | `9a402cd3-8912-4462-878d-557d56512905` | 第 23 号投递，第 25 号 `resume`，第 26 号回复 |

第一次投递后正常退出并重启 Desktop。TUI 刷新后仍只有一条回执，下一次为北京时间 10:00:10。第二次到期后状态为 `Ended`，Desktop 的 Records 和 TUI 的 History 各显示两条。两轮均由 Magpie 的 Workbuddy 回复 `NORONHA_WALLCLOCK_731`。相隔 24 小时的每日投递另用受控时钟验证。

第 114、115 号事件记录了 Workbuddy 在独立 TUI 中创建 `QA-OWNER-648` 的调用和结果。任务 `schedule-2ea33681-6745-406a-b483-5b59ff73aeb8` 关联 `f252d7ab-64b2-41b8-97da-4bb58dc8f106`，TUI 显示 2027-12-24 01:00 UTC，Desktop 显示北京时间 09:00。TUI 打开删除确认后，Desktop 暂停任务，旧确认被拒绝。按 `r` 重读为 `Paused`，取消删除后任务仍在，重新确认后两端列表和存储均为空。[Desktop](evidence/desktop-schedule-owner.png) · [TUI](evidence/tui-schedule-owner.png) · [旧确认被拒绝](evidence/tui-schedule-conflict.png)

#### 双向创建与同会话投递

2026-12-13 在最终 AppImage 和独立 TUI 之间使用新建的隔离目录及本地固定回复模型。Linux computer-use 操作 Desktop，表单文本经本机调试接口输入并读回。两条任务共用目标 `session-8596938d-a054-4839-b1c0-1e31f9003d85`，两次立即执行的历史各有一条回执。

| 创建端和任务 ID | 另一端的操作 | 持久化结果 |
| --- | --- | --- |
| Desktop `schedule-94bbf47c-892d-46ee-8af0-612466f39697` | TUI 将 `ORIGINAL-830` 改成 `ONLY-CLOCK-508-EDITED-830`。Desktop 读回新指令，仍为北京时间 2026-12-13 05:37，TUI 保留 `Asia/Shanghai` 和 `COUNT=1`。TUI 按 `x` 确认立即执行。 | 回执 `e1070bde-be57-4837-a033-c4821d7c7155` 匹配第 9 号用户消息，第 15 号回复为 `QA-CLOCK-OK`。 |
| TUI `schedule-3b7a9e58-5300-493b-8d8c-94bc11d2a73e` | TUI 按 `n` 指定上述会话。Desktop 显示 `ONLY-CLOCK-508-REVERSE-831`、原会话名称和北京时间 2027-01-01 09:00。Desktop 选择 `Run now`，TUI 按 `h` 读回记录。 | 回执 `32897eb9-4df9-4111-8dbb-9c6bf5e4e16e` 匹配第 25 号用户消息，第 26 号回复为 `QA-CLOCK-OK`。 |

TUI 取消删除后第二条任务仍可打开。确认删除后两端仅剩第一条。再删第一条，Desktop、TUI 和存储目录均为空，原会话仍保留两条回复。

80 列无头终端另用模拟服务覆盖删除竞态。目标会话已移除时，打开失败的原因和原任务详情同时可见。确认期间另一端删除任务，提交仅使用原 ID 一次。第一次按 `r` 回列表并提示任务已删除，再按 `r` 显示空目录。Linux 套接字检查拒绝权限 0755 的父目录，接受 0700 的父目录，实际监听套接字为 0600。连接不到宿主时返回连接错误。

### 模型工具与改绑

[PR #43](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/43) 在 #40 上复用同一 Desktop 调度服务。Standard 会话 `f252d7ab-64b2-41b8-97da-4bb58dc8f106` 的 V4 第 12 号请求包含四项调度工具。真实模型列出任务、创建 `schedule-c68aec93-0652-46c3-944e-f6bf5ba5d2de`、查看、编辑并删除。Desktop 读到 `QA1221-edited` 和发起会话，最终列表总数为 0。第 83、85 号事件对无效规则和分页参数均返回 `invalid_rule`。

- 将 `schedule-0ebcd62d-fd24-4aaf-80c8-4adff404beec` 改绑到既有的 Pinecone 会话，Desktop 显示相同关联。改为首次新建复用，再次保存后 JSON 字节一致。改为每次新建时保留目录，56 列 inline 同样通过改绑和删除。
- PTC 会话 `a92620a9-775e-4cdd-9422-cf112b866947` 的第 47 号事件从 `run_code` 调用 `tools.schedule_list({})`，第 50 号事件返回零项。Cordis 请求头包含四项调度工具。Minimal 只提供 `bash`、`read_image` 和 `working_directory`。
- 使用实际调度服务、持久化 JSON、受控时钟和模拟目标，连续两个日期各有一条回执，第三次启动后仍为两条。真实模型完成了首日投递。

## 修复分支复核

| 操作 | 已验证 |
| --- | --- |
| 会话与文件引用 | 两端第 9 号事件都引用 `session-98db5b93-82ab-45ab-b7f6-6d9fe73201c4`，快照截至第 20 号事件。TUI 同时附加文本文件，真实模型返回 `PARITY_SESSION_731 PARITY_FILE_846`。Desktop 重启读回。见 [#7](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/7)。 |
| Workflow 回看 | 以确定性失败夹具校验子会话，56 列全屏与 58 列 inline 均读到输入和错误，成功成员保留输入及回复。见 [#13](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/13)。 |
| 敏感字段显示 | 使用两段合成 URI 密码和本地模型，Desktop 与 TUI 默认遮挡、独立显示及再次隐藏。56 列全屏和 inline 实测，队列预览保持遮挡，V4 用户消息保留原文。见 [#15](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/15)。 |
| 停止与归档 | TUI 停止 Web 启动的作业，Web 读回 `SIGTERM`。另一会话停止后台作业后，第 140 号事件为 `killed`。前台活动第 154 号事件为 `aborted`，归档后创建新会话，Desktop 取消归档后读回原 ID。见 [#19](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/19) 和 [#25](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/25)。 |
| Minimal 压缩 | `5f135a41-a3fa-4472-aadb-2a12b0a11743` 的短上下文因摘要更长被拒绝。补长后第 28、29、31 号事件为同一次压缩的开始、摘要与结束。重开后显示折叠摘要，模型回忆出 `pinecone, PC-8723`。见 [#36](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/36)。 |
| 主题 | 在 `/theme` 选择 light，读取隔离偏好文件，重启后在 Ptyxis 核对选中项并切回 dark。 |

### 归档时停止子代理和任务

在同一份独立 TUI profile 中启用官方调度服务，使用真实 Workbuddy 父会话 `f252d7ab-64b2-41b8-97da-4bb58dc8f106`。`/resume` 的 `Ctrl+D` 确认页同时列出运行中的子代理和定时任务，取消确认后任务仍在。[实际确认页](evidence/tui-archive-active.png) · [PR #55](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/55)

- 修复前，子代理 `30927df9-9792-4f94-a67d-44faf538fb3d` 的第 21 号事件由父代理取消。41 毫秒后父会话收到结束通知，第 155 号事件来源为 `subagent-settled`，第 156 号事件又生成了一次模型回复。界面停在已归档的会话。
- 修复后，子代理 `2e3ccb82-b380-41e1-bcab-0c65dd6111da` 第 21 号事件同样由父代理取消。`QA-ARCHIVE-829` 从存储移除，子进程退出。父会话第 190 至 192 号事件以 `blocked` 结束，期间没有 `step/start` 或助手回复，TUI 自动打开新会话。
- 最终 AppImage 在 `Archived only` 中读到原会话。用 Desktop 取消归档，再从 TUI 恢复原 ID。第 200 号回复为 `QA-RESTORED-829`，第 202 号事件为 `completed`。

### 组合实测

2026-12-13 先组合 27 个社区代码 PR，加入账号通知后按 28 个远端分支的提交重新组合并处理冲突。各 PR 仍是独立草稿，以下测试使用本地临时副本。实机交互在各功能加入后分阶段进行。

| 功能 | 参与验证的改动 |
| --- | --- |
| 自动化任务 | [#3 任务面板](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/3)、[#40 连接 Desktop](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/40)、[#43 模型工具和投递目标](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/43) |
| 会话管理 | [#17 识别归档](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/17)、[#23 归档空闲会话](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/23)、[#25 停止活动并归档](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/25)、[#45 占用与重试](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/45)、[#55 归档后拦截子代理唤醒](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/55) |
| 消息与文件 | [#7 会话引用](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/7)、[#10 消息反馈](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/10)、[#15 敏感字段遮挡](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/15)、[#32 文件快照](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/32)、[#48 按轮查看改动](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/48)、[#53 导出 ZIP](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/53) |
| 协作与决策 | [#13 工作流成员](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/13)、[#19 后台作业](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/19)、[#21 窄屏计划评审](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/21)、[#30 共享待决请求](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/30) |
| 桌面集成 | [#11 外部应用](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/11)、[#34 活动终端](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/34)、[#41 活动浏览器](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/41)、[#49 Linux 剪贴板退出](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/49) |
| 插件与设置 | [#5 索引安装与版本管理](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/5)、[#28 新会话快捷键](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/28)、[#36 内置预设](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/36)、[#38 日志上传设置](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/38)、[#52 会话 Cordis 插件](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/52) |
| 账号 | [#57 从通知和鲸鱼券打开资料与余额](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/57) |

28 个分支在 `src/`、`scripts/` 和 `bin/` 中共同涉及 134 个文件，组合版的变更路径与其并集一致。其中 93 个仅在一个分支上变更的文件与各自分支逐个比对一致。

最终组合版通过 `compile:src`、59 项会话列表快照检查、107 项构建检查、245 项 `channel-ui`、82 项 `session-workspace` 和 `smoke`。账号通知的 12 个无头场景、通知状态检查和 22 个指南文件校验也通过。`verify:package` 核对 2,825 个文件和 45 个入口。打包器报告 `effort.changed` 的重复 `case`，在基线 `src/channel/projection.ts` 第 1432、1613 行也能查到。`channel-ui` 使用 `FORCE_HYPERLINK=0` 和模拟 SSH 环境。早期 `session-workspace` 运行时模拟 SSH 触发了本机打开应用的限制，移除 `SSH_CONNECTION` 后重跑整组通过。

以下交互使用 `0.2.2-rc.5` Host 和 Magpie 的 `workbuddy/deepseek-v4.1-flash`，父会话为 `2ef2d1cb-e9d1-40d7-b733-1d42d08fc198`。

- 两个子会话 `cdd70ac6-6e47-4bcd-8b7f-5b1624ee1038` 和 `7525e399-6196-484c-8836-c6bb9597eba8` 开始时间相差 17 ms，执行重叠 1,825 ms。TUI 的 `Ctrl+A` 可查看成员输入和回复。`/team on` 后显示两个成员，Desktop 的 `2 subagents` 菜单读到 `mint-17` 和 `plum-29`。
- 第 55、56 号事件发起两次读取，第 57、58 号事件返回结果。第 62、64 号事件分别编辑 `qa-mint.txt` 和 `qa-plum.txt`，实际文件从 v1 变成 v2。TUI 逐卡显示增删，Desktop 展开该轮 `Edited files` 后两份文件均显示 `+1 -1`。
- 第 77 号事件调用 `web_fetch`，第 78 号事件收到 HTTP 200。两个界面均读到 `QA-WEB-771 Example Domain`。
- 团队任务 `QA-TASK-119` 的 `task-1` 从 `pending`、`in_progress` 到 `completed`，修订从 1 到 3。第 232、233 号事件向测试成员发消息，后续读到 `QA-MINT-PONG-419`。第 288 至 301 号事件派生并等待 `aqua-711`，Desktop 可见三名成员。
- 第 138 至 180 号事件完成目录、搜索、写入、回读和交付，`qa-proof.txt` 为 13 字节。第 192 至 215 号事件将后台作业从 `running` 停到 `killed`。第 253 至 276 号事件将目标从 `active` 改到 `complete`。第 310 至 313 号事件的工作流返回 42。第 326、327 号事件记录问卷选择 `Ochre`。

### 账号通知与资料、余额

2026-12-13 单独验证第 28 个代码分支 [PR #57](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/57)，提交 `da6860ce9f51244c7031617a0685999b52fa6c28`。Desktop AppImage 和 TUI 均使用 DSH `0.2.2-rc.5` 的账号服务以及同一份隔离存储。账号、授权、通知和余额接口连接本机回环测试平台，浏览器回调使用本地测试地址。表内金额均为合成数据。

| 操作 | 实测结果 |
| --- | --- |
| TUI 登录并打开通知 | `/auth login deepseek-account` 完成授权交换。Linux computer-use 在 Ptyxis 点击 `View balance`，按 `Esc` 返回同一通知，再按 `A` 查看。第一次展示后收到两条 `cta_clicked`，最后主动关闭才收到 `dismissed`。[通知](evidence/tui-account-notice.png) · [详情](evidence/tui-account-details.png) |
| Desktop 读取同一账号 | 通过通知打开 Settings 的 Account 页，读到 `QA Orchid`、掩码联系方式、充值余额 `$12.34` 和赠送余额 `¥4.20`。关闭设置后还可操作原通知，点击 `Got it` 后通知消失。[通知](evidence/desktop-account-notice.png) · [账号页](evidence/desktop-account-details.png) |
| Desktop 退出并重登，TUI 接回 | Desktop 退出后回到欢迎界面，重新登录收到平台通知。46×24 中文终端在全屏和 inline 都能查看 `USD 12.34`、`CNY 4.20`。执行 `/auth logout deepseek-account` 后，`/auth status` 确认账号已退出。[窄屏终端](evidence/tui-account-inline.png) |

服务端共记录两次授权交换、两次退出。14 条通知事件均只携带 `notification_id` 和 `type`，其中 5 条展示、5 条点击和 4 条关闭。Desktop 重新登录后展示的通知随进程退出，未上报关闭。

基线 `Chat` 在新增的 4 个账号操作场景中无法打开详情或缺少操作入口。修复后 12 个无头场景通过，覆盖通知与鲸鱼券、36 和 80 列、同 ID 换账号、延迟响应及资料读取失败。该分支另通过 107 项构建检查、79 项 `session-workspace`、240 项 `channel-ui`、打包入口和 `smoke`。

28 个分支组合后用独立的回环平台复测 `QA 2857`。GNOME 远程输入请求超时，改用专用 PTY 发送按键，Linux computer-use 读取 Ptyxis 窗口并通过 AT-SPI 操作 Desktop。中文 TUI 在 80×23 全屏按 `A` 查看余额，按 `Enter` 返回，按 `Esc` 关闭。随后 `/cordis` 显示空列表，`Shift+↑` 正确选中该行。英文 Desktop 通过 `View balance` 显示同一个账号和两项相同金额。两端分别为同一通知 ID 生成 `displayed`、`cta_clicked`、`dismissed` 各一条，共 6 条，均只带 `notification_id` 和 `type`。TUI 退出账号后 `/auth status` 显示已登出。

### Workbuddy 工具回执

12 月 13 日按 V4 的 `request/context` 筛出 17 份仅使用 `magpie-local/workbuddy/deepseek-v4.1-flash` 的会话。合并 `request/header` 中的工具名，得到 40 项。逐项按 `callId` 和 `toolCallId` 配对并检查结果内容，39 项有成功回执，`read_image` 有错误回执。12 月 14 日补入同一路由上的 Desktop 成功读图回执后，表中 40 种工具各有一条成功样本，涉及 8 个会话 ID。抽取样本时排除了继承父会话历史的重复记录。[工具名、预设、会话 ID、事件序号和结果](evidence/workbuddy-tools.tsv)

- `11d24c0f-33de-4138-a2af-557e69b02d10` 第 18、19 号事件由真实模型调用 `web_search`。本地固定搜索服务返回 `QA-LOCAL-INDEX-927`。第 23、26 号事件的 Bash 输出超过 8,192 字节，完整文件为 12,001 字节。第 29 号回复在两端一致。
- `486c048d-2d52-4044-96ec-f5b6257e1604` 第 45、46 号事件载入工作区技能，读到 `QA-SKILL-BODY-382`，第 65、66 号事件查询本地测试元数据提供者，读到 `QA-INSPECT-READ-537`。
- Desktop 和独立 TUI 分别在测试会话中将同一 Cordis 插件从就绪改为运行、停止并移除。TUI 的 `/cordis` 取消移除保留停止状态，确认后清单为空。含客户端代码的插件由 GUI 启动。截图背景保留了早期未注册搜索服务时的回复。[Desktop](evidence/desktop-cordis-running.png) · [TUI](evidence/tui-cordis-running.png) · [PR #52](https://github.com/zhangyang-crazy-one/dsh-tui-community/pull/52)

### 并行工具、子代理深度和搜索服务

2026-12-13 复用并发登记时的 Alpha 和 Beta 会话。两端均通过 Magpie 调用 `workbuddy/deepseek-v4.1-flash`，验证时以 V4 调用与结果的先后顺序计数。

| 设置或操作 | 实测结果 |
| --- | --- |
| 同一步读三个文件 | Alpha 的 `maxParallelToolCalls=1`，第 44 至 49 号事件依次调用、返回，峰值 1。Beta 使用默认设置，第 34 至 36 号事件发出三次调用，第 37 至 39 号事件才开始返回，峰值 3。请求遇到 HTTP 429 后自动重试，两边均回传三个正确标记，Desktop 可读回。 |
| 子代理 `maxDepth=1` | Workbuddy 子会话 `1a97488a-b528-4bc0-ad20-0a757a8f673a` 深度为 1，第 9 号事件显示 `remaining levels 0`，第 15 号回复为 `CHILD_DEPTH_LIMIT_417`，没有工具调用。 |
| 子代理 `maxDepth=0` | 用本地固定模型强制请求一次委派。会话 `e27d13f5-dd54-4ffa-aa1b-f487fbbd2528` 第 17、18 号事件记录真实执行器返回 `subagent depth 1 exceeds maxDepth 0`。TUI 与 Desktop 都可查看错误。 |
| 外部搜索 | 测试插件通过 `ctx.web.registerSearchProvider` 接入 Wikipedia OpenSearch。Alpha 第 31、32 号事件记录 `web_search` 查询 `Fedora Linux`，HTTP 200，返回三个结果。模型列出前两个地址，Desktop 读到相同回复。 |

### Desktop 命令菜单与 TUI 欢迎页

在安装的 rc.5 上逐项操作 Desktop `/` 菜单的八个命令。File 打开文件选择器后取消，Goal 和 Plan 预填指令，Feedback 打开弹窗后关闭。Permission 列出三种权限并选中 `Workspace Write`，Model 显示 Workbuddy。依次选择 `dsh-doc`、`office`、`office-docx`、`office-pptx`、`office-xlsx`，分别核对输入框预填后清空。

Export 下载 33,344 字节的 ZIP，CRC 校验通过，主会话和子会话的 `session.v4.jsonl` 分别匹配原 ID。Compact 在 Beta 压缩 12 条历史，约 1,012 个 token。第 46、47、48、50、51 号事件依次记录命令、开始、摘要、结束和命令完成。

通过 Linux computer-use 观察真实 Ptyxis 窗口。138×45 的 TUI 欢迎页有像素鲸鱼、`DEEPSEEK HARNESS` 和快捷提示。80×23 与 132×31 的窗口显示大字标题，隐藏鲸鱼，输入框可用。Desktop 首页点击空白处能触发鲸鱼点阵。`local` 和 `official` profile 的品牌插槽与销毁由 3 个文件中的 27 项组件测试覆盖，官方签名构建未单独实测。

### 尚未实测的外部操作

官方线上账号的登录、退出和通知未验证，账号交互使用本机模拟平台。[会话反馈与消息评分](#会话反馈与消息评分)验证了本机投递，官方服务接收情况未验证。官方搜索后端未验证。真实跨日投递使用相隔 8 分钟的两次计划，原先每天同一时刻的规则只实测了首日投递。跨宿主的未决请求受会话写入权约束，审批、问卷和计划的竞答记录来自共享宿主。

## 复核方式

新建临时 HOME 和 DSH_HOME，仅在测试 profile 链接本机已安装包。先开 `dsh --profile dsh-tui`，按 Esc 跳过首次设定，在窄窗运行 `/panel`，再设 130 列复试。另以 `dsh --profile web --host 127.0.0.1 --port 0 --no-open` 进本地 GUI，关闭首次使用对话框，点 Automation tasks。截图均取自应用界面。复测任务生命周期时使用确定性模型、相同工作区和相同 DSH_HOME；记录 session ID、task ID、工具清单和两端实际状态，退出写入方再打开另一端。
