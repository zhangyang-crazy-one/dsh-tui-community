<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="docs/README.md">文档索引</a> · <a href="https://github.com/ccch1mneyyy/dsh-TUI/releases">下载安装</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-zh-dark.webp">
    <img src="docs/assets/readme/hero-zh-light.webp" alt="dsh-TUI：让 DeepSeek Harness 在终端里更好用" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@deepseek-harness-tui/dsh-tui"><img alt="npm" src="https://img.shields.io/npm/v/@deepseek-harness-tui/dsh-tui?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <a href="https://github.com/ccch1mneyyy/dsh-TUI/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ccch1mneyyy/dsh-TUI/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-4b6fff?style=flat-square&labelColor=263146"></a>
  <a href="https://github.com/ccch1mneyyy/dsh-TUI/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/ccch1mneyyy/dsh-TUI?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <a href="https://www.npmjs.com/package/@deepseek-harness-tui/dsh-tui"><img alt="npm downloads" src="https://img.shields.io/npm/dm/@deepseek-harness-tui/dsh-tui?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <img alt="官方收录" src="https://img.shields.io/badge/DeepSeek%20Harness%20官方公众号-收录-4b6fff?style=flat-square&labelColor=263146">
</p>

## 快速开始

- **Windows 一键安装（x64）**：从 [Releases](https://github.com/ccch1mneyyy/dsh-TUI/releases) 下载 `dsh-tui-setup-win-x64.exe` 双击运行——免管理员、全离线，内置 Node 与 DSH。
- **命令行安装**（当前 DSH 需 Node `^24.22.3 || >=26.13.1`，pnpm ≥10）：

```sh
npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui
dsh-tui   # 或短别名 dst
```

启动后通过 `/auth`、`/provider` 登录账号（或配置 `DEEPSEEK_API_KEY`），有更新时输入 `/update` 一键对齐整套版本。详见 [安装与快速开始](docs/getting-started.md)。

DeepSeek 通知带有账号操作时，按 `A` 或点击该操作可查看账号资料和余额。按 `Esc` 返回通知，再按一次关闭通知。

> **Windows 安全提示**：Windows 默认 profile 策略为 `danger-full-access` 且免审批，操作敏感凭证或不可信仓库前请先收紧权限。详见 [权限与安全边界](docs/architecture.md#权限与安全边界)。

<br>

<h3 align="center">分屏工作台、分栏 Diff 与 Agent Teams</h3>

<p align="center">流式思考、双栏代码对比、<code>Ctrl+B</code> 可调宽侧栏（9 个内置面板，开启 DSH timeline 插件后另有任务时间线）、时间轴跳转、分段上下文条与实时 TPS 仪表，全部原生渲染在终端里。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-workspace-zh-dark.webp">
    <img src="docs/assets/readme/f-workspace-zh-light.webp" alt="dsh-TUI 实机渲染分屏工作台：像素鲸鱼、流式思考、分栏 Diff、Agent Team 侧栏与状态栏" width="100%">
  </picture>
</p>

<br>

<h3 align="center">一套终端界面，连接多种编程内核</h3>

<p align="center"><code>/kernel</code> 随时切换 <strong>DSH</strong>、<strong>Claude</strong> 与 <strong>Codex</strong>，自带专属品牌主题与像素陪伴；<code>dsh-tui migrate</code> 只读无损导入多代理历史会话。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-kernels-zh-dark.webp">
    <img src="docs/assets/readme/f-kernels-zh-light.webp" alt="dsh-TUI 三大内核实机渲染：DeepSeek 雾蓝、Claude 陶土橙、Codex 薰衣草紫与启动落地页" width="100%">
  </picture>
</p>

ACP agent 也共用这套界面：`acp-agy`、`acp-opencode`、`acp-gemini`、`acp-qwen`、`acp-pi`。先安装对应 CLI，再通过 `/kernel` 或 `dsh-tui --backend <id>` 选择；具体功能取决于 agent 声明的能力，Pi 使用社区 `pi-acp` 桥接。见 [ACP 架构与限制](docs/agent-backend-design.md#acp)。

agy 已打开会话中的 `/login` 可列出声明的登录方法，并通过主机凭据库保存 Gemini Key。无界面主机可用 `openAgyAuthentication` 在打开聊天会话前认证。首次 TUI 启动登录、Google 登录链接传往远程设备仍有边界，见 [Antigravity 登录](docs/agent-backend-design.md#antigravity-登录与主机入口)。

<br>

<h3 align="center">两族六套主题：雾蓝与樱</h3>

<p align="center"><code>/theme</code> 打开带实时预览的选择器。两族各有浅色、深色和 16 色 ANSI 回退，<code>auto</code> 跟随终端背景；在 <code>~/.dsh-tui/themes/</code> 放 JSON 文件即可自定义。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-themes-zh-dark.webp">
    <img src="docs/assets/readme/f-themes-zh-light.webp" alt="dsh-TUI 樱族主题示意：后面是 pink-day，前面是 pink-night" width="100%">
  </picture>
</p>

<p align="center">
  <sub>详见：<a href="docs/claude-backend.md">Claude 后端</a> · <a href="docs/codex-backend.md">Codex 原生后端</a> · <a href="docs/migrate.md">会话迁移</a> · <a href="docs/agent-teams-design.md">Agent Teams</a> · <a href="docs/themes.md">主题系统</a></sub>
</p>

<br>

## 常用入口

| 入口 | 作用 |
| --- | --- |
| `dsh-tui` / `dst` · `dst -p "任务"` | 启动 TUI · 无界面自动化 CLI（[自动化 CLI](docs/cli.md)） |
| `dsh-tui update` · `doctor` · `safe` | 一键对齐版本 · 环境体检 · 只读诊断与救援 profile |
| `dsh-tui migrate [agent]` | 只读导入 Claude Code / Codex / OMP / zcode / Grok Build 对话 |
| `dsh-tui browser --session ID [--tab ID]` | 通过手动启用的本机套接字[列出或接续 Desktop 活动浏览器标签](docs/interaction.md#接续-desktop-活动浏览器标签) |
| `/changes` | 按回合查看修改过的文件，选中文件查看差异 |
| `/cordis` | 管理当前会话的动态 Cordis 插件 |
| `/export zip` | 在会话工作区打包 DSH 日志、子会话日志和引用附件 |
| `/model` `/kernel` `/resume` `/team` `/settings` | 模型与推理强度 · 切内核 · 统一会话管理 · Agent Teams · 设置 |
| `/schedules` | 管理当前 DSH 宿主的自动化任务，实时查看任务和投递历史、复核冲突、打开投递会话或从模板起草，也可[将面板和模型工具接入 Desktop](docs/interaction.md#管理-desktop-自动化任务) |
| `@` | 补全工作区路径。DSH 宿主提供会话引用时，也可附上其他会话的快照 |
| `/open-in` | 从宿主检测到的应用中选择一个，打开当前 DSH 会话的工作目录 |
| `/jobs` | 后台作业的实时输出与状态 · 连按两次 `k` 停止 |
| `@path` / `@path#L2-4` | 附加文件快照或指定行。DSH Desktop 打开同一会话后，可在 Trajectory 中查看快照。 |
| `dsh-tui terminal` | 列出或继续使用已启用接续插件的 [Desktop 活动终端](docs/interaction.md#接续-desktop-活动终端) |
| `Ctrl+B` · `Ctrl+O` · `Ctrl+R` · `Esc×2` · `?` | 侧栏面板 · 展开详情 · 项目历史搜索 · 时间回溯 · 全部快捷键 |
| `Shift+↑` · `f` | 选中已完成的助手回复，在 DSH 宿主提供服务时打开消息反馈 |
| `Ctrl+A` → `Transcript` | 在 DSH 后端查看子代理已落盘的输入、回复、工具活动和回合错误 |
| 计划评审中的 `PgUp` / `PgDn` | 翻阅计划正文 |

消息反馈可查看当前评级、提交好评或差评，以及撤销评级。提交时可选分类、填写说明。配有 `@deepseek-ai/dsh-message-feedback` 的 DSH profile 与 Desktop 通过会话日志共享评级。

对整个会话反馈时，在启用 DSH 原生反馈命令及 `sessionFeedback` 服务的环境中输入 `/feedback`。选定或跳过分类后可填写说明，按 `Enter` 提交，按 `Esc` 取消。两种反馈表单都可用 `Ctrl+J` 换行，换行显示为 `↵`。`/feedback 文字` 直接提交。根据宿主的反馈策略，提交反馈可能发送会话日志。

在 DSH 的 `/resume` 中，按 `Ctrl+Y` 或点击筛选，切换未归档、全部和仅归档会话。在归档行按 `Ctrl+U` 或点击**取消归档**，再按 Enter 打开。
在会话列表中按 `Ctrl+D` 可归档选中的会话。宿主发现运行中的工作时，会另请确认是否停止并归档。归档当前会话后会打开新会话，DSH 保留原对话记录。取消归档前，宿主会拦截该会话的新模型请求，包括子代理结束通知触发的请求。

在 `/settings` → `Shortcuts` 设置**新建会话快捷键**，即可从启动页或聊天页执行 `/new`。

TUI 与 Web 使用同一个 DSH 宿主时，两端都可以处理同一条审批、问卷或计划评审。

如果其他 DSH 进程占用会话，请先在原进程处理待审批请求并释放会话，再从 `/resume` 选中原会话，或用原 ID 重试 `dsh-tui --resume <id>`。请保留会话和锁文件。

Linux 下复制选区后可以直接退出 TUI，剪贴板工具会继续提供复制的文本。

完整命令、Mermaid / LaTeX / Kitty 与 Sixel 图像渲染（无图形协议时对话缩略图自动回退为彩色半块字符）、通知与鼠标交互见 [交互与命令](docs/interaction.md) · [使用说明](docs/user-guide.md)。

已发送的提示词和队列预览会遮挡 DSH Desktop 能识别格式的凭据。在全屏模式点击「显示凭据」或「隐藏凭据」。按 `Shift+↑` 进入消息选择并选中该提示词后，可以用 `←`、`→` 选择凭据，再按 `s` 显隐。遮挡只作用于显示文本，会话日志和模型输入保留原文。

## 插件生态

在 TUI 内直接安装与管理扩展（社区目录 [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem)，开发见 [插件速览](docs/plugins.md) 与 [准入与开发指南](tui-profile/docs/plugin-admission-and-development.md)）：

```sh
/plugin install /path/to/repo
/plugin install https://github.com/exam/ple.git
/plugin install @scope/package@1.2.3
```

DSH 提供实验性插件索引 bundle 时，可以启用它并使用与 Desktop 相同的 profile 索引。

```sh
/plugin enable @deepseek-ai/dsh-experimental-plugin-market-bundle
/plugin market add https://example.com/index.json
/plugin market search https://example.com/index.json queue
/plugin market show https://example.com/index.json @scope/package
/plugin market install https://example.com/index.json @scope/package 1.2.3
/plugin market update https://example.com/index.json @scope/package 1.3.0
```

`/plugin market` 列出当前索引和命令。搜索支持分类、标签、排序、分页和刷新。TUI 确认流程按选定版本安装，优先使用索引提供的安装源。安装后默认停用，使用 `/plugin enable <package>` 启用。宿主支持更新时，索引更新会沿用现有启用状态。Git 更新须使用已安装插件的同一仓库和包目录中的提交。

## 文档导航

| 主题 | 文档 |
| --- | --- |
| 上手与环境 | [安装与快速开始](docs/getting-started.md) · [VS Code](docs/vscode.md) · [会话迁移](docs/migrate.md) |
| 使用与定制 | [使用说明](docs/user-guide.md) · [交互与命令](docs/interaction.md) · [配置参考](docs/configuration.md) · [主题系统](docs/themes.md) |
| 多内核与 CLI | [Claude 后端](docs/claude-backend.md) · [Codex 后端](docs/codex-backend.md) · [自动化 CLI](docs/cli.md) |
| 架构与参与 | [架构与限制](docs/architecture.md) · [贡献指南](docs/contributing.md) · [路线图](docs/roadmap.md) · [全量文档索引](docs/README.md) |

## 官方收录

**DeepSeek Harness 官方负责人**推荐的首个社区插件，获官方公众号推文收录、入选 [dshfind](https://dshfind.com/ccch1mneyyy/dsh-TUI) 插件目录，并登上 [GitHub Trending](https://trendshift.io/repositories/146168) 日榜 #7（TypeScript）。

<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle" width="50%">
        <img src="screenshots/wechat-official.png" alt="DeepSeek Harness 官方公众号推文收录 dsh-TUI" width="440">
      </td>
      <td align="center" valign="middle" width="50%">
        <a href="https://dshfind.com/ccch1mneyyy/dsh-TUI"><img src="https://dshfind.com/api/card/ccch1mneyyy/dsh-TUI?lang=zh" alt="dsh-TUI on dshfind" width="380"></a>
        <br><br>
        <a href="https://trendshift.io/repositories/146168" title="GitHub Trending 日榜 #7 · TypeScript"><img alt="Trendshift" src="https://trendshift.io/api/badge/trendshift/repositories/146168/daily?language=TypeScript"></a>
      </td>
    </tr>
  </table>
</div>

## 社区与致谢

- 欢迎加入生态组织 [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem) 与交流群（参与前请阅 [行为准则](CODE_OF_CONDUCT.md)）；周边项目见 [友情链接](docs/links.md)。
- 像素鲸鱼 22 帧手绘原图与闲置动画移植自 [@lhh010](https://github.com/lhh010) 的 **[dsh-ui-whale](https://github.com/lhh010/dsh-ui-whale)**（BSD-3-Clause），感谢作者与灵感 🐋💜

| 微信交流 4 群（7 天更新，失效请走 QQ 群） | QQ 交流群（572549239） |
| :---: | :---: |
| <img src="screenshots/wechat-group.jpg" alt="dsh-TUI 社区交流 4 群微信群二维码" width="170"> | <img src="screenshots/qq-group.png" alt="dsh-TUI 社区交流群 QQ 群二维码" width="170"> |

## 维护团队与贡献者

<table>
  <tbody>
    <tr>
      <td align="center" width="150"><a href="https://github.com/ccch1mneyyy"><img src="https://github.com/ccch1mneyyy.png?size=160" width="84" height="84" alt="ccch1mneyyy"></a><br><a href="https://github.com/ccch1mneyyy"><b>ccch1mneyyy</b></a><br><sub>核心开发与维护</sub></td>
      <td align="center" width="150"><a href="https://github.com/CikeSeven"><img src="https://github.com/CikeSeven.png?size=160" width="84" height="84" alt="CikeSeven"></a><br><a href="https://github.com/CikeSeven"><b>CikeSeven / 柒月</b></a><br><sub>性能与稳定性</sub></td>
      <td align="center" width="150"><a href="https://github.com/T-Auto"><img src="https://github.com/T-Auto.png?size=160" width="84" height="84" alt="T-Auto"></a><br><a href="https://github.com/T-Auto"><b>T-Auto / 风雪</b></a><br><sub>架构与生态适配</sub></td>
      <td align="center" width="150"><a href="https://github.com/AdamPlatin123"><img src="https://github.com/AdamPlatin123.png?size=160" width="84" height="84" alt="AdamPlatin123"></a><br><a href="https://github.com/AdamPlatin123"><b>AdamPlatin123</b></a><br><sub>安全与交互体验</sub></td>
      <td align="center" width="150"><a href="https://github.com/Nagi-ovo"><img src="https://github.com/Nagi-ovo.png?size=160" width="84" height="84" alt="Nagi-ovo"></a><br><a href="https://github.com/Nagi-ovo"><b>Nagi-ovo</b></a><br><sub>测试基建与终端渲染</sub></td>
    </tr>
  </tbody>
</table>

<sub>※ 排名不分先后</sub>

[![Contributors](https://contrib.rocks/image?repo=ccch1mneyyy/dsh-TUI)](https://github.com/ccch1mneyyy/dsh-TUI)

<!-- star-history:start -->
[![Star History](https://raw.githubusercontent.com/ccch1mneyyy/dsh-TUI/bot-star-history/assets/star-history/star-history.png)](https://star-history.com/#ccch1mneyyy/dsh-TUI&Date)
<!-- star-history:end -->

## License

[MIT](LICENSE)
