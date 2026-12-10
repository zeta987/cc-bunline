# cc-bunline

**English** | [正體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md)

A multi-line Claude Code statusline powered by Bun. It renders model information, session costs, token usage, rate limits, and Git status directly in your terminal.

![Bun](https://img.shields.io/badge/runtime-Bun-f472b6) ![License](https://img.shields.io/badge/license-MIT-green)

## Features

Renders four ANSI rows, each spread over the same width:

```text
[Opus 5.5 (1M context)]          ≈$17.55          Tokens 222M          1h 11m  e114a7c3
● Cache warm 58m left / 1h  ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▱  Hit 99.7% read 386.2K · write 858
Context ━━━━━─────── 38.8% 387.6K/1M  5h ━─────── 9% 1h 22m  7d ━━━───── 33% 2d 15h
[cc-bunline]                          🌿 main                          ~1file(+598 -199)
```

1. **Session** — model, the session's estimated cost (`≈`, an estimate at list price, not a bill), the session's total tokens, duration and session ID.
2. **Prompt cache** — warm or cold, the time left of its TTL as a countdown track (24 cells, lit up to the time left), and the hit rate of the main conversation's last request with the tokens read from and written to the cache. The hit rate is rounded down, so it reads `100%` only when nothing was written or left uncached. When the cache is cold it shows how many tokens the next request rewrites; under a 50% hit, when that request was a miss, it names the likely cause, such as `1h TTL expired`.
3. **Levels** — the context window and the 5-hour, 7-day and spend-limit windows, each a bar, a percentage and the time to its reset. Amber from 70%, red from 90%.
4. **Git** — folder, branch, staged (`+`) and modified (`~`) file counts with line changes, spread over the same width. Folder and branch names give way with `...` when the row is too wide (half each in a clean repository, 20% folder / 80% branch in a dirty one); the figures are never cut.

On a narrow terminal the secondary figures (token read/write counts, context size, the reset time of a calm window) are dropped before anything is cut.

The token total is not part of Claude Code's status-line data: cc-bunline reads it, read-only, off the session's transcript files (the main conversation's and every subagent's), counting each response once. It keeps what it has read in a small file in your temp folder, so each run reads only what was appended.

![screenshot](https://raw.githubusercontent.com/zeta987/cc-bunline/main/assets/screenshot-en.jpg)

## Requirements

- [Bun](https://bun.sh) >= 1.0.0
- Claude Code 2.1.251 or later for the prompt-cache row (earlier versions show `Cache —`)

## Installation

### Global Install (Recommended)

```sh
bun add -g cc-bunline
```

### Run Without Installing

```sh
bunx cc-bunline
```

### Manual Download

```sh
curl -o ~/.claude/statusline.mts https://raw.githubusercontent.com/zeta987/cc-bunline/main/statusline.mts
```

## Usage

Add the following to your Claude Code settings file (`~/.claude/settings.json`):

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline"
  }
}
```

Or, to use `bunx` without a global installation:

```json
{
  "statusLine": {
    "type": "command",
    "command": "bunx cc-bunline"
  }
}
```

If you downloaded the file manually:

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts"
  }
}
```

### Language

Labels are in English by default. Add `--lang zh-TW` (Traditional Chinese) or `--lang zh-CN` (Simplified Chinese) to the command, or set `CC_BUNLINE_LANG` to the same value:

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline --lang zh-TW"
  }
}
```

### Refresh

Claude Code re-runs the status line on events (a new message, `/compact`, a rate-limit reset, the cache expiring). To keep the cache countdown moving while the session is idle, add `refreshInterval` (seconds):

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts",
    "refreshInterval": 30
  }
}
```

### How It Works

Claude Code pipes a JSON status object to the command's `stdin`. `cc-bunline` parses it and writes ANSI-formatted lines to `stdout`. No configuration files are needed—everything is driven dynamically by the JSON input from Claude Code.

## License

[MIT](./LICENSE)
