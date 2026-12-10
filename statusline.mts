#!/usr/bin/env bun
// Ambient runtime declarations. Bun provides these at runtime; keeping them
// inline (rather than importing from `node:*`) means this file type-checks
// in any IDE without pulling in `@types/node`, matching the original pattern
// the author already used for `Bun.spawnSync` and `process.env`.

interface BunBlob {
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface BunFile extends BunBlob {
  readonly size: number;
  exists(): Promise<boolean>;
  text(): Promise<string>;
  slice(begin: number, end: number): BunBlob;
}

interface BunCryptoHasher {
  update(data: string): BunCryptoHasher;
  digest(encoding: "hex"): string;
}

interface BunGlob {
  scanSync(options: { cwd: string; absolute: boolean; onlyFiles: boolean }): Iterable<string>;
}

declare const Bun: {
  spawnSync(
    cmd: string[],
    opts: { stdout: "pipe"; stderr: "pipe" },
  ): { exitCode: number; stdout: { toString(): string } };
  stdin: { text(): Promise<string> };
  file(path: string): BunFile;
  write(path: string, data: string): Promise<number>;
  CryptoHasher: new (algorithm: "sha1") => BunCryptoHasher;
  Glob: new (pattern: string) => BunGlob;
};

declare global {
  interface ImportMeta {
    // True when this file is the script Bun was asked to run, not a module a test imported.
    main: boolean;
  }
}
declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  stdout: { write(s: string): void };
  stderr: { columns?: number };
  platform: string;
};

/**
 * Claude Code status line, four rows spread over one width (labels in English by default;
 * `--lang zh-TW` or `--lang zh-CN`, or CC_BUNLINE_LANG, switches them to Chinese):
 * Line 0: [Opus 5.5 (1M context)]     ≈$17.55     Tokens 36.2M     71m 14s  e114a7c3
 * Line 1: ● Cache warm 58m left / 1h   ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▱   Hit 99.7% read 386.2K · write 858
 * Line 2: Context ━━━━━──────── 38.7% 387.0K/1M     5h ━─────── 9% 1h 22m     7d ━━━───── 33% 2d 15h
 * Line 3: [Abcdef]          🌿 dasdsaasddasdsaas...          +1file(+3 -1)          ~2files(+2 -2)
 */

interface ContextUsage {
  input_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  output_tokens: number;
}

interface ContextWindow {
  used_percentage: number | null;
  remaining_percentage: number | null;
  context_window_size: number;
  current_usage: ContextUsage | null;
  total_input_tokens: number;
  total_output_tokens: number;
}

interface ModelInfo {
  display_name: string;
  id: string;
}

interface CostInfo {
  total_cost_usd: number;
  total_duration_ms: number;
  total_api_duration_ms: number;
  total_lines_added: number;
  total_lines_removed: number;
}

interface WorkspaceInfo {
  current_dir: string;
  project_dir: string;
}

interface VimInfo {
  mode: string;
}

interface AgentInfo {
  name: string;
}

interface WorktreeInfo {
  name: string;
  path: string;
  branch?: string;
  original_cwd: string;
  original_branch?: string;
}

interface RateLimitWindow {
  used_percentage: number;
  resets_at: number;
}

interface RateLimits {
  five_hour?: RateLimitWindow;
  seven_day?: RateLimitWindow;
  spend_limit?: RateLimitWindow;
}

// The main conversation's prompt cache (Claude Code 2.1.251 or later). Timestamps are
// epoch seconds. Subagents' requests are not in it.
interface PromptCacheInfo {
  warm: boolean;
  caching_observed?: boolean;
  ttl?: "5m" | "1h";
  expires_at?: number | null;
  requests?: number;
  misses?: number;
  hit_ratio?: number | null;
  recache_tokens_if_cold?: number | null;
  last_miss_at?: number | null;
  last_miss_cause?: { causes?: string[] } | null;
}

interface StatusInput {
  cwd: string;
  session_id: string;
  transcript_path: string;
  version: string;
  model: ModelInfo;
  workspace: WorkspaceInfo;
  cost: CostInfo;
  context_window: ContextWindow;
  exceeds_200k_tokens: boolean;
  vim?: VimInfo;
  agent?: AgentInfo;
  worktree?: WorktreeInfo;
  rate_limits?: RateLimits;
  prompt_cache?: PromptCacheInfo;
}

// ── Visual width helpers ─────────────────────────────────────────────────────

// Detect CJK locale to handle East Asian Ambiguous Width characters.
// In CJK terminals (zh/ja/ko), characters like ♥ ♡ ★ render as 2 columns
// instead of the usual 1, because their Unicode East Asian Width is "Ambiguous".
const isCJKContext = /^(zh|ja|ko)/i.test(
  new Intl.DateTimeFormat().resolvedOptions().locale,
);

// East Asian Ambiguous Width ranges that render as 2 columns in CJK terminals.
// Focused on ranges commonly encountered in terminal UIs.
const EA_AMBIGUOUS: ReadonlyArray<[number, number]> = [
  [0x2500, 0x257f], // Box Drawing
  [0x2580, 0x259f], // Block Elements
  [0x25a0, 0x25ff], // Geometric Shapes
  [0x2600, 0x266f], // Miscellaneous Symbols (♠♡♣♥♦♧★☆ etc.)
];

