# cc-bunline

[English](README.md) | [繁体中文](README.zh-TW.md) | **简体中文**

Bun 专用的 Claude Code 多行状态栏 —— 在终端底部实时显示模型信息、费用统计、Token 用量、速率限制及 Git 状态。

![Bun](https://img.shields.io/badge/runtime-Bun-f472b6) ![License](https://img.shields.io/badge/license-MIT-green)

## 功能特性

在终端底部输出四行 ANSI 状态栏，每一行都均分到同一宽度。标签默认为英文，下面是加上 `--lang zh-CN` 的效果（设置方式见下方“语言”）：

```text
[Opus 5.5 (1M context)]        ≈$17.55        累计 222M        1h 11m  e114a7c3
● 缓存 热 剩 58m / 1h   ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▱  命中 99.7% 读 386.2K · 写 858
上下文 ━━━━━─────── 38.8% 387.6K/1M  5h ━─────── 9% 1h 22m  7d ━━━───── 33% 2d 15h
[cc-bunline]                       🌿 main                       ~1file(+598 -199)
```

1. **会话** —— 模型、本次会话的估算费用（`≈`，按标价估算，并非账单）、累计 Token、运行时长、Session ID
2. **提示缓存** —— 缓存是热是冷、TTL 剩余时间（24 格倒计时条，亮到剩余时间为止），以及主对话上一次请求的命中率与读写 Token。命中率向下取整到一位小数，只有完全没有写入和未缓存时才显示 `100%`。缓存变冷时显示下一次请求要重写多少 Token；命中率低于 50%、且那次请求确实未命中时，附上可能的原因，例如 `1h 超时`（1 小时 TTL 已过期）
3. **用量** —— 上下文，以及 5 小时、7 天、消费上限等额度窗口，各自是一条水位条、百分比和重置倒计时。70% 起变为琥珀色，90% 起变为红色
4. **Git 状态** —— 文件夹、分支、暂存（`+`）与修改（`~`）的文件数和行数，同样均分到整行宽度。过长时文件夹与分支名以 `...` 省略（干净的仓库各占一半，有改动时文件夹 20%、分支 80%），数字永远不省略

终端过窄时，会先去掉次要数字（读写 Token、上下文大小、尚不紧张的额度的重置时间），然后才截断。

累计 Token 不在 Claude Code 传给状态栏的数据中，因此 cc-bunline 会以只读方式从会话的 transcript 文件（主对话与所有子代理）汇总，每个响应只计一次。已读进度保存在临时文件夹的一个小文件中，之后每次只读取新增部分。

![截图](https://raw.githubusercontent.com/zeta987/cc-bunline/main/assets/screenshot-zh.jpg)

## 环境要求

- [Bun](https://bun.sh) >= 1.0.0
- 缓存一行需要 Claude Code 2.1.251 或更高版本（更旧的版本显示 `Cache —`）

## 安装

### 全局安装（推荐）

```bash
bun add -g cc-bunline
```

### 无需安装，直接运行

```bash
bunx cc-bunline
```

### 手动下载

```bash
curl -o ~/.claude/statusline.mts https://raw.githubusercontent.com/zeta987/cc-bunline/main/statusline.mts
```

## 配置方法

编辑 Claude Code 配置文件（`~/.claude/settings.json`），添加如下配置：

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline"
  }
}
```

或使用 `bunx`（无需全局安装）：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bunx cc-bunline"
  }
}
```

若使用手动下载方式：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts"
  }
}
```

### 语言

标签默认为英文。在命令后加上 `--lang zh-CN`（简体中文）或 `--lang zh-TW`（繁体中文），或将环境变量 `CC_BUNLINE_LANG` 设为相同的值：

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline --lang zh-CN"
  }
}
```

### 刷新频率

Claude Code 只在事件发生时重新运行状态栏（新消息、`/compact`、额度重置、缓存过期）。若想让缓存倒计时在空闲时也继续走动，请加上 `refreshInterval`（秒）：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts",
    "refreshInterval": 30
  }
}
```

### 实现原理

Claude Code 通过 stdin 传入 JSON 格式的状态对象，cc-bunline 解析后，将 ANSI 格式化的多行文本输出至 stdout。无需额外配置文件，所有数据均来自 Claude Code 提供的实时 JSON 输入。

## License

[MIT](./LICENSE)
