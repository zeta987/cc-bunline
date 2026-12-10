# cc-bunline

[English](README.md) | **正體中文** | [简体中文](README.zh-CN.md)

Bun 專屬的 Claude Code 多行狀態列—在終端機中顯示模型資訊、費用、Token 用量、速率限制和 Git 狀態。

![Bun](https://img.shields.io/badge/runtime-Bun-f472b6) ![License](https://img.shields.io/badge/license-MIT-green)

## 功能展示

輸出四行 ANSI 狀態列，每一行都均分到同一個寬度。標籤預設是英文，下面是加上 `--lang zh-TW` 的樣子（設定方式見下方「語言」）：

```text
[Opus 5.5 (1M context)]        ≈$17.55        累計 222M        1h 11m  e114a7c3
● 快取 暖 剩 58m / 1h   ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▱  命中 99.7% 讀 386.2K · 寫 858
上下文 ━━━━━─────── 38.8% 387.6K/1M  5h ━─────── 9% 1h 22m  7d ━━━───── 33% 2d 15h
[cc-bunline]                       🌿 main                       ~1file(+598 -199)
```

1. **Session**：模型、本次的估算花費（`≈`，用牌價估的金額，不是帳單）、累計 token、持續時間、Session ID。
2. **Prompt cache**：快取是暖是冷、TTL 剩多久（24 格的倒數條，亮到剩餘時間為止），以及主對話上一次請求的命中率與讀寫 token。命中率無條件捨去到小數一位，只有完全沒有寫入與未快取時才會是 `100%`。快取冷了會顯示下一次請求要重寫多少 token；命中率低於 50%、而且那次請求確實是 miss 時，附上可能的原因，例如 `1h 逾時`。
3. **用量**：上下文，以及 5 小時、7 天、花費上限等額度視窗，各自是一條水位條、百分比與重置倒數。70% 起變琥珀色，90% 起變紅色。
4. **Git**：資料夾、分支、暫存（`+`）與修改（`~`）的檔案數和行數，同樣均分到整行寬度。太長時資料夾與分支名稱以 `...` 省略（乾淨的 repo 各一半，有改動時資料夾 20%、分支 80%），數字永遠不省略。

終端機太窄時，會先拿掉次要數字（讀寫 token、上下文大小、還不吃緊的額度的重置時間），之後才截斷。

累計 token 不在 Claude Code 傳給狀態列的資料裡，所以 cc-bunline 會唯讀地從 session 的 transcript 檔（主對話與所有子代理）加總，每個回應只算一次。讀過的進度存在暫存資料夾的一個小檔案，之後每次只讀新增的部分。

![截圖](https://raw.githubusercontent.com/zeta987/cc-bunline/main/assets/screenshot-zh.jpg)

## 系統需求

- [Bun](https://bun.sh) >= 1.0.0
- 快取那一行需要 Claude Code 2.1.251 以上（更舊的版本會顯示 `Cache —`）

## 安裝

### 全域安裝（建議）

```sh
bun add -g cc-bunline
```

### 免安裝直接執行

```sh
bunx cc-bunline
```

### 手動下載

```sh
curl -o ~/.claude/statusline.mts https://raw.githubusercontent.com/zeta987/cc-bunline/main/statusline.mts
```

## 設定方式

在 Claude Code 設定檔（`~/.claude/settings.json`）中加入：

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline"
  }
}
```

或使用 `bunx`（不需全域安裝）：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bunx cc-bunline"
  }
}
```

若使用手動下載方式：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts"
  }
}
```

### 語言

標籤預設是英文。在命令後面加上 `--lang zh-TW`（正體中文）或 `--lang zh-CN`（簡體中文），或把環境變數 `CC_BUNLINE_LANG` 設成同樣的值：

```json
{
  "statusLine": {
    "type": "command",
    "command": "cc-bunline --lang zh-TW"
  }
}
```

### 更新頻率

Claude Code 只在事件發生時重跑狀態列（新訊息、`/compact`、額度重置、快取過期）。想讓快取倒數在閒置時也會動，加上 `refreshInterval`（秒）：

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun ~/.claude/statusline.mts",
    "refreshInterval": 30
  }
}
```

### 運作原理

Claude Code 將 JSON 狀態物件透過 stdin 傳入，cc-bunline 解析後將 ANSI 格式化的多行文字輸出到 stdout。不需要設定檔—所有資料都由 Claude Code 提供的 JSON 輸入驅動。

## 授權條款

[MIT](./LICENSE)
