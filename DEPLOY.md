# agy-powerline & agy-usage 跨机部署安装说明

本仓库（`danbo610/agy-powerline`）基于上游 `wassim-azi/agy-powerline`，新增了以下增强功能：

- **本地 API 费用估算引擎**（移植自 GravityBox 定价表，支持按时间段生效与 >200K 长上下文阶梯价，内置价格表并支持远端同步）
- **修复今日 Token 统计缺失**（直接关联 SQLite `gen_metadata` / `steps` 时间戳）
- **交互式 CLI / TUI 用量统计面板 `agy-usage`**（支持今日 / 近 7 天 / 近 30 天 / 全部、24 小时与按日趋势柱状图、Token / 请求 / 费用切换、CLI + 桌面 App 数据合并去重、浅色/深色终端自适应配色、静态输出与 JSON 输出）

---

## 一、环境要求

- **Node.js >= 22.5**（需要内置 `node:sqlite` 读取 Antigravity 本地 SQLite 对话库；推荐使用最新 LTS 或 Homebrew 安装的 Node.js）
- 已安装 **Antigravity CLI (`agy`)** 或 **Antigravity 2.0 桌面 App**
- 零第三方运行时依赖（安装包仅 ~150 KB，无需 `npm install` 下载任何依赖）

检查 Node 版本：

```bash
node -v
```

---

## 二、安装方式（任选其一）

### 方式 1：使用安装包 `.tgz` 离线 / 跨机安装（推荐）

将构建好的 `agy-powerline-2.0.1.tgz` 拷贝到目标电脑（或直接从 GitHub Releases 下载）：

```bash
# 直接从本地 .tgz 全局安装（会同时注册 agy-powerline 和 agy-usage 两个命令）
npm install -g ./agy-powerline-2.0.1.tgz
```

或者在目标电脑直接通过 GitHub Release URL 一步安装：

```bash
npm install -g https://github.com/danbo610/agy-powerline/releases/download/v2.0.1-danbo.2/agy-powerline-2.0.1.tgz
```

> **提示（不想污染全局 npm 时）**：也可以直接解压后用 Node 运行：
> ```bash
> mkdir -p ~/.local/lib/agy-powerline ~/.local/bin
> tar -xzf agy-powerline-2.0.1.tgz --strip-components=1 -C ~/.local/lib/agy-powerline
> printf '#!/bin/sh\nexec node "%s/.local/lib/agy-powerline/src/index.js" "$@"\n' "$HOME" > ~/.local/bin/agy-powerline
> printf '#!/bin/sh\nexec node "%s/.local/lib/agy-powerline/src/index.js" usage "$@"\n' "$HOME" > ~/.local/bin/agy-usage
> chmod +x ~/.local/bin/agy-powerline ~/.local/bin/agy-usage
> ```
> 确保 `~/.local/bin` 已加入 `PATH`（macOS / Linux 可在 `~/.zshrc` 或 `~/.bashrc` 中加入 `export PATH="$HOME/.local/bin:$PATH"`）。

---

### 方式 2：从 GitHub 源码安装

```bash
git clone https://github.com/danbo610/agy-powerline.git
cd agy-powerline
npm install -g .
```

后续更新只需在源码目录执行：

```bash
git pull
agy-powerline init --yes
```

---

## 三、部署 Antigravity CLI 状态栏

安装完命令后，在目标电脑执行初始化，将状态栏脚本部署到 `~/.agy-powerline/statusline.js` 并自动写入 `~/.gemini/antigravity-cli/settings.json`：

```bash
agy-powerline init --yes
```

验证安装状态：

```bash
agy-powerline doctor
```

### 套用三行紧凑配置（含费用估算、今日/7日/30日统计）

若希望新机器的状态栏样式与本机完全一致，可将以下配置写入 `~/.agy-powerline/statusline.config.json`（深色终端可将 `"theme"` 改为 `"dark-aurora"` 或 `"dark-tokyo"`，浅色终端保持 `"light-paper"`）：