const OSC_SEQUENCE_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const CSI_SEQUENCE_RE = /\x1b\[[0-9;:<=>?]*[@-~]/g;
const SINGLE_ESC_RE = /\x1b[@-_]/g;
const EMOJI_PRESENTATION_RE = /\p{Emoji_Presentation}/u;

const ZERO_WIDTH_RANGES: ReadonlyArray<[number, number]> = [
  [0x0300, 0x036f], // Combining Diacritical Marks
  [0x20d0, 0x20ff], // Combining Marks for Symbols
  [0xfe20, 0xfe2f], // Combining Half Marks
];

const WIDE_CODE_POINT_RANGES: ReadonlyArray<[number, number]> = [
  [0x1100, 0x115f],   // Hangul Jamo
  [0x2329, 0x2329],
  [0x232a, 0x232a],
  [0x2e80, 0x303e],   // CJK Radicals / Kangxi / desc
  [0x3040, 0x33ff],   // Japanese / CJK Symbols
  [0x3400, 0x4dbf],   // CJK Extension A
  [0x4e00, 0xa4cf],   // CJK Unified Ideographs
  [0xa960, 0xa97f],   // Hangul Jamo Extended-A
  [0xac00, 0xd7ff],   // Hangul Syllables + Jamo Ext-B
  [0xf900, 0xfaff],   // CJK Compatibility Ideographs
  [0xfe10, 0xfe19],   // Vertical forms
  [0xfe30, 0xfe6f],   // CJK Compatibility Forms
  [0xff00, 0xff60],   // Fullwidth Latin & punctuation
  [0xffe0, 0xffe6],   // Fullwidth signs
  [0x1b000, 0x1b0ff], // Kana Supplement
  [0x1f004, 0x1f0cf], // Mahjong / playing cards
  [0x1f300, 0x1f9ff], // Misc symbols, emoticons, transport, etc.
  [0x20000, 0x2a6df], // CJK Extension B
  [0x2a700, 0x2ceaf], // CJK Extension C/D/E
  [0x2ceb0, 0x2ebef], // CJK Extension F
  [0x2f800, 0x2fa1f], // CJK Compatibility Ideographs Supplement
];

function isCodePointInRanges(
  cp: number,
  ranges: ReadonlyArray<[number, number]>,
): boolean {
  for (const [start, end] of ranges) {
    if (cp >= start && cp <= end) {
      return true;
    }
  }
  return false;
}

function isZeroWidthCodePoint(cp: number): boolean {
  if (cp === 0x200d || cp === 0xfe0f || cp === 0xfe0e) {
    return true;
  }
  return isCodePointInRanges(cp, ZERO_WIDTH_RANGES);
}

function isWideCodePoint(cp: number): boolean {
  return isCodePointInRanges(cp, WIDE_CODE_POINT_RANGES);
}

/**
 * Strip ANSI escape sequences (CSI, OSC 8 hyperlinks, etc.) from a string so
 * we can measure the actual terminal column width without colour codes.
 *
 * Patterns removed:
 *   • CSI sequences  – ESC [ … final-byte  (colours, bold, etc.)
 *   • OSC sequences  – ESC ] … BEL | ST    (OSC 8 hyperlinks, window title, etc.)
 *   • Single-char Fe – ESC [A-Z\[\\\]^_]   (e.g. ESC M reverse-index)
 */
function stripAnsi(s: string): string {
  return s
    // OSC: ESC ] ... BEL  or  ESC ] ... ESC \  (ST)
    .replace(OSC_SEQUENCE_RE, "")
    // CSI: ESC [ ... final-byte (0x40-0x7E)
    .replace(CSI_SEQUENCE_RE, "")
    // Single-char Fe sequences (ESC followed by 0x40-0x5F)
    .replace(SINGLE_ESC_RE, "");
}

/**
 * Measure the display width of a (potentially ANSI-coloured) string.
 * Wide (CJK / emoji) characters count as 2 columns; narrow chars as 1.
 *
 * Uses Unicode `Emoji_Presentation` property + FE0F variation selector
 * lookahead to handle BMP-range emojis (like 🆔 ⚡ ⏱️) that fall outside
 * the simple 0x1F300-0x1F9FF range. Bun's JavaScriptCore engine has
 * supported `\p{...}/u` since the ES2018 spec.
 *
 * Known limitations (low priority — not used in this status line):
 *   • ZWJ sequences (e.g. 👨‍👩‍👧‍👦) are over-counted as N×2
 *   • Skin tone modifiers (e.g. 👍🏽) are over-counted as 4 instead of 2
 */
function displayWidth(s: string): number {
  const plain = stripAnsi(s);
  const codePoints = [...plain];
  let width = 0;
  for (let i = 0; i < codePoints.length; i++) {
    const ch = codePoints[i]!;
    const cp = ch.codePointAt(0) ?? 0;
    const nextCp = codePoints[i + 1]?.codePointAt(0);

    // Zero-width: combining marks, variation selectors, ZWJ
    if (isZeroWidthCodePoint(cp)) {
      continue;
    }

    // FE0F lookahead: variation selector forces emoji presentation (wide).
    // Handles `⏱` + FE0F = `⏱️` (wide), where `⏱` alone is text-presentation.
    if (nextCp === 0xFE0F) {
      width += 2;
      continue; // FE0F itself will be skipped on next iteration
    }

    // Default emoji presentation – handles 🆔 ⚡ 💰 📝 🕐 📅 🌿 etc.
    if (EMOJI_PRESENTATION_RE.test(ch)) {
      width += 2;
      continue;
    }

    // Wide ranges: CJK, fullwidth punctuation, fullwidth Latin, enclosed CJK,
    // CJK Compatibility, CJK Extension B+, CJK Compatibility Ideographs Supplement.
    // Kept as fallback because these are NOT covered by Emoji_Presentation.
    if (isWideCodePoint(cp)) {
      width += 2;
      continue;
    }

    width += 1;
  }
  return width;
}

/**
 * Right-pad `s` with spaces so its display width equals `targetWidth`.
 * If `s` is already at or beyond `targetWidth`, returns `s` unchanged.
 */
function padToWidth(s: string, targetWidth: number): string {
  const current = displayWidth(s);
  if (current >= targetWidth) return s;
  return s + " ".repeat(targetWidth - current);
}

// One escape sequence at a given position: OSC (links), CSI (colors), or a single-character one.
const ESCAPE_AT_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;:<=>?]*[@-~]|\x1b[@-_]/y;

/**
 * Truncate `text` so its display width fits within `maxWidth`, appending "..."
 * when truncation occurs. Measures width using `displayWidth()` to correctly
 * handle CJK / emoji characters.
 *
 * Escape sequences cost no columns and are never split: a colored line is cut
 * between its visible characters, then closed with a reset and an end of link.
 *
 * Edge cases:
 *   • text that fits → returned whole, however small maxWidth is
 *   • maxWidth ≤ 0  → ""
 *   • maxWidth ≤ 3  → "..." sliced to maxWidth (e.g. maxWidth=2 → "..")
 *   • CJK boundary  → stops before a wide char that would overshoot
 */
export function truncateWithEllipsis(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (displayWidth(text) <= maxWidth) return text;
  if (maxWidth <= 3) return "...".slice(0, maxWidth);

  const target = maxWidth - 3; // reserve 3 columns for "..."
  let result = "";
  let w = 0;
  let hasEscapes = false;
  for (let i = 0; i < text.length; ) {
    ESCAPE_AT_RE.lastIndex = i;
    const escape = ESCAPE_AT_RE.exec(text);
    if (escape) {
      result += escape[0];
      i += escape[0].length;
      hasEscapes = true;
      continue;
    }
    const ch = String.fromCodePoint(text.codePointAt(i) ?? 0x20);
    const cw = displayWidth(ch);
    if (w + cw > target) break;
    result += ch;
    w += cw;
    i += ch.length;
  }
  return hasEscapes ? `${result}\x1b[0m\x1b]8;;\x07...` : `${result}...`;
}

/**
 * Distribute `elements` across `targetWidth` columns by evenly spacing the
 * gaps between them. Each gap gets at least 2 spaces; any remainder from
 * the integer division is distributed left-to-right (one extra space per gap).
 */
function distributeElements(elements: string[], targetWidth: number): string {
  if (elements.length <= 1) return elements[0] ?? "";

  const totalContent = elements.reduce((sum, e) => sum + displayWidth(e), 0);
  const gaps = elements.length - 1;
  const totalSpacing = Math.max(targetWidth - totalContent, gaps * 2);
  const baseGap = Math.floor(totalSpacing / gaps);
  const extra = totalSpacing % gaps;

  const parts: string[] = [];
  for (let i = 0; i < elements.length; i++) {
    parts.push(elements[i]!);
    if (i < gaps) {
      parts.push(" ".repeat(baseGap + (i < extra ? 1 : 0)));
    }
  }
  return parts.join("");
}

// ── ANSI ─────────────────────────────────────────────────────────────────────

class Ansi {
  private static readonly ESC = "\x1b";
  static readonly RESET = "\x1b[0m";

  private static style(code: string, text: string): string {
    return `${Ansi.ESC}[${code}m${text}${Ansi.RESET}`;
  }

  static cyan(text: string): string {
    return Ansi.style("1;36", text);
  }
  static yellow(text: string): string {
    return Ansi.style("33", text);
  }
  static orange(text: string): string {
    return Ansi.style("38;5;208", text);
  }
  static red(text: string): string {
    return Ansi.style("31", text);
  }
  static brightRed(text: string): string {
    return Ansi.style("1;31", text);
  }
  static darkRed(text: string): string {
    return Ansi.style("38;5;88", text);
  }
  static darkGray(text: string): string {
    return Ansi.style("38;5;240", text);
  }
  static green(text: string): string {
    return Ansi.style("32", text);
  }
  static white(text: string): string {
    return Ansi.style("1;37", text);
  }
  static dim(text: string): string {
    return Ansi.style("90", text);
  }
  static blue(text: string): string {
    return Ansi.style("1;34", text);
  }
  static bold(text: string): string {
    return Ansi.style("1", text);
  }
  // A 24-bit color, for the hues the status line shares with the desktop band.
  static rgb(hex: string, text: string): string {
    const n = Number.parseInt(hex.slice(1), 16);
    return Ansi.style(`38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}`, text);
  }
}

// The status line's palette: color marks state, everything at rest stays grey or white.
const Hue = {
  claude: "#e0855f",
  green: "#4cc27a",
  amber: "#e8a93a",
  red: "#ec5f58",
  rest: "#8a8a94",
  faint: "#55525c",
} as const;

