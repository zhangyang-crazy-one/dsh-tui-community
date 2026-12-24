<p align="center">
  <strong>English</strong> · <a href="README_ZH.md">简体中文</a> · <a href="docs/README.md">Docs</a> · <a href="https://github.com/ccch1mneyyy/dsh-TUI/releases">Releases</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-en-dark.webp">
    <img src="docs/assets/readme/hero-en-light.webp" alt="dsh-TUI: A craft terminal UI for DeepSeek Harness" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@deepseek-harness-tui/dsh-tui"><img alt="npm" src="https://img.shields.io/npm/v/@deepseek-harness-tui/dsh-tui?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <a href="https://github.com/ccch1mneyyy/dsh-TUI/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ccch1mneyyy/dsh-TUI/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-4b6fff?style=flat-square&labelColor=263146"></a>
  <a href="https://github.com/ccch1mneyyy/dsh-TUI/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/ccch1mneyyy/dsh-TUI?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <a href="https://www.npmjs.com/package/@deepseek-harness-tui/dsh-tui"><img alt="npm downloads" src="https://img.shields.io/npm/dm/@deepseek-harness-tui/dsh-tui?style=flat-square&color=4b6fff&labelColor=263146"></a>
</p>

## Quick Start

- **Windows one-click installer (x64)**: download `dsh-tui-setup-win-x64.exe` from [Releases](https://github.com/ccch1mneyyy/dsh-TUI/releases) — per-user, no admin, fully offline, with Node and DSH bundled.
- **CLI install** (Node `^24.22.3 || >=26.13.1` for current DSH, pnpm ≥10):

```sh
npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui
dsh-tui   # or short alias: dst
```

Sign in via `/auth` or `/provider` (or set `DEEPSEEK_API_KEY`), and run `/update` anytime for a one-shot aligned upgrade. Full setup and troubleshooting: [Getting started](docs/getting-started.en.md).

When a DeepSeek notification offers an account action, press `A` or click the action to view your profile and balances. `Esc` returns to the notice. Press `Esc` again to dismiss it.

> **Windows security note**: the default Windows profile runs with `danger-full-access` and `never` approval. Tighten it before launching near sensitive credentials or untrusted repos — see [Permissions and security boundary](docs/architecture.en.md#permissions-and-security-boundary).

<br>

<h3 align="center">Split Workspace, Side-by-Side Diffs &amp; Agent Teams</h3>

<p align="center">Streaming thinking, split diff cards, a resizable <code>Ctrl+B</code> side panel (9 built-in panels, plus a task timeline with the DSH timeline plugin), clickable timeline rail, segmented context bar, and live TPS gauge — rendered natively in your terminal.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-workspace-en-dark.webp">
    <img src="docs/assets/readme/f-workspace-en-light.webp" alt="Real dsh-TUI split workspace render: pixel whale header, streaming thinking, split diff card, Agent Team side panel, and status bar" width="100%">
  </picture>
</p>

<br>

<h3 align="center">One Terminal UI, Multiple Coding Kernels</h3>

<p align="center">Switch seamlessly between <strong>DSH</strong>, <strong>Claude</strong>, and <strong>Codex</strong> via <code>/kernel</code> with native brand themes &amp; companions; import existing histories read-only with <code>dsh-tui migrate</code>.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-kernels-en-dark.webp">
    <img src="docs/assets/readme/f-kernels-en-light.webp" alt="Real dsh-TUI renders across three kernels: DeepSeek Mist Blue, Claude Terracotta, Codex Lavender, and Launchpad" width="100%">
  </picture>
</p>

ACP agents also use the shared UI: `acp-agy`, `acp-opencode`, `acp-gemini`, `acp-qwen`, and `acp-pi`. Install the corresponding CLI first, then choose it with `/kernel` or `dsh-tui --backend <id>`. Available features depend on the agent's advertised capabilities; Pi uses the community `pi-acp` bridge. See [ACP architecture and limits](docs/agent-backend-design.en.md).

For agy, an open session's `/login` offers advertised methods and saves Gemini keys through the host credential store. Headless hosts can authenticate before opening a conversation with `openAgyAuthentication`. First-start TUI login and delivery of Google sign-in links to remote devices still have the limits described in [Antigravity login](docs/agent-backend-design.en.md#antigravity-login-and-the-host-entry).

<br>

<h3 align="center">Two Theme Families: Mist Blue &amp; Sakura Pink</h3>

<p align="center"><code>/theme</code> opens a picker with a live preview. Each family ships a light, a dark, and a 16-color ANSI theme; <code>auto</code> follows your terminal background, and JSON files under <code>~/.dsh-tui/themes/</code> add your own.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-themes-en-dark.webp">
    <img src="docs/assets/readme/f-themes-en-light.webp" alt="The dsh-TUI Sakura Pink family, illustrated: pink-day behind, pink-night in front" width="100%">
  </picture>
</p>

<p align="center">
  <sub>Guides: <a href="docs/claude-backend.en.md">Claude backend</a> · <a href="docs/codex-backend.en.md">Codex backend</a> · <a href="docs/migrate.en.md">Session migration</a> · <a href="docs/agent-teams-design.md">Agent Teams</a> · <a href="docs/themes.en.md">Themes</a></sub>
</p>

<br>

## Quick Reference

| Entry | Purpose |
| --- | --- |
| `dsh-tui` / `dst` · `dst -p "task"` | Launch TUI · headless automation CLI ([Automation CLI](docs/cli.en.md)) |
| `dsh-tui update` · `doctor` · `safe` | One-shot aligned upgrade · pre-flight checks · diagnostics & rescue |
| `dsh-tui migrate [agent]` | Read-only import from Claude Code, Codex, OMP, zcode, or Grok Build |
| `dsh-tui browser --session ID [--tab ID]` | [List or control a live Desktop tab](docs/interaction.en.md#live-desktop-browser-tabs) over an opt-in local socket |
| `/changes` | Review edited files by turn and open their recorded diffs |
| `/cordis` | Manage dynamic Cordis plugins in the current session |
| `/export zip` | Save the DSH log, subagent logs and referenced attachments as a ZIP in the session workspace |
| `/model` `/kernel` `/resume` `/team` `/settings` | Model & effort · switch kernel · session manager · Agent Teams · settings |
| `/schedules` | Follow live tasks and delivery history, review conflicting edits, open delivery sessions, or start from a template on the current DSH host or [connect the panel and model tools to Desktop](docs/interaction.en.md#manage-desktop-automation-tasks) |
| `@` | Complete workspace paths and, when the DSH host provides session references, attach snapshots of earlier sessions |
| `/open-in` | Open this DSH session’s workspace in an application detected by the host |
| `/jobs` | Live job output and status · press `k` twice to stop a job |
| `@path` / `@path#L2-4` | Attach a file snapshot or selected lines. DSH Desktop keeps the snapshot in Trajectory when it opens the session. |
| `dsh-tui terminal` | List or attach to live terminals on an opted-in [Desktop Host](docs/interaction.en.md#continue-a-live-desktop-terminal) |
| `Ctrl+B` · `Ctrl+O` · `Ctrl+R` · `Esc×2` · `?` | Side panel · toggle details · project history search · rewind · all shortcuts |
| `Shift+↑` · `f` | Select a finalized assistant response, then open message feedback when the DSH host provides it |
| `Ctrl+A` → `Transcript` | Open a subagent’s recorded prompts, replies, tool activity and turn errors on the DSH backend |
| `PgUp` / `PgDn` during plan review | Page through the plan |

Message feedback lets you read the current rating, submit a rating with an optional category and note, or remove it. A DSH profile with `@deepseek-ai/dsh-message-feedback` shares ratings with Desktop through the session log.

For feedback about the whole session, use `/feedback` with the DSH feedback command and `sessionFeedback` service enabled. Choose a category or skip it, then press `Enter` to submit an optional note or `Esc` to cancel. In either feedback form, `Ctrl+J` inserts a line break, shown as `↵`. `/feedback <text>` submits directly. Sending feedback may share session logs under the host's feedback policy.

In DSH's `/resume`, press `Ctrl+Y` or click the archive filter to cycle through active, all, and archived sessions. Use `Ctrl+U` or click **Unarchive** on an archived row, then press Enter to open it.
Press `Ctrl+D` in the session list to archive the selected session. If the Host reports running work, a second confirmation stops that work and archives the session. Archiving the current session opens a fresh one. DSH keeps the transcript and blocks new model steps on the archived session until you unarchive it, including steps triggered by subagent completion.

Bind **New session shortcut** under `/settings` → `Shortcuts` to run `/new` from the launchpad or chat.

TUI and Web clients on the same DSH Host can answer shared approvals, questionnaires, and plan reviews.

If another DSH process holds the session, finish any pending approval there and release the session. Then select it again in `/resume` or rerun `dsh-tui --resume <id>` with the same ID. Keep the session and lock files in place.

On Linux, copying a selection allows the TUI to exit while the clipboard utility continues serving the copied text.

Full commands, Mermaid / LaTeX / Kitty & Sixel images (with colored half-block transcript thumbnails when graphics are unavailable), notifications, and mouse controls: [Interaction and commands](docs/interaction.en.md) · [User guide](docs/user-guide.en.md).

Sent prompts and queue previews mask credential formats recognized by DSH Desktop. In fullscreen, click **Show secret** or **Hide secret**. With the prompt selected via `Shift+↑`, use `←` and `→` to choose a value and `s` to toggle it. Masking applies to the displayed text. The session log and model input keep the original.

## Plugin Ecosystem

Install and manage extensions directly inside the TUI (community directory at [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem); guides at [Plugin overview](docs/plugins.en.md) and [Admission & development](tui-profile/docs/plugin-admission-and-development.md)):

```sh
/plugin install /path/to/repo
/plugin install https://github.com/exam/ple.git
/plugin install @scope/package@1.2.3
```

If DSH supplies the experimental plugin index bundle, enable it and use the same profile indexes as Desktop.

```sh
/plugin enable @deepseek-ai/dsh-experimental-plugin-market-bundle
/plugin market add https://example.com/index.json
/plugin market search https://example.com/index.json queue
/plugin market show https://example.com/index.json @scope/package
/plugin market install https://example.com/index.json @scope/package 1.2.3
/plugin market update https://example.com/index.json @scope/package 1.3.0
```

`/plugin market` lists configured indexes and commands. Searches accept category, label, sorting, pagination and refresh options. The TUI confirmation flow installs the selected version disabled and asks the index's registry first. Run `/plugin enable <package>` to activate it. On hosts that support updates, an indexed update carries forward the previous activation setting. Git updates use a commit from the installed copy's repository and package directory.

## Documentation

| Topic | Guides |
| --- | --- |
| Get started | [Getting started](docs/getting-started.en.md) · [VS Code](docs/vscode.en.md) · [Session migration](docs/migrate.en.md) |
| Use & customize | [User guide](docs/user-guide.en.md) · [Keys and commands](docs/interaction.en.md) · [Configuration](docs/configuration.en.md) · [Themes](docs/themes.en.md) |
| Backends & CLI | [Claude backend](docs/claude-backend.en.md) · [Codex backend](docs/codex-backend.en.md) · [Automation CLI](docs/cli.en.md) |
| Internals & contribute | [Architecture](docs/architecture.en.md) · [Contributing](docs/contributing.en.md) · [Roadmap](docs/roadmap.en.md) · [All docs (bilingual)](docs/README.md) |

## Featured & Listed

First community plugin recommended by the **official lead of DeepSeek Harness**, featured on the **official WeChat account**, listed on [dshfind](https://dshfind.com/en/plugins/ccch1mneyyy/dsh-TUI), and ranked **#7 on [GitHub Trending](https://trendshift.io/repositories/146168) daily** (TypeScript).

<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle" width="50%">
        <img src="screenshots/wechat-official.png" alt="dsh-TUI featured by the DeepSeek Harness official WeChat account" width="440">
      </td>
      <td align="center" valign="middle" width="50%">
        <a href="https://dshfind.com/en/plugins/ccch1mneyyy/dsh-TUI"><img src="https://dshfind.com/api/card/ccch1mneyyy/dsh-TUI?lang=en" alt="dsh-TUI on dshfind" width="380"></a>
        <br><br>
        <a href="https://trendshift.io/repositories/146168" title="GitHub Trending Daily #7 · TypeScript"><img alt="Trendshift" src="https://trendshift.io/api/badge/trendshift/repositories/146168/daily?language=TypeScript"></a>
      </td>
    </tr>
  </table>
</div>

## Community & Acknowledgments

- Join [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem) and our Chinese-language chat groups (please read the [Code of Conduct](CODE_OF_CONDUCT.en.md)); companion projects live on [Friends' Links](docs/links.md).
- The pixel whale's 22 hand-drawn frames and idle behaviors are ported from **[dsh-ui-whale](https://github.com/lhh010/dsh-ui-whale)** by [@lhh010](https://github.com/lhh010) (BSD-3-Clause). Thank you for the art and inspiration 🐋💜

| WeChat group 4 (refreshes every ~7 days) | QQ group (572549239) |
| :---: | :---: |
| <img src="screenshots/wechat-group.jpg" alt="dsh-TUI community WeChat group 4 QR code" width="170"> | <img src="screenshots/qq-group.png" alt="dsh-TUI community QQ group QR code" width="170"> |

## Maintainers & Contributors

<table>
  <tbody>
    <tr>
      <td align="center" width="150"><a href="https://github.com/ccch1mneyyy"><img src="https://github.com/ccch1mneyyy.png?size=160" width="84" height="84" alt="ccch1mneyyy"></a><br><a href="https://github.com/ccch1mneyyy"><b>ccch1mneyyy</b></a><br><sub>Core development &amp; maintenance</sub></td>
      <td align="center" width="150"><a href="https://github.com/CikeSeven"><img src="https://github.com/CikeSeven.png?size=160" width="84" height="84" alt="CikeSeven"></a><br><a href="https://github.com/CikeSeven"><b>CikeSeven</b></a><br><sub>Performance &amp; stability</sub></td>
      <td align="center" width="150"><a href="https://github.com/T-Auto"><img src="https://github.com/T-Auto.png?size=160" width="84" height="84" alt="T-Auto"></a><br><a href="https://github.com/T-Auto"><b>T-Auto</b></a><br><sub>Architecture &amp; ecosystem adaptation</sub></td>
      <td align="center" width="150"><a href="https://github.com/AdamPlatin123"><img src="https://github.com/AdamPlatin123.png?size=160" width="84" height="84" alt="AdamPlatin123"></a><br><a href="https://github.com/AdamPlatin123"><b>AdamPlatin123</b></a><br><sub>Security &amp; interaction</sub></td>
      <td align="center" width="150"><a href="https://github.com/Nagi-ovo"><img src="https://github.com/Nagi-ovo.png?size=160" width="84" height="84" alt="Nagi-ovo"></a><br><a href="https://github.com/Nagi-ovo"><b>Nagi-ovo</b></a><br><sub>Test infrastructure &amp; terminal rendering</sub></td>
    </tr>
  </tbody>
</table>

<sub>※ In no particular order</sub>

[![Contributors](https://contrib.rocks/image?repo=ccch1mneyyy/dsh-TUI)](https://github.com/ccch1mneyyy/dsh-TUI)

<!-- star-history:start -->
[![Star History](https://raw.githubusercontent.com/ccch1mneyyy/dsh-TUI/bot-star-history/assets/star-history/star-history.png)](https://star-history.com/#ccch1mneyyy/dsh-TUI&Date)
<!-- star-history:end -->

## License

[MIT](LICENSE)