```bash
cat <<'EOF' > ~/.agy-powerline/statusline.config.json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "theme": "light-paper",
  "emojis": true,
  "ascii": false,
  "color": "auto",
  "layout": "lines",
  "language": "zh-CN",
  "meterStyle": "blocks",
  "pacing": true,
  "minimalist": false,
  "rowGap": false,
  "alignment": "left",
  "overflow": "fit",
  "log": true,
  "resetFormat": "countdown",
  "quotaMode": "remaining",
  "hideRemSuffix": true,
  "hide200kWarning": true,
  "zeroFiveHourWhenWeeklyEmpty": false,
  "widgets": [
    { "id": "model" },
    { "id": "plan", "label": "" },
    { "id": "cwd", "label": "" },
    { "id": "git" },
    { "id": "mode", "label": "" },
    { "id": "agentState", "label": "" },
    { "id": "queue", "label": "" },
    { "id": "tasks", "label": "" },
    { "id": "artifacts", "label": "" },
    { "id": "sessionTime", "label": "" },
    { "id": "version", "label": "Agy" },
    { "id": "lineBreak" },
    { "id": "contextPct", "label": "上下文" },
    { "id": "contextTokens", "icon": "", "label": "" },
    { "id": "cacheHit", "label": "缓存" },
    { "id": "fiveHourPct", "label": "5h", "paceDelta": true, "forecast": "countdown" },
    { "id": "fiveHourReset", "label": "" },
    { "id": "weeklyPct", "label": "7d", "paceDelta": true, "forecast": "countdown" },
    { "id": "weeklyReset", "label": "" },
    { "id": "lineBreak" },
    { "id": "cost", "label": "费用", "split": true, "estimate": true },
    { "id": "totalTokens", "label": "本次", "split": true },
    { "id": "tokensToday", "label": "今日", "showCost": true },
    { "id": "tokensWeek", "label": "7日", "showCost": true },
    { "id": "tokensMonth", "label": "30日", "showCost": true }
  ]
}
EOF
```

写完配置后重启一次 `agy` 即可生效。

---

## 四、使用 `agy-usage` 用量统计工具

```bash
# 默认进入交互式 TUI 面板（自动适配浅色/深色主题）
agy-usage

# 静态打印一次并退出（适合脚本或快速查看）
agy-usage today
agy-usage 7d
agy-usage 30d
agy-usage all

# 按费用 / 请求数展示趋势图
agy-usage 7d --by cost
agy-usage 7d --by req

# 仅查看 CLI 或仅查看桌面 App 数据（默认 all 合并去重）
agy-usage 30d --source cli
agy-usage 30d --source app

# 输出结构化 JSON（可用于多机汇总或外部统计）
agy-usage all --json
```

**交互模式快捷键：**

| 按键 | 功能 |
| --- | --- |
| `1` / `2` / `3` / `4` 或 `←` / `→` / `Tab` | 切换周期：`今日` / `近 7 天` / `近 30 天` / `全部` |
| `t` 或 `Space` | 切换趋势图指标：`Token` / `请求` / `费用` |
| `s` | 切换数据来源：`CLI + App` / `仅 CLI` / `仅 App` |
| `r` | 重新扫描本地数据库刷新数据 |
| `q` / `Esc` / `Ctrl+C` | 退出面板 |

---

## 五、同步最新模型定价表（可选）

安装包已内置最新定价表（`2026-12-19-r2`，含 Gemini Helium / Neon / Carbon / Hydrogen / Claude 5.5 等），无需联网即可使用。若后续有新模型发布，可手动同步 GravityBox 远端定价表到 `~/.agy-powerline/.pricing-feed.json`：

```bash
# 通过源码目录或 npm 全局安装目录运行
node "$(npm root -g)/agy-powerline/scripts/sync-pricing.js"
```

---

## 六、关于同一账号在多台电脑登录的统计说明

- **状态栏中的 5h / 7d 额度百分比与重置倒计时**：来自 Google Antigravity 服务端，**同一 Gemini 账号在多台电脑之间实时共享**。
- **`agy-usage` 以及状态栏里的 Token / 请求 / 估算费用统计**：只读取**当前电脑本地**的 SQLite 会话数据库（`~/.gemini/antigravity-cli/conversations/*.db` 和 `~/.gemini/antigravity/conversations/*.db`）。由于 Antigravity 官方未提供跨设备的历史 Token 账单 API，因此**每台电脑默认只能统计本机的消耗**，不会自动汇总另一台电脑的用量。

---

## 七、卸载

```bash
# 移除 Antigravity 状态栏配置与本地安装文件
agy-powerline uninstall --yes --delete

# 卸载全局 CLI 包
npm uninstall -g agy-powerline
```