type Level = "normal" | "warn" | "bad";

const levelOf = (pct: number): Level => (pct >= 90 ? "bad" : pct >= 70 ? "warn" : "normal");

// A figure in its level's color: white at rest, amber from 70%, red from 90%.
const inLevel = (level: Level, text: string): string =>
  level === "bad" ? Ansi.rgb(Hue.red, text) : level === "warn" ? Ansi.rgb(Hue.amber, text) : Ansi.white(text);

// ── CWD ───────────────────────────────────────────────────────────────────────

class CwdFormatter {
  static shorten(cwd: string): string {
    // Only show the last directory component (basename)
    const parts = cwd.replace(/\\/g, "/").split("/").filter(Boolean);
    return parts[parts.length - 1] ?? cwd;
  }
}

// ── OSC 8 Hyperlink ───────────────────────────────────────────────────────────

/**
 * Wraps text in an OSC 8 terminal hyperlink escape sequence.
 * Format: ESC]8;;<url>BEL<text>ESC]8;;BEL
 */
function hyperlink(url: string, text: string): string {
  // Strip C0 control characters and DEL to prevent OSC 8 injection —
  // a BEL (\x07) in the URL would prematurely terminate the hyperlink.
  const safeUrl = url.replace(/[\x00-\x1f\x7f]/g, "");
  return `\x1b]8;;${safeUrl}\x07${text}\x1b]8;;\x07`;
}

/**
 * Converts a git remote URL (SSH or HTTPS) to a browser-friendly HTTPS URL.
 * e.g. git@github.com:user/repo.git → https://github.com/user/repo
 * Trailing slashes are trimmed so appended paths don't produce double slashes.
 */
function remoteToHttps(remote: string): string {
  // Trim trailing slashes up front so callers appending "/tree/<branch>" etc. stay clean.
  const trimmed = remote.replace(/\/+$/, "");
  // SSH format: git@github.com:user/repo.git
  const sshMatch = trimmed.match(/^git@([^:]+):(.+?)(?:\.git)?$/);
  if (sshMatch) {
    return `https://${sshMatch[1]}/${sshMatch[2]}`;
  }
  // HTTPS format: https://github.com/user/repo.git
  const httpsMatch = trimmed.match(/^(https?:\/\/.+?)(?:\.git)?$/);
  if (httpsMatch) {
    return httpsMatch[1];
  }
  // Unrecognized format — refuse to emit as hyperlink to avoid injecting
  // arbitrary schemes or control characters into OSC 8 sequences.
  return "";
}

// ── Formatters ────────────────────────────────────────────────────────────────

class Formatter {
  static tokens(n: number): string {
    if (n >= 1000) {
      return `${Math.floor(n / 1000)}.${Math.floor((n % 1000) / 100)}k`;
    }
    return String(n);
  }

  static contextSize(n: number): string {
    if (n >= 1_000_000) {
      return `${Math.floor(n / 1_000_000)}M`;
    }
    return `${Math.floor(n / 1_000)}K`;
  }

  // Higher-precision variant for displaying used token count (numerator only).
  // e.g. 53201 → "53.2K", 1234567 → "1.2M", 800 → "800"
  static contextSizePrecise(n: number): string {
    if (n >= 1_000_000) {
      return `${(n / 1_000_000).toFixed(1)}M`;
    }
    if (n >= 1_000) {
      return `${(n / 1_000).toFixed(1)}K`;
    }
    return String(n);
  }

  static duration(ms: number): string {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    // Past an hour the seconds are noise: "4h 3m", not "243m 0s".
    if (min >= 60) {
      return `${Math.floor(min / 60)}h ${min % 60}m`;
    }
    if (min > 0) {
      return `${min}m ${sec}s`;
    }
    return `${sec}s`;
  }

  static cost(usd: number): string {
    return `$${usd.toFixed(2)}`;
  }

  // Format seconds until reset as a human-readable "Xh Ym" or "Ym" string
  static timeUntil(epochSec: number): string {
    const now = Math.floor(Date.now() / 1000);
    const remaining = epochSec - now;
    if (remaining <= 0) return "soon";
    const h = Math.floor(remaining / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    if (h > 0) return `${h}h${m > 0 ? ` ${m}m` : ""}`;
    return `${m}m`;
  }
}

// ── Cache and token figures ───────────────────────────────────────────────────

export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

// A token total to three significant figures: 987000 -> "987K", 36159673 -> "36.2M",
// 1240000000 -> "1.24B". A session runs from thousands of tokens to billions.
export function compactTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 1_000) return String(Math.round(n));
  const units = ["K", "M", "B", "T"];
  let value = n / 1_000;
  let unit = 0;
  // 999.5 would print as "1000": it belongs to the next unit.
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1_000;
    unit++;
  }
  const digits = value < 9.995 ? 2 : value < 99.95 ? 1 : 0;
  return `${value.toFixed(digits)}${units[unit]}`;
}

// How long is left, to the minute: "<1m", "52m", "1h 22m", "31h", "2d 15h".
export function span(ms: number): string {
  if (ms < 60_000) return "<1m";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return hours % 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${Math.floor(hours / 24)}d`;
}

// The share of a request's prompt the cache served, to one decimal and rounded down:
// 99.78% reads "99.7%", and "100%" only when nothing was written or left uncached.
export function hitPercent(u: Usage): { value: number; text: string } {
  const prompt = u.input + u.cacheRead + u.cacheWrite;
  if (prompt <= 0 || u.cacheRead <= 0) return { value: 0, text: "0%" };
  if (u.cacheRead >= prompt) return { value: 100, text: "100%" };
  // Multiply first: (r / p) * 1000 can land a hair under a whole tenth and floor one too low.
  const tenths = Math.floor((u.cacheRead * 1000) / prompt);
  return { value: tenths / 10, text: `${(tenths / 10).toFixed(1)}%` };
}

// ── Labels ────────────────────────────────────────────────────────────────────

export type Lang = "en" | "zh-TW" | "zh-CN";

interface Labels {
  total: string;
  cache: string;
  warm: string;
  cold: string;
  // The words around a time left: "58m left", "剩 58m".
  leftBefore: string;
  leftAfter: string;
  rewrite: string;
  hit: string;
  read: string;
  write: string;
  context: string;
  resetting: string;
  spend: string;
  // The engine's miss causes, short enough for the line.
  causes: Readonly<Record<string, string>>;
}

const LABELS: Readonly<Record<Lang, Labels>> = {
  en: {
    total: "Tokens",
    cache: "Cache",
    warm: "warm",
    cold: "cold",
    leftBefore: "",
    leftAfter: "left",
    rewrite: "rewrite",
    hit: "Hit",
    read: "read",
    write: "write",
    context: "Context",
    resetting: "resetting",
    spend: "Spend",
    causes: {
      ttl_expired_5m: "5m TTL expired",
      ttl_expired_1h: "1h TTL expired",
      system_prompt_changed: "system prompt changed",
      tools_changed: "tools changed",
      model_changed: "model changed",
      fast_mode_changed: "fast mode changed",
      cache_scope_or_ttl_changed: "cache settings changed",
      betas_changed: "betas changed",
      effort_changed: "effort changed",
      thinking_mode_changed: "thinking mode changed",
      thinking_display_changed: "thinking display changed",
      auto_mode_changed: "auto mode changed",
      overage_changed: "overage changed",
      extra_body_changed: "request params changed",
      defer_loading_changed: "deferred loading changed",
      messages_rewritten: "messages rewritten",
      likely_server_side: "likely server-side",
      unknown: "unknown cause",
    },
  },
  "zh-TW": {
    total: "累計",
    cache: "快取",
    warm: "暖",
    cold: "冷",
    leftBefore: "剩",
    leftAfter: "",
    rewrite: "重寫",
    hit: "命中",
    read: "讀",
    write: "寫",
    context: "上下文",
    resetting: "即將重置",
    spend: "花費上限",
    causes: {
      ttl_expired_5m: "5m 逾時",
      ttl_expired_1h: "1h 逾時",
      system_prompt_changed: "系統提示變更",
      tools_changed: "工具變更",
      model_changed: "切換模型",
      fast_mode_changed: "快速模式變更",
      cache_scope_or_ttl_changed: "快取設定變更",
      betas_changed: "測試功能變更",
      effort_changed: "思考強度變更",
      thinking_mode_changed: "思考模式變更",
      thinking_display_changed: "思考顯示變更",
      auto_mode_changed: "自動模式變更",
      overage_changed: "超額設定變更",
      extra_body_changed: "請求參數變更",
      defer_loading_changed: "延遲載入變更",
      messages_rewritten: "對話重寫",
      likely_server_side: "疑為伺服器端",
      unknown: "原因不明",
    },
  },
  "zh-CN": {
    total: "累计",
    cache: "缓存",
    warm: "热",
    cold: "冷",
    leftBefore: "剩",
    leftAfter: "",
    rewrite: "重写",
    hit: "命中",
    read: "读",
    write: "写",
    context: "上下文",
    resetting: "即将重置",
    spend: "消费上限",
    causes: {
      ttl_expired_5m: "5m 超时",
      ttl_expired_1h: "1h 超时",
      system_prompt_changed: "系统提示变更",
      tools_changed: "工具变更",
      model_changed: "切换模型",
      fast_mode_changed: "快速模式变更",
      cache_scope_or_ttl_changed: "缓存设置变更",
      betas_changed: "测试功能变更",
      effort_changed: "思考强度变更",
      thinking_mode_changed: "思考模式变更",
      thinking_display_changed: "思考显示变更",
      auto_mode_changed: "自动模式变更",
      overage_changed: "超额设置变更",
      extra_body_changed: "请求参数变更",
      defer_loading_changed: "延迟加载变更",
      messages_rewritten: "对话重写",
      likely_server_side: "疑为服务器端",
      unknown: "原因不明",
    },
  },
};

// A language name as a person writes it: "zh-TW", "zh_tw", "zh-Hant" or "zh-HK" read as
// Traditional Chinese, any other "zh" as Simplified, everything else as English.
export function langOf(value: string | undefined): Lang {
  const v = (value ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!v.startsWith("zh")) return "en";
  return /(tw|hk|mo|hant)/.test(v) ? "zh-TW" : "zh-CN";
}

// `--lang <x>` or `--lang=<x>` on the command line, else CC_BUNLINE_LANG, else English.
export function resolveLang(argv: readonly string[], env: string | undefined): Lang {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--lang") return langOf(argv[i + 1]);
    if (arg.startsWith("--lang=")) return langOf(arg.slice("--lang=".length));
  }
  return langOf(env);
}

// The first cause in words, and how many more there were.
export function missCause(causes: readonly string[] | undefined, lang: Lang = "en"): string | undefined {
  const first = causes?.[0];
  if (causes === undefined || first === undefined) return undefined;
  const label = LABELS[lang].causes[first] ?? first;
  return causes.length > 1 ? `${label} +${causes.length - 1}` : label;
}

export type CacheState =
  | { state: "unknown" }
  // `fraction` is the share of the TTL still left, 0 to 1.
  | { state: "warm"; leftMs: number; ttl: "5m" | "1h"; fraction: number }
  | { state: "cold"; ttl: "5m" | "1h"; recacheTokens?: number };

const TTL_MS = { "5m": 5 * 60_000, "1h": 60 * 60_000 } as const;

// Warm only while the expiry is still ahead: the status line may be drawn long after the
// data was, and `warm` says what was true then.
export function cacheState(pc: PromptCacheInfo | undefined, nowMs: number): CacheState {
  if (pc === undefined || pc.caching_observed === false) return { state: "unknown" };
  const ttl = pc.ttl === "5m" ? "5m" : "1h";
  const expiresMs = typeof pc.expires_at === "number" ? pc.expires_at * 1000 : undefined;
  if (pc.warm && expiresMs !== undefined && expiresMs > nowMs) {
    const leftMs = expiresMs - nowMs;
    return { state: "warm", leftMs, ttl, fraction: Math.min(1, leftMs / TTL_MS[ttl]) };
  }
  const recache = pc.recache_tokens_if_cold;
  return typeof recache === "number" ? { state: "cold", ttl, recacheTokens: recache } : { state: "cold", ttl };
}

// ── Session token ledger ──────────────────────────────────────────────────────
//
// Claude Code gives the status line no session-wide token count, so this one is read off the
// session's transcript files: the main conversation's and every subagent's. Each response is
// written as several lines (one per content block) that repeat its usage, so a response
// counts once by its `message.id`, the latest line standing. What was read is kept in a file
// beside the git cache, so each run reads only what was appended since the last.

export interface TokenTotals extends Usage {
  requests: number;
}

interface LedgerResponse extends Usage {
  id: string;
}

export interface FileLedger {
  // Bytes already folded in: at a line's start, unless `isSkipping`.
  offset: number;
  // True while `offset` stands inside a line longer than one read, which is dropped.
  isSkipping: boolean;
  sum: TokenTotals;
  // The last few responses, oldest first. A later line of one of them replaces its counts.
  recent: LedgerResponse[];
}

interface LedgerCache {
  v: 1;
  // The main transcript these files belong to: another path is another session.
  path: string;
  files: Record<string, FileLedger>;
}

export const LEDGER_READ_BYTES = 4 * 1024 * 1024;
// The most one run reads: a long session's history is caught up over a few runs.
const LEDGER_BUDGET_BYTES = 32 * 1024 * 1024;
const RECENT_RESPONSES = 4;
const NEWLINE = 0x0a;
// Every line that reports usage holds this; the bulk of a transcript does not.
const USAGE_MARK = '"usage":{';
const ID_MAX_LENGTH = 128;
const ledgerDecoder = new TextDecoder();

const emptyTotals = (): TokenTotals => ({ requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
export const emptyFileLedger = (): FileLedger => ({ offset: 0, isSkipping: false, sum: emptyTotals(), recent: [] });

// A whole number that sums exactly, or 0: no line can turn a total into NaN.
const count = (value: unknown): number =>
  Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 0;

function readResponse(line: string): LedgerResponse | null {
  let row: unknown;
  try {
    row = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof row !== "object" || row === null) return null;
  const r = row as { type?: unknown; message?: { id?: unknown; usage?: Record<string, unknown> } };
  if (r.type !== "assistant" || typeof r.message !== "object" || r.message === null) return null;
  const { id, usage } = r.message;
  if (typeof id !== "string" || id === "" || id.length > ID_MAX_LENGTH) return null;
  if (typeof usage !== "object" || usage === null) return null;
  return {
    id,
    input: count(usage.input_tokens),
    output: count(usage.output_tokens),
    cacheRead: count(usage.cache_read_input_tokens),
    cacheWrite: count(usage.cache_creation_input_tokens),
  };
}

function countResponse(sum: TokenTotals, recent: LedgerResponse[], response: LedgerResponse): void {
  const at = recent.findIndex(one => one.id === response.id);
  const earlier = recent[at];
  if (earlier === undefined) {
    sum.requests++;
  } else {
    recent.splice(at, 1);
    sum.input -= earlier.input;
    sum.output -= earlier.output;
    sum.cacheRead -= earlier.cacheRead;
    sum.cacheWrite -= earlier.cacheWrite;
  }
  sum.input += response.input;
  sum.output += response.output;
  sum.cacheRead += response.cacheRead;
  sum.cacheWrite += response.cacheWrite;
  recent.push(response);
  if (recent.length > RECENT_RESPONSES) recent.shift();
}

/**
 * Folds the bytes read at `file.offset` into the file's ledger and answers the ledger after
 * them; the same object when the bytes complete nothing. Only whole lines count: the offset
 * moves past the last newline and no further. `isFull` says the read was as long as a read
 * gets, so a chunk with no newline is a line too long to read rather than one being written.
 * Never throws, and never changes `file`.
 */
export function foldChunk(file: FileLedger, bytes: Uint8Array, isFull: boolean): FileLedger {
  let start = 0;
  if (file.isSkipping) {
    const end = bytes.indexOf(NEWLINE);
    if (end === -1) return bytes.length === 0 ? file : { ...file, offset: file.offset + bytes.length };
    start = end + 1;
  }

  // 0x0A is no part of any multi-byte UTF-8 sequence, so cutting at newlines splits no character.
  const last = bytes.lastIndexOf(NEWLINE);
  if (last < start) {
    if (start > 0) return { ...file, offset: file.offset + start, isSkipping: false };
    if (isFull && bytes.length > 0) return { ...file, offset: file.offset + bytes.length, isSkipping: true };
    return file;
  }

  const text = ledgerDecoder.decode(bytes.subarray(start, last));
  const sum = { ...file.sum };
  const recent = [...file.recent];
  for (let from = 0; ; ) {
    const mark = text.indexOf(USAGE_MARK, from);
    if (mark === -1) break;
    const lineStart = text.lastIndexOf("\n", mark) + 1;
    const newline = text.indexOf("\n", mark);
    const lineEnd = newline === -1 ? text.length : newline;
    const response = readResponse(text.slice(lineStart, lineEnd));
    if (response !== null) countResponse(sum, recent, response);
    from = lineEnd + 1;
  }
  return { offset: file.offset + last + 1, isSkipping: false, sum, recent };
}

export function totalsOf(files: Iterable<FileLedger>): TokenTotals {
  const totals = emptyTotals();
  for (const file of files) {
    totals.requests += file.sum.requests;
    totals.input += file.sum.input;
    totals.output += file.sum.output;
    totals.cacheRead += file.sum.cacheRead;
    totals.cacheWrite += file.sum.cacheWrite;
  }
  return totals;
}

// Every token a response moved, cached or not.
export const tokenTotal = (t: Usage): number => t.input + t.output + t.cacheRead + t.cacheWrite;

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isUsage = (v: unknown): v is Usage => {
  const u = v as Partial<Usage> | null;
  return typeof u === "object" && u !== null && isCount(u.input) && isCount(u.output) && isCount(u.cacheRead) && isCount(u.cacheWrite);
};

// What a cache file holds for one transcript, checked before it is trusted.
function isFileLedger(v: unknown): v is FileLedger {
  const f = v as Partial<FileLedger> | null;
  return typeof f === "object" && f !== null &&
    isCount(f.offset) && typeof f.isSkipping === "boolean" &&
    isUsage(f.sum) && isCount(f.sum.requests) &&
    Array.isArray(f.recent) && f.recent.every(r => isUsage(r) && typeof (r as LedgerResponse).id === "string");
}

export class SessionLedger {
  private readonly cachePath: string;

  constructor(
    sessionId: string | undefined,
    private readonly transcriptPath: string,
    private readonly budgetBytes: number = LEDGER_BUDGET_BYTES,
  ) {
    const sid = (sessionId ?? "nosession").replace(/[^\w-]/g, "");
    const rawTmp = process.env.TEMP ?? process.env.TMPDIR ?? "/tmp";
    const tmp = rawTmp.replace(/\\/g, "/").replace(/\/+$/, "");
    this.cachePath = `${tmp}/cc-statusline-ledger-${sid}.json`;
  }

  // The session's totals, and whether every byte of its transcripts has been read. Null
  // where the session keeps no transcript. Never throws: the status line must still print.
  async sync(): Promise<{ totals: TokenTotals; isCaughtUp: boolean } | null> {
    try {
      return await this.read();
    } catch {
      return null;
    }
  }

  private async read(): Promise<{ totals: TokenTotals; isCaughtUp: boolean } | null> {
    if (!this.transcriptPath) return null;
    const files = await this.load();

    // Each file to read with its length, the main transcript first.
    const sizes = new Map<string, number>();
    try {
      const main = Bun.file(this.transcriptPath);
      if (await main.exists()) sizes.set(this.transcriptPath, main.size);
    } catch {
      // Not written yet: what was read of it stands.
    }
    for (const path of this.agentFiles()) {
      try {
        const f = Bun.file(path);
        if (await f.exists()) sizes.set(path, f.size);
      } catch {
        // A file that vanished between the scan and the look keeps its old sum.
      }
    }

    let hasChanged = false;
    let isCaughtUp = true;
    let spent = 0;
    for (const [path, size] of sizes) {
      const known = files[path];
      // A file shorter than what was read of it was written anew: it starts over.
      let file = known === undefined || size < known.offset ? emptyFileLedger() : known;
      try {
        while (file.offset < size) {
          const length = Math.min(LEDGER_READ_BYTES, size - file.offset);
          if (spent + length > this.budgetBytes) {
            isCaughtUp = false;
            break;
          }
          const bytes = new Uint8Array(await Bun.file(path).slice(file.offset, file.offset + length).arrayBuffer());
          spent += bytes.length;
          const folded = foldChunk(file, bytes, bytes.length >= LEDGER_READ_BYTES);
          if (folded === file) break;
          file = folded;
        }
      } catch {
        // A refused read: the file keeps what was folded before it.
      }
      if (file !== known) {
        files[path] = file;
        hasChanged = true;
      }
      if (!isCaughtUp) break;
    }

    if (Object.keys(files).length === 0) return null;
    if (hasChanged) await this.save(files);
    return { totals: totalsOf(Object.values(files)), isCaughtUp };
  }

  // Subagent transcripts live in a folder named like the main one, under `subagents`, at any
  // depth; `journal.jsonl` and other files beside them are not transcripts.
  private agentFiles(): string[] {
    const folder = `${this.transcriptPath.replace(/\.jsonl$/, "")}/subagents`;
    try {
      return [...new Bun.Glob("**/agent-*.jsonl").scanSync({ cwd: folder, absolute: true, onlyFiles: true })];
    } catch {
      // No such folder until the session runs a subagent.
      return [];
    }
  }

  private async load(): Promise<Record<string, FileLedger>> {
    try {
      const f = Bun.file(this.cachePath);
      if (!(await f.exists())) return {};
      const parsed = JSON.parse(await f.text()) as Partial<LedgerCache> | null;
      if (parsed?.v !== 1 || parsed.path !== this.transcriptPath || typeof parsed.files !== "object" || parsed.files === null) {
        return {};
      }
      // A file whose entry is not the shape this version writes is read again from its start.
      const files: Record<string, FileLedger> = {};
      for (const [path, file] of Object.entries(parsed.files)) {
        if (isFileLedger(file)) files[path] = file;
      }
      return files;
    } catch {
      // A cache cut short by a cancelled run reads as none: the files are read again.
      return {};
    }
  }

  private async save(files: Record<string, FileLedger>): Promise<void> {
    try {
      const payload: LedgerCache = { v: 1, path: this.transcriptPath, files };
      await Bun.write(this.cachePath, JSON.stringify(payload));
    } catch {
      // Best effort: the next run reads again.
    }
  }
}

// ── Bars and the cache track ──────────────────────────────────────────────────

// A level bar of `cells` characters: filled in the level's color (grey at rest), the rest faint.
function levelBar(pct: number, cells: number): string {
  const lit = pct <= 0 ? 0 : Math.min(cells, Math.max(1, Math.round((pct * cells) / 100)));
  const level = levelOf(pct);
  const fill = level === "bad" ? Hue.red : level === "warn" ? Hue.amber : Hue.rest;
  return (lit > 0 ? Ansi.rgb(fill, "━".repeat(lit)) : "") +
    (cells > lit ? Ansi.rgb(Hue.faint, "─".repeat(cells - lit)) : "");
}

// The cache's countdown: `cells` cells in four groups, lit up to the time left. Cold, every
// cell is an amber outline; with no reading, every cell is faint.
function cacheTrack(cache: CacheState, cells: number): string {
  const group = cells / 4;
  const isExpiring = cache.state === "warm" && cache.leftMs < 60_000;
  const lit = cache.state === "warm" ? Math.min(cells, Math.max(1, Math.ceil(cache.fraction * cells - 1e-9))) : 0;
  const out: string[] = [];
  for (let i = 0; i < cells; i++) {
    if (i > 0 && i % group === 0) out.push(" ");
    if (cache.state === "cold") out.push(Ansi.rgb(Hue.amber, "▱"));
    else if (i < lit) out.push(Ansi.rgb(isExpiring ? Hue.amber : Hue.green, "▰"));
    else out.push(Ansi.rgb(Hue.faint, "▱"));
  }
  return out.join("");
}

// ── Git ───────────────────────────────────────────────────────────────────────

/**
 * A versioned, JSON-serializable snapshot of all git-derived fields needed by
 * the status line. Stored on disk so consecutive status line invocations can
 * skip up to 6 git subprocess spawns per render.
 */
interface DiffStat {
  files: number;
  added: number;
  removed: number;
}

interface GitSnapshot {
  v: 1;
  isRepo: boolean;
  remoteUrl: string | null;
  branch: string;
  staged: DiffStat;
  modified: DiffStat;
  untrackedCount: number;
}

/**
 * Structured parts returned by `GitContext.renderParts()` so the caller
 * (line4) can measure each piece independently and apply dynamic truncation
 * to root / branch while keeping staged / modified stats intact.
 */
interface GitRenderParts {
  branchText: string;        // raw branch name — NOT truncated
  branchUrl: string | null;  // full hyperlink URL, or null if no remote
  stagedStr: string | null;  // ANSI-coloured "+Nfiles(+A -R)", or null
  modifiedStr: string | null; // ANSI-coloured "~Nfiles(+A -R)", or null
}

interface CacheFile {
  snapshot: GitSnapshot;
  cwd: string;
  writtenAt: number;
}

/**
 * File-backed cache for `GitSnapshot`, keyed on `session_id + cwd hash`.
 *
 * Per the official guidance at
 * https://code.claude.com/docs/en/statusline#cache-expensive-operations,
 * `session_id` is stable within a session but unique across sessions, which
 * avoids the `$$` / PID pitfall that defeats caching. The cwd hash suffix
 * makes in-session `cd` / `/add-dir` switches isolate different repos.
 *
 * Uses Bun-native async file APIs (`Bun.file` / `Bun.write`) so the file
 * type-checks without `@types/node` — all external types come from the
 * `declare const Bun` block above.
 *
 * Errors on read or write are swallowed intentionally: the cache is a
 * pure optimization, so a broken cache must never take the status line down.
 */
class GitCache {
  private static readonly DEFAULT_TTL_MS = 5_000;
  private static readonly SCHEMA_VERSION = 1;

  private readonly filePath: string;
  private readonly ttlMs: number;

  constructor(sessionId: string | undefined, cwd: string) {
    const sid = sessionId ?? "nosession";
    const cwdHash = new Bun.CryptoHasher("sha1").update(cwd).digest("hex").slice(0, 8);

    // Normalize the OS temp dir to forward slashes so concatenation is uniform
    // regardless of `%TEMP%` on Windows vs. `$TMPDIR` / `/tmp` on Unix. Bun's
    // file APIs accept mixed separators, but forward-slash paths are easier
    // to eyeball in logs and cache listings.
    const rawTmp = process.env.TEMP ?? process.env.TMPDIR ?? "/tmp";
    const tmp = rawTmp.replace(/\\/g, "/").replace(/\/+$/, "");
    this.filePath = `${tmp}/cc-statusline-git-${sid}-${cwdHash}.json`;

    const envTtlRaw = process.env.CC_STATUSLINE_CACHE_TTL_MS;
    const envTtl = envTtlRaw !== undefined ? Number(envTtlRaw) : NaN;
    this.ttlMs = Number.isFinite(envTtl) && envTtl >= 0
      ? envTtl
      : GitCache.DEFAULT_TTL_MS;
  }

  async read(cwd: string): Promise<GitSnapshot | null> {
    if (this.ttlMs === 0) return null; // TTL=0 disables caching entirely
    try {
      const file = Bun.file(this.filePath);
      if (!(await file.exists())) return null;
      const parsed = JSON.parse(await file.text()) as CacheFile;
      if (parsed.snapshot?.v !== GitCache.SCHEMA_VERSION) return null;
      if (parsed.cwd !== cwd) return null;
      if (Date.now() - parsed.writtenAt > this.ttlMs) return null;
      return parsed.snapshot;
    } catch {
      return null;
    }
  }

  async write(cwd: string, snapshot: GitSnapshot): Promise<void> {
    if (this.ttlMs === 0) return; // TTL=0 disables caching entirely — skip writes too
    try {
      const payload: CacheFile = { snapshot, cwd, writtenAt: Date.now() };
      await Bun.write(this.filePath, JSON.stringify(payload));
    } catch {
      // Silently ignore cache write errors; caching is a best-effort optimization.
    }
  }
}

class GitContext {
  constructor(
    private readonly cwd: string,
    private readonly cache?: GitCache,
  ) {}

  /**
   * Single entry point for all git data. Returns a cached snapshot when one
   * is still fresh; otherwise runs every git command once, stores the result,
   * and returns it. This is the only place that spawns git subprocesses.
   *
   * Async because the underlying cache uses Bun's async file APIs. Git
   * subprocess invocations remain synchronous via `Bun.spawnSync`.
   */
  async snapshot(): Promise<GitSnapshot> {
    const cached = await this.cache?.read(this.cwd);
    if (cached) return cached;

    const isRepo = this.checkIsRepo();
    if (!isRepo) {
      const snap = this.createEmptySnapshot();
      await this.cache?.write(this.cwd, snap);
      return snap;
    }

    const remoteRaw = this.run(["remote", "get-url", "origin"]);
    const branchRaw = this.run(["branch", "--show-current"]);
    const staged = this.parseDiffStat(this.run(["diff", "--cached", "--numstat"]) ?? "");
    const modified = this.parseDiffStat(this.run(["diff", "--numstat"]) ?? "");
    // Count untracked (new) files — git diff misses these entirely
    const untrackedOutput = this.run(["ls-files", "--others", "--exclude-standard"]);
    const untrackedCount = untrackedOutput
      ? untrackedOutput.split("\n").filter(Boolean).length
      : 0;

    const snap: GitSnapshot = {
      v: 1,
      isRepo: true,
      remoteUrl: remoteRaw ? (remoteToHttps(remoteRaw) || null) : null,
      branch: branchRaw ?? "",
      staged,
      modified,
      untrackedCount,
    };
    // Don't cache snapshots built from failed git commands — avoids poisoning
    // the cache with a false-clean state when git is temporarily broken.
    if (branchRaw !== null) {
      await this.cache?.write(this.cwd, snap);
    }
    return snap;
  }

  /**
   * Returns structured parts for the git status display. Does not truncate
   * the branch name — the caller (line4) controls truncation based on the
   * available width budget.
   */
  renderParts(s: GitSnapshot): GitRenderParts {
    const branchUrl = (s.branch && s.remoteUrl)
      ? `${s.remoteUrl}/tree/${this.encodeBranchPath(s.branch)}`
      : null;

    let stagedStr: string | null = null;
    if (s.staged.files > 0) {
      const label = s.staged.files === 1 ? "file" : "files";
      stagedStr = Ansi.yellow(`+${s.staged.files}${label}(+${s.staged.added} -${s.staged.removed})`);
    }

    let modifiedStr: string | null = null;
    const totalModified = s.modified.files + s.untrackedCount;
    if (totalModified > 0) {
      const label = totalModified === 1 ? "file" : "files";
      modifiedStr = Ansi.yellow(`~${totalModified}${label}(+${s.modified.added} -${s.modified.removed})`);
    }

    return { branchText: s.branch, branchUrl, stagedStr, modifiedStr };
  }

  private createEmptySnapshot(): GitSnapshot {
    return {
      v: 1,
      isRepo: false,
      remoteUrl: null,
      branch: "",
      staged: this.createEmptyDiffStat(),
      modified: this.createEmptyDiffStat(),
      untrackedCount: 0,
    };
  }

  private createEmptyDiffStat(): DiffStat {
    return { files: 0, added: 0, removed: 0 };
  }

  private checkIsRepo(): boolean {
    try {
      const result = Bun.spawnSync(
        ["git", "-C", this.cwd, "rev-parse", "--git-dir"],
        {
          stdout: "pipe",
          stderr: "pipe",
        },
      );
      return result.exitCode === 0;
    } catch {
      // No git on PATH: the folder is drawn as outside a repository.
      return false;
    }
  }

  /**
   * Encodes a branch name for use in a GitHub tree URL.
   * Preserves forward slashes (so "dev/feature" stays as "dev/feature")
   * while percent-encoding other special characters that would break the URL.
   */
  private encodeBranchPath(branch: string): string {
    return branch.split("/").map(encodeURIComponent).join("/");
  }

  private run(args: string[]): string | null {
    try {
      const result = Bun.spawnSync(
        ["git", "-C", this.cwd, "--no-optional-locks", ...args],
        {
          stdout: "pipe",
          stderr: "pipe",
        },
      );

      if (result.exitCode !== 0) return null;
      return result.stdout.toString().trim();
    } catch {
      return null;
    }
  }

  private parseDiffStat(output: string): DiffStat {
    let files = 0;
    let added = 0;
    let removed = 0;
    for (const line of output.split("\n").filter(Boolean)) {
      // numstat format: <added>\t<removed>\t<filename>
      // binary files show "-" instead of numbers
      const parts = line.split("\t");
      const a = Number.parseInt(parts[0] ?? "0", 10);
      const r = Number.parseInt(parts[1] ?? "0", 10);
      files++;
      if (!Number.isNaN(a)) added += a;
      if (!Number.isNaN(r)) removed += r;
    }
    return { files, added, removed };
  }
}

// ── Renderer ──────────────────────────────────────────────────────────────────

const RATE_LIMIT_WINDOWS: ReadonlyArray<[keyof RateLimits, (t: Labels) => string]> = [
  ["five_hour", () => "5h"],
  ["seven_day", () => "7d"],
  ["spend_limit", t => t.spend],
];

// The fewest columns a row of pieces takes: each piece, two spaces between.
const minWidth = (pieces: string[]): number =>
  pieces.reduce((s, p) => s + displayWidth(p), 0) + Math.max(pieces.length - 1, 0) * 2;

type LedgerReading = Awaited<ReturnType<SessionLedger["sync"]>>;

export class StatusLineRenderer {
  private readonly t: Labels;

  constructor(
    private readonly input: StatusInput,
    private readonly nowMs: number = Date.now(),
    private readonly lang: Lang = resolveLang(process.argv.slice(2), process.env.CC_BUNLINE_LANG),
  ) {
    this.t = LABELS[lang];
  }

  /**
   * Four rows, every one spread over the same width:
   *   [model]              ≈$cost       Tokens 36.2M          duration  id
   *   ● Cache warm 58m left / 1h   ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▰▰ ▰▰▰▰▱▱   Hit 99.7% read … · write …
   *   Context ━━━━──── 38.7% 387.0K/1M     5h ━─── 9% 1h 22m     7d ━━── 33% 2d 15h
   *   [folder]            🌿 branch            +1file(+3 -1)        ~1file(+0 -2)
   * The width is the widest of the first three rows, at most the terminal's. A row that
   * does not fit drops its secondary figures first; the folder and branch names give way
   * with an ellipsis; anything still too wide is cut at the terminal's edge.
   */
  async render(): Promise<string> {
    // Claude Code passes the terminal's width in COLUMNS and keeps two columns on each side.
    const termCols = Math.max(20, (Number(process.env.COLUMNS) || process.stderr.columns || 120) - 4);

    const ledger = await new SessionLedger(this.input.session_id, this.input.transcript_path).sync();

    // Each row on its own: only a row too wide for the terminal gives up its secondary figures.
    const full = this.rows(ledger, false);
    const compact = this.rows(ledger, true);
    const rows = full.map((row, i) => (minWidth(row) > termCols ? compact[i]! : row));
    const targetWidth = Math.min(Math.max(...rows.map(minWidth)), termCols);

    rows.push(await this.gitRow(targetWidth));

    return rows
      .map(r => distributeElements(r, targetWidth))
      .map(line => (displayWidth(line) > termCols ? truncateWithEllipsis(line, termCols) : line))
      .join("\n") + "\n";
  }

  private rows(ledger: LedgerReading, isCompact: boolean): string[][] {
    return [this.sessionRow(ledger, isCompact), this.cacheRow(isCompact), this.levelsRow(isCompact)];
  }

  // The last request's token counts; null before the first response and right after
  // /compact, when Claude Code reports them as null or as all zeros.
  private lastRequest(): Usage | null {
    const cu = this.input.context_window.current_usage;
    if (!cu) return null;
    const usage: Usage = {
      input: cu.input_tokens ?? 0,
      output: cu.output_tokens ?? 0,
      cacheRead: cu.cache_read_input_tokens ?? 0,
      cacheWrite: cu.cache_creation_input_tokens ?? 0,
    };
    return tokenTotal(usage) > 0 ? usage : null;
  }

  // The model, what the session has spent (money and tokens), and how long it has run.
  // Compact, the duration and the session ID go first.
  private sessionRow(ledger: LedgerReading, isCompact: boolean): string[] {
    const { model, cost, session_id } = this.input;
    const pieces = [
      Ansi.cyan(`[${model.display_name}]`),
      // A client-side estimate at list price, never the bill: hence the "≈".
      `${Ansi.dim("≈")}${Ansi.bold(Ansi.rgb(Hue.claude, Formatter.cost(cost.total_cost_usd)))}`,
    ];

    if (ledger !== null) {
      const total = tokenTotal(ledger.totals);
      // A trailing "…" while the transcripts are still being read: the figure is not final.
      const counting = ledger.isCaughtUp ? "" : Ansi.dim("…");
      pieces.push(
        ledger.totals.requests > 0
          ? `${Ansi.dim(`${this.t.total} `)}${Ansi.white(compactTokens(total))}${counting}`
          : `${Ansi.dim(`${this.t.total} `)}${counting || Ansi.dim("—")}`,
      );
    }

    if (!isCompact) {
      const meta = [Formatter.duration(cost.total_duration_ms), session_id ? session_id.slice(0, 8) : ""];
      pieces.push(Ansi.dim(meta.filter(Boolean).join("  ")));
    }
    return pieces;
  }

  // The prompt cache: warm or cold and for how long, its countdown, and the last request's hit.
  private cacheRow(isCompact: boolean): string[] {
    const cache = cacheState(this.input.prompt_cache, this.nowMs);
    return [this.cacheHead(cache), cacheTrack(cache, isCompact ? 12 : 24), this.hit(isCompact)];
  }

  private cacheHead(cache: CacheState): string {
    const label = Ansi.dim(this.t.cache);
    if (cache.state === "warm") {
      const isExpiring = cache.leftMs < 60_000;
      const tone = (t: string) => (isExpiring ? Ansi.bold(Ansi.rgb(Hue.amber, t)) : Ansi.white(t));
      // The time left in its tone, the words around it dim: "剩 58m" or "58m left".
      const left = [this.t.leftBefore && Ansi.dim(this.t.leftBefore), tone(span(cache.leftMs)), this.t.leftAfter && Ansi.dim(this.t.leftAfter)]
        .filter(Boolean)
        .join(" ");
      return `${Ansi.rgb(isExpiring ? Hue.amber : Hue.green, "●")} ${label} ${tone(this.t.warm)} ${left}${Ansi.dim(` / ${cache.ttl}`)}`;
    }
    if (cache.state === "cold") {
      const amber = (t: string) => Ansi.bold(Ansi.rgb(Hue.amber, t));
      const recache = cache.recacheTokens === undefined
        ? ""
        : ` ${Ansi.dim(this.t.rewrite)} ${amber(`≈${Formatter.contextSizePrecise(cache.recacheTokens)}`)}`;
      return `${Ansi.rgb(Hue.amber, "●")} ${label} ${amber(this.t.cold)}${Ansi.dim(` / ${cache.ttl}`)}${recache}`;
    }
    return `${Ansi.dim("○")} ${label} ${Ansi.dim("—")}`;
  }

  // How much of the main conversation's last request the cache served, rounded down.
  private hit(isCompact: boolean): string {
    const usage = this.lastRequest();
    if (usage === null) return `${Ansi.dim(this.t.hit)} ${Ansi.dim("—")}`;

    const hit = hitPercent(usage);
    let out = `${Ansi.dim(this.t.hit)} ${hit.value >= 80 ? Ansi.white(hit.text) : Ansi.bold(Ansi.rgb(Hue.amber, hit.text))}`;

    // The cause belongs to the latest miss, which may be long past (a rebuild after /compact
    // is no miss): shown only beside a low hit, and only when that miss was the last request.
    const cause = hit.value < 50 && this.isMissFresh()
      ? missCause(this.input.prompt_cache?.last_miss_cause?.causes ?? undefined, this.lang)
      : undefined;
    if (cause !== undefined) out += ` ${Ansi.rgb(Hue.amber, `· ${cause}`)}`;
    if (!isCompact) {
      out += ` ${Ansi.dim(`${this.t.read} ${Formatter.contextSizePrecise(usage.cacheRead)} · ${this.t.write} ${Formatter.contextSizePrecise(usage.cacheWrite)}`)}`;
    }
    return out;
  }

  // Whether the last miss was the last request. `expires_at` is that request's time plus the
  // TTL, so a miss from before it is an older one. With no expiry (the last response cached
  // nothing) or a Claude Code that reports no miss time, there is nothing to date it by.
  private isMissFresh(): boolean {
    const pc = this.input.prompt_cache;
    if (pc === undefined || pc.last_miss_at === undefined) return true;
    if (pc.last_miss_at === null) return false;
    if (typeof pc.expires_at !== "number") return true;
    const ttlSec = pc.ttl === "5m" ? 300 : 3600;
    return pc.last_miss_at >= pc.expires_at - ttlSec - 5;
  }

  // The context window and the rate-limit windows, each a bar and its figure.
  private levelsRow(isCompact: boolean): string[] {
    const { context_window } = this.input;
    const last = this.lastRequest();
    const size = Formatter.contextSize(context_window.context_window_size);
    const barCells = isCompact ? 8 : 12;

    let ctx: string;
    if (last === null && context_window.used_percentage == null) {
      // No response yet in this window (a new session, or just compacted): nothing to fill.
      ctx = `${Ansi.dim(this.t.context)} ${levelBar(0, barCells)} ${Ansi.dim(`— / ${size}`)}`;
    } else {
      // Precise token counts from current_usage when present; else the percentage's estimate.
      const used = last
        ? tokenTotal(last)
        : Math.round((context_window.context_window_size * (context_window.used_percentage ?? 0)) / 100);
      const pct = context_window.context_window_size > 0 ? (used / context_window.context_window_size) * 100 : 0;
      ctx = `${Ansi.dim(this.t.context)} ${levelBar(pct, barCells)} ${inLevel(levelOf(pct), `${pct.toFixed(1)}%`)}`;
      if (!isCompact) ctx += ` ${Ansi.dim(`${Formatter.contextSizePrecise(used)}/${size}`)}`;
    }

    const pieces = [ctx];
    for (const [key, labelOf] of RATE_LIMIT_WINDOWS) {
      const label = labelOf(this.t);
      const window = this.input.rate_limits?.[key];
      if (window == null || typeof window.used_percentage !== "number") continue;
      const level = levelOf(window.used_percentage);
      let piece = `${Ansi.dim(label)} ${levelBar(window.used_percentage, isCompact ? 5 : 8)} ${inLevel(level, `${window.used_percentage.toFixed(0)}%`)}`;
      // Compact, a calm window keeps only its percentage.
      if ((!isCompact || level !== "normal") && typeof window.resets_at === "number") {
        const leftMs = window.resets_at * 1000 - this.nowMs;
        piece += ` ${Ansi.dim(leftMs > 0 ? span(leftMs) : this.t.resetting)}`;
      }
      pieces.push(piece);
    }
    return pieces;
  }

  /**
   * The git row, spread over the same width as the rows above it.
   *
   * No .git: [folder] alone, never cut.
   * Otherwise [folder], 🌿 branch, then the staged and the modified figures, each its own
   * piece. The figures are never cut. When the row is too wide, the folder and branch names
   * give way with an ellipsis: 50/50 in a clean repo, 20% folder / 80% branch in a dirty one,
   * a side that needs less handing the rest to the other.
   */
  private async gitRow(targetWidth: number): Promise<string[]> {
    const cwd = this.input.workspace.current_dir;
    const repoName = CwdFormatter.shorten(cwd);
    const cache = new GitCache(this.input.session_id, cwd);
    const git = new GitContext(cwd, cache);
    const snap = await git.snapshot();

    if (!snap.isRepo) {
      return [Ansi.white(`[${repoName}]`)];
    }

    const parts = git.renderParts(snap);
    const stats = [parts.stagedStr, parts.modifiedStr].filter((s): s is string => s !== null);
    const isDirty = stats.length > 0;

    const BRACKET_W = 2; // "[" + "]"
    const BR_PREFIX = "🌿 ";
    const gaps = (1 + stats.length) * 2; // two spaces at least between every two pieces
    const overhead = BRACKET_W + displayWidth(BR_PREFIX) + gaps + stats.reduce((s, x) => s + displayWidth(x), 0);
    const available = targetWidth - overhead;

    const rootTextW = displayWidth(repoName);
    const branchTextW = displayWidth(parts.branchText);

    let finalRoot = repoName;
    let finalBranch = parts.branchText;

    if (targetWidth > 0 && rootTextW + branchTextW > available) {
      const weight = isDirty ? 0.8 : 0.5; // the branch's share
      let branchBudget = Math.max(Math.floor(available * weight), 0);
      let rootBudget = Math.max(available - branchBudget, 0);

      // A side that needs less than its share hands the rest to the other.
      if (branchTextW < branchBudget) {
        branchBudget = branchTextW;
        rootBudget = Math.max(available - branchBudget, 0);
      } else if (rootTextW < rootBudget) {
        rootBudget = rootTextW;
        branchBudget = Math.max(available - rootBudget, 0);
      }

      finalBranch = truncateWithEllipsis(parts.branchText, branchBudget);
      finalRoot = truncateWithEllipsis(repoName, rootBudget);
    }

    const cwdLabel = snap.remoteUrl
      ? hyperlink(snap.remoteUrl, Ansi.white(`[${finalRoot}]`))
      : Ansi.white(`[${finalRoot}]`);

    const branchLabel = Ansi.yellow(`${BR_PREFIX}${finalBranch}`);
    const branch = parts.branchUrl ? hyperlink(parts.branchUrl, branchLabel) : branchLabel;

    return [cwdLabel, branch, ...stats];
  }
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (import.meta.main) {
  try {
    const raw = await Bun.stdin.text();
    const input = JSON.parse(raw) as StatusInput;
    process.stdout.write(await new StatusLineRenderer(input).render());
  } catch {
    // Silently fail — a crashed statusline is worse than an empty one.
  }
}
