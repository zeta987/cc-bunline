import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  LEDGER_READ_BYTES,
  SessionLedger,
  StatusLineRenderer,
  cacheState,
  compactTokens,
  emptyFileLedger,
  foldChunk,
  hitPercent,
  missCause,
  resolveLang,
  span,
  tokenTotal,
  truncateWithEllipsis,
} from "./statusline.mts";

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 12, 3, 0, 0);
const sec = (ms: number) => Math.floor((NOW + ms) / 1000);
const plain = (s: string) => s.replace(/\x1b\]8;;[^\x07]*\x07/g, "").replace(/\x1b\[[0-9;]*m/g, "");
// Terminal columns: two for CJK and emoji, one for everything else.
const cells = (s: string) =>
  [...s].reduce((n, ch) => n + (/[⺀-鿿＀-｠]|\p{Emoji_Presentation}/u.test(ch) ? 2 : 1), 0);
const encoder = new TextEncoder();

// One line of a transcript: a response's usage, repeated on each of its lines.
const response = (id: string, output: number, extra = "") =>
  `${JSON.stringify({
    type: "assistant",
    message: {
      id,
      role: "assistant",
      content: [{ type: "text", text: `ok${extra}` }],
      usage: { input_tokens: 2, cache_creation_input_tokens: 30, cache_read_input_tokens: 400, output_tokens: output },
    },
  })}\n`;
const userLine = (text: string) => `${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`;

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "cc-bunline-test-"));
  // The ledger keeps its cache in TEMP: keep the tests' apart.
  process.env.TEMP = dir;
  process.env.TMPDIR = dir;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("figures", () => {
  test("token totals keep three significant figures", () => {
    expect(compactTokens(0)).toBe("0");
    expect(compactTokens(999)).toBe("999");
    expect(compactTokens(1_500)).toBe("1.50K");
    expect(compactTokens(987_000)).toBe("987K");
    expect(compactTokens(999_700)).toBe("1.00M");
    expect(compactTokens(36_159_673)).toBe("36.2M");
    expect(compactTokens(1_240_000_000)).toBe("1.24B");
  });

  test("time left reads in minutes, hours, then days", () => {
    expect(span(30_000)).toBe("<1m");
    expect(span(52 * MIN)).toBe("52m");
    expect(span(82 * MIN)).toBe("1h 22m");
    expect(span(36 * 60 * MIN)).toBe("36h");
    expect(span((63 * 60) * MIN)).toBe("2d 15h");
  });

  test("a hit rate is rounded down and is 100% only when the cache served everything", () => {
    expect(hitPercent({ input: 4, output: 505, cacheRead: 386_200, cacheWrite: 858 }).text).toBe("99.7%");
    expect(hitPercent({ input: 1, output: 0, cacheRead: 999_999, cacheWrite: 0 }).text).toBe("99.9%");
    expect(hitPercent({ input: 0, output: 9, cacheRead: 5_000, cacheWrite: 0 }).text).toBe("100%");
    expect(hitPercent({ input: 100, output: 0, cacheRead: 0, cacheWrite: 200 }).text).toBe("0%");
    expect(hitPercent({ input: 500, output: 0, cacheRead: 92_100, cacheWrite: 650_300 }).text).toBe("12.3%");
  });

  test("the hit rate's rounding down is exact, never a tenth low", () => {
    for (let p = 1; p <= 1_000; p++) {
      for (let r = 1; r < p; r++) {
        const exact = Number((BigInt(r) * 1000n) / BigInt(p)) / 10;
        const { value } = hitPercent({ input: p - r, output: 0, cacheRead: r, cacheWrite: 0 });
        if (value !== exact) throw new Error(`${r}/${p}: ${value} != ${exact}`);
      }
    }
  });

  test("a name that fits is never shortened, however small its share", () => {
    expect(truncateWithEllipsis("api", 3)).toBe("api");
    expect(truncateWithEllipsis("dev", 3)).toBe("dev");
    expect(truncateWithEllipsis("abcd", 3)).toBe("...");
    expect(truncateWithEllipsis("abcdefgh", 6)).toBe("abc...");
  });

  test("a colored line is cut between characters, never inside an escape sequence", () => {
    const line = `\x1b[1;36m[Opus]\x1b[0m  \x1b[90m≈\x1b[0m\x1b[1m\x1b[38;2;224;133;95m$17.55\x1b[0m\x1b[0m  tail`;
    const cut = truncateWithEllipsis(line, 12);
    expect(plain(cut)).toBe("[Opus]  ≈...");
    // Every escape that was opened is whole, and the cut closes colors and links.
    expect(cut).not.toMatch(/\x1b\[[0-9;]*$/);
    expect(cut.endsWith("\x1b[0m\x1b]8;;\x07...")).toBe(true);
  });

  test("miss causes read in words, the first one and how many more", () => {
    expect(missCause(["ttl_expired_1h"])).toBe("1h TTL expired");
    expect(missCause(["tools_changed", "model_changed", "x"])).toBe("tools changed +2");
    expect(missCause(["ttl_expired_1h"], "zh-TW")).toBe("1h 逾時");
    expect(missCause(["tools_changed", "model_changed", "x"], "zh-TW")).toBe("工具變更 +2");
    expect(missCause(["tools_changed"], "zh-CN")).toBe("工具变更");
    expect(missCause(["not_a_known_cause"])).toBe("not_a_known_cause");
    expect(missCause([])).toBeUndefined();
  });

  test("the language comes from --lang, then CC_BUNLINE_LANG, and is English otherwise", () => {
    expect(resolveLang([], undefined)).toBe("en");
    expect(resolveLang([], "zh-TW")).toBe("zh-TW");
    expect(resolveLang([], "zh_tw")).toBe("zh-TW");
    expect(resolveLang([], "zh-Hant")).toBe("zh-TW");
    expect(resolveLang([], "zh-CN")).toBe("zh-CN");
    expect(resolveLang([], "zh")).toBe("zh-CN");
    expect(resolveLang([], "ja")).toBe("en");
    expect(resolveLang(["--lang", "zh-TW"], "zh-CN")).toBe("zh-TW");
    expect(resolveLang(["--lang=zh-CN"], undefined)).toBe("zh-CN");
    expect(resolveLang(["--lang=en"], "zh-TW")).toBe("en");
  });

  test("the cache is warm only while its expiry is still ahead", () => {
    const warm = cacheState({ warm: true, ttl: "1h", expires_at: sec(30 * MIN) }, NOW);
    expect(warm.state).toBe("warm");
    if (warm.state === "warm") expect(warm.fraction).toBeCloseTo(0.5, 5);
    // The data said warm, but the status line is drawn after the expiry.
    expect(cacheState({ warm: true, ttl: "5m", expires_at: sec(-MIN) }, NOW).state).toBe("cold");
    expect(cacheState({ warm: false, ttl: "1h", expires_at: null, recache_tokens_if_cold: 742_000 }, NOW)).toEqual({
      state: "cold",
      ttl: "1h",
      recacheTokens: 742_000,
    });
    expect(cacheState({ warm: false, caching_observed: false }, NOW).state).toBe("unknown");
    expect(cacheState(undefined, NOW).state).toBe("unknown");
  });
});

describe("the ledger's fold", () => {
  const fold = (chunks: string[]) => {
    let file = emptyFileLedger();
    for (const chunk of chunks) file = foldChunk(file, encoder.encode(chunk), false);
    return file;
  };

  test("a response written as several lines counts once, with its last usage", () => {
    const file = fold([response("a", 10) + response("a", 99) + userLine("hi") + response("b", 5)]);
    expect(file.sum).toEqual({ requests: 2, input: 4, output: 104, cacheRead: 800, cacheWrite: 60 });
  });

  test("the same across a chunk boundary and across separate folds", () => {
    const all = encoder.encode(response("a", 10) + response("a", 99) + response("b", 5));
    // As the ledger reads: each read starts where the last fold left the offset.
    let split = foldChunk(emptyFileLedger(), all.subarray(0, all.indexOf(0x0a) + 20), false);
    split = foldChunk(split, all.subarray(split.offset), false);
    expect(split.sum).toEqual(foldChunk(emptyFileLedger(), all, false).sum);
    expect(split.sum.output).toBe(104);
    expect(split.offset).toBe(all.length);
  });

  test("a chunk ending mid-line leaves the offset at that line's start", () => {
    const first = response("a", 1);
    const file = fold([first + response("b", 2).slice(0, 30)]);
    expect(file.offset).toBe(encoder.encode(first).length);
    expect(file.sum.requests).toBe(1);
  });

  test("multi-byte text around a boundary does not shift the offset", () => {
    const line = response("a", 3, "中文測試".repeat(20));
    const bytes = encoder.encode(line + response("b", 4));
    const cut = encoder.encode(line).length - 7;
    let file = foldChunk(emptyFileLedger(), bytes.subarray(0, cut), false);
    file = foldChunk(file, bytes.subarray(file.offset), false);
    expect(file.sum.requests).toBe(2);
    expect(file.offset).toBe(bytes.length);
  });

  test("a line longer than a read is passed over without losing the lines around it", () => {
    const long = `${JSON.stringify({ type: "user", text: "x".repeat(LEDGER_READ_BYTES + 100) })}\n`;
    const bytes = encoder.encode(response("a", 1) + long + response("b", 2));
    let file = emptyFileLedger();
    while (file.offset < bytes.length) {
      const chunk = bytes.subarray(file.offset, file.offset + LEDGER_READ_BYTES);
      const next = foldChunk(file, chunk, chunk.length >= LEDGER_READ_BYTES);
      if (next === file) break;
      file = next;
    }
    expect(file.sum.requests).toBe(2);
    expect(file.offset).toBe(bytes.length);
  });

  test("malformed and non-assistant lines are ignored", () => {
    const file = fold([`{"usage":{ broken\n${userLine('"usage":{}')}${response("a", 1)}`]);
    expect(file.sum.requests).toBe(1);
  });
});

describe("the session ledger", () => {
  test("adds up the main transcript and every subagent's, then reads only what is appended", async () => {
    const main = join(dir, "s1.jsonl");
    const sub = join(dir, "s1", "subagents");
    mkdirSync(join(sub, "workflows", "wf_1"), { recursive: true });
    writeFileSync(main, response("m1", 10) + response("m1", 20));
    writeFileSync(join(sub, "agent-a.jsonl"), response("s1", 5));
    writeFileSync(join(sub, "workflows", "wf_1", "agent-b.jsonl"), response("s2", 7));
    // Not a transcript: never counted.
    writeFileSync(join(sub, "workflows", "wf_1", "journal.jsonl"), response("j", 1_000));

    const first = await new SessionLedger("sid-1", main).sync();
    expect(first?.isCaughtUp).toBe(true);
    expect(first?.totals).toEqual({ requests: 3, input: 6, output: 32, cacheRead: 1_200, cacheWrite: 90 });

    appendFileSync(main, response("m2", 3));
    const second = await new SessionLedger("sid-1", main).sync();
    expect(second?.totals.requests).toBe(4);
    expect(second && tokenTotal(second.totals)).toBe(4 * 432 + 35);
  });

  test("a rewritten file starts over and its old sum leaves the total", async () => {
    const main = join(dir, "s2.jsonl");
    writeFileSync(main, response("a", 10) + response("b", 10) + response("c", 10));
    expect((await new SessionLedger("sid-2", main).sync())?.totals.requests).toBe(3);
    writeFileSync(main, response("d", 1));
    expect((await new SessionLedger("sid-2", main).sync())?.totals.requests).toBe(1);
  });

  test("a session longer than one run's budget is caught up over several runs", async () => {
    const main = join(dir, "s3.jsonl");
    writeFileSync(main, Array.from({ length: 2_000 }, (_, i) => response(`r${i}`, 1)).join(""));
    const budget = LEDGER_READ_BYTES;
    const filler = `${JSON.stringify({ type: "user", text: "y".repeat(LEDGER_READ_BYTES / 2) })}\n`;
    appendFileSync(main, filler.repeat(3) + response("last", 1));

    const runs = [];
    for (let i = 0; i < 6; i++) {
      const r = await new SessionLedger("sid-3", main, budget).sync();
      runs.push(r);
      if (r?.isCaughtUp) break;
    }
    expect(runs[0]?.isCaughtUp).toBe(false);
    expect(runs.at(-1)?.isCaughtUp).toBe(true);
    expect(runs.at(-1)?.totals.requests).toBe(2_001);
  });

  test("no transcript, no ledger", async () => {
    expect(await new SessionLedger("sid-4", "").sync()).toBeNull();
    expect(await new SessionLedger("sid-4", join(dir, "missing.jsonl")).sync()).toBeNull();
  });

  test("a cache file of the wrong shape is read past, not trusted", async () => {
    const main = join(dir, "s7.jsonl");
    writeFileSync(main, response("a", 1) + response("b", 1));
    // As another version, or a damaged write, could leave it.
    writeFileSync(
      join(dir, "cc-statusline-ledger-sid-7.json"),
      JSON.stringify({ v: 1, path: main, files: { [main]: null, other: { offset: 0 } } }),
    );
    const result = await new SessionLedger("sid-7", main).sync();
    expect(result?.totals.requests).toBe(2);
  });
});

describe("the status line", () => {
  const input = (over: Record<string, unknown> = {}) => ({
    cwd: dir,
    session_id: "e114a7c3-0000-4000-8000-000000000000",
    transcript_path: "",
    version: "2.1.341",
    model: { id: "claude-opus-5-5", display_name: "Opus 5.5 (1M context)" },
    workspace: { current_dir: dir, project_dir: dir },
    cost: { total_cost_usd: 17.55, total_duration_ms: 71 * MIN + 14_000, total_api_duration_ms: 0, total_lines_added: 0, total_lines_removed: 0 },
    context_window: {
      used_percentage: 39,
      remaining_percentage: 61,
      context_window_size: 1_000_000,
      current_usage: { input_tokens: 4, cache_creation_input_tokens: 858, cache_read_input_tokens: 386_200, output_tokens: 505 },
      total_input_tokens: 387_062,
      total_output_tokens: 505,
    },
    exceeds_200k_tokens: false,
    prompt_cache: { warm: true, caching_observed: true, ttl: "1h", expires_at: sec(58 * MIN + 30_000) },
    rate_limits: {
      five_hour: { used_percentage: 9, resets_at: sec(82 * MIN + 30_000) },
      seven_day: { used_percentage: 91, resets_at: sec((63 * 60 + 1) * MIN) },
    },
    ...over,
  });

  // The rows in Traditional Chinese unless a test asks for another language; null leaves it unset.
  const render = async (over: Record<string, unknown> = {}, columns = 160, lang: string | null = "zh-TW") => {
    process.env.COLUMNS = String(columns);
    if (lang === null) delete process.env.CC_BUNLINE_LANG;
    else process.env.CC_BUNLINE_LANG = lang;
    const out = await new StatusLineRenderer(input(over) as never, NOW).render();
    return out.trimEnd().split("\n").map(plain);
  };

  test("labels are in English by default", async () => {
    const [session, cache, levels] = await render({}, 160, null);
    expect(session).toContain("≈$17.55");
    expect(cache).toContain("● Cache warm 58m left / 1h");
    expect(cache).toContain("Hit 99.7% read 386.2K · write 858");
    expect(levels).toContain("Context");
    expect(levels).toContain("38.8% 387.6K/1M");
    expect([session, cache, levels].join("")).not.toMatch(/[\u3400-\u9fff]/);

    const [, cold] = await render(
      {
        prompt_cache: { warm: false, ttl: "1h", expires_at: null, recache_tokens_if_cold: 742_000, last_miss_cause: { causes: ["ttl_expired_1h"] } },
        context_window: {
          used_percentage: 74,
          remaining_percentage: 26,
          context_window_size: 1_000_000,
          current_usage: { input_tokens: 500, cache_creation_input_tokens: 650_300, cache_read_input_tokens: 92_100, output_tokens: 900 },
          total_input_tokens: 742_900,
          total_output_tokens: 900,
        },
      },
      160,
      null,
    );
    expect(cold).toContain("● Cache cold / 1h rewrite ≈742.0K");
    expect(cold).toContain("Hit 12.3% · 1h TTL expired");
  });

  test("Simplified Chinese labels", async () => {
    const [session, cache, levels] = await render({ session_id: "sid-cn", transcript_path: "" }, 160, "zh-CN");
    expect(cache).toContain("● 缓存 热 剩 58m / 1h");
    expect(cache).toContain("命中 99.7% 读 386.2K · 写 858");
    expect(levels).toContain("上下文");
    expect(session).not.toContain("累計");
  });

  test("draws the cost, the cache countdown, the hit rate and the levels", async () => {
    const [session, cache, levels] = await render();
    expect(session).toContain("[Opus 5.5 (1M context)]");
    expect(session).toContain("≈$17.55");
    expect(session).toContain("1h 11m");
    expect(session).toContain("e114a7c3");
    expect(cache).toContain("● 快取 暖 剩 58m / 1h");
    expect(cache).toContain("命中 99.7% 讀 386.2K · 寫 858");
    expect(cache).not.toContain("100%");
    expect(levels).toContain("38.8% 387.6K/1M");
    expect(levels).toContain("5h");
    expect(levels).toContain("1h 22m");
    expect(levels).toContain("91% 2d 15h");
  });

  test("every row is spread over the same width, inside the terminal's", async () => {
    // Outside a repository the git row is the folder alone, which has nothing to spread.
    const rows = (await render()).slice(0, 3);
    const widths = rows.map(cells);
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeLessThanOrEqual(160 - 4);
  });

  test("a narrow terminal drops the secondary figures before cutting", async () => {
    const [, cache, levels] = await render({}, 80);
    expect(cache).toContain("命中 99.7%");
    expect(cache).not.toContain("讀 386.2K");
    expect(levels).not.toContain("387.6K/1M");
    // A calm limit loses its reset time; one under pressure keeps it.
    expect(levels).not.toContain("1h 22m");
    expect(levels).toContain("2d 15h");
  });

  test("a cold cache names what the next request rewrites, and a miss its cause", async () => {
    const [, cache] = await render({
      prompt_cache: { warm: false, ttl: "1h", expires_at: null, recache_tokens_if_cold: 742_000, last_miss_cause: { causes: ["ttl_expired_1h"] } },
      context_window: {
        used_percentage: 74,
        remaining_percentage: 26,
        context_window_size: 1_000_000,
        current_usage: { input_tokens: 500, cache_creation_input_tokens: 650_300, cache_read_input_tokens: 92_100, output_tokens: 900 },
        total_input_tokens: 742_900,
        total_output_tokens: 900,
      },
    });
    expect(cache).toContain("● 快取 冷 / 1h 重寫 ≈742.0K");
    expect(cache).toContain("▱▱▱▱▱▱ ▱▱▱▱▱▱ ▱▱▱▱▱▱ ▱▱▱▱▱▱");
    expect(cache).toContain("命中 12.3% · 1h 逾時");
  });

  test("a fresh session draws dashes, not zeros", async () => {
    const [session, cache, levels] = await render({
      prompt_cache: undefined,
      rate_limits: undefined,
      cost: { total_cost_usd: 0, total_duration_ms: 3_000, total_api_duration_ms: 0, total_lines_added: 0, total_lines_removed: 0 },
      context_window: { used_percentage: null, remaining_percentage: null, context_window_size: 1_000_000, current_usage: null, total_input_tokens: 0, total_output_tokens: 0 },
    });
    expect(session).not.toContain("累計");
    expect(cache).toContain("○ 快取 —");
    expect(cache).toContain("命中 —");
    expect(levels).toContain("— / 1M");
  });

  test("a narrow terminal keeps the cost and the total, dropping the duration and the ID", async () => {
    const main = join(dir, "s6.jsonl");
    writeFileSync(main, response("a", 1_000_000) + response("b", 2_000_000));
    const rows = await render({ session_id: "sid-6", transcript_path: main }, 60);
    expect(rows[0]).toContain("≈$17.55");
    expect(rows[0]).toContain("累計 3.00M");
    expect(rows[0]).not.toContain("1h 11m");
    for (const row of rows) expect(cells(row)).toBeLessThanOrEqual(56);
  });

  test("a model name too long for the terminal is cut cleanly", async () => {
    process.env.COLUMNS = "120";
    const out = await new StatusLineRenderer(
      input({ model: { id: "m", display_name: "x".repeat(150) } }) as never,
      NOW,
    ).render();
    const first = out.split("\n")[0]!;
    expect(cells(plain(first))).toBeLessThanOrEqual(116);
    expect(plain(first).endsWith("...")).toBe(true);
    // No escape sequence is left open by the cut.
    expect(first).not.toMatch(/\x1b\[[0-9;]*\.\.\./);
  });

  test("usage reported as all zeros after /compact reads as no reading", async () => {
    const [, cache, levels] = await render({
      context_window: {
        used_percentage: null,
        remaining_percentage: null,
        context_window_size: 1_000_000,
        current_usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 },
        total_input_tokens: 0,
        total_output_tokens: 0,
      },
      prompt_cache: { warm: false, ttl: "1h", expires_at: null, last_miss_at: sec(-MIN), last_miss_cause: { causes: ["ttl_expired_1h"] } },
    });
    expect(cache).toContain("命中 —");
    expect(cache).not.toContain("逾時");
    expect(levels).toContain("— / 1M");
  });

  test("an old miss's cause stays off a low hit that was no miss", async () => {
    const lowHit = {
      used_percentage: 20,
      remaining_percentage: 80,
      context_window_size: 1_000_000,
      current_usage: { input_tokens: 3, cache_creation_input_tokens: 180_000, cache_read_input_tokens: 15_000, output_tokens: 400 },
      total_input_tokens: 195_003,
      total_output_tokens: 400,
    };
    const cause = { causes: ["ttl_expired_1h"] };
    // The last request (an hour before the expiry) came long after the miss.
    const [, stale] = await render({
      context_window: lowHit,
      prompt_cache: { warm: true, ttl: "1h", expires_at: sec(60 * MIN), last_miss_at: sec(-3 * 60 * MIN), last_miss_cause: cause },
    });
    expect(stale).toContain("命中 7.6%");
    expect(stale).not.toContain("逾時");
    // The miss was the last request itself.
    const [, fresh] = await render({
      context_window: lowHit,
      prompt_cache: { warm: true, ttl: "1h", expires_at: sec(60 * MIN), last_miss_at: sec(0), last_miss_cause: cause },
    });
    expect(fresh).toContain("命中 7.6% · 1h 逾時");
  });

  test("a rate-limit window with no reading is left out rather than breaking the line", async () => {
    const [, , levels] = await render({
      rate_limits: { five_hour: null, seven_day: { used_percentage: 33 } },
    });
    expect(levels).not.toContain("5h");
    expect(levels).toContain("7d");
    expect(levels).toContain("33%");
    expect(levels).not.toContain("即將重置");
  });

  test("the session's token total stands beside its cost", async () => {
    const main = join(dir, "s5.jsonl");
    writeFileSync(main, response("a", 1_000_000) + response("b", 2_000_000));
    const [session] = await render({ session_id: "sid-5", transcript_path: main });
    expect(session).toContain("累計 3.00M");
  });

  test("the git row spreads over the width and cuts long names with an ellipsis", async () => {
    const repo = join(dir, "a-folder-with-a-really-long-name-for-the-test");
    mkdirSync(repo);
    const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, ...args], { stdout: "pipe", stderr: "pipe" });
    git("init", "-q", "-b", "dev/a-very-long-branch-name-that-does-not-fit-in-the-row-at-all");
    writeFileSync(join(repo, "a.txt"), "one\ntwo\n");
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "init");
    writeFileSync(join(repo, "a.txt"), "one\nTWO\nthree\n");

    const rows = await render({ cwd: repo, workspace: { current_dir: repo, project_dir: repo }, session_id: "sid-git" }, 80);
    const gitRow = rows[3]!;
    expect(gitRow).toMatch(/^\[a-f.*\.\.\.\]/);
    expect(gitRow).toContain("🌿 dev/a-very-long-branch");
    expect(gitRow).toContain("...");
    expect(gitRow).toContain("~1file(+2 -1)");
    // Spread: the git row ends where the rows above it end.
    expect(gitRow.endsWith("~1file(+2 -1)")).toBe(true);
    expect(cells(gitRow)).toBe(cells(rows[0]!));
  });

  test("a short folder name keeps its letters when the branch takes the cut", async () => {
    const repo = join(dir, "api");
    mkdirSync(repo);
    const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, ...args], { stdout: "pipe", stderr: "pipe" });
    git("init", "-q", "-b", "dev/a-very-long-branch-name-that-does-not-fit-in-the-row-at-all");
    writeFileSync(join(repo, "a.txt"), "one\n");
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "init");
    writeFileSync(join(repo, "a.txt"), "two\n");

    const rows = await render({ cwd: repo, workspace: { current_dir: repo, project_dir: repo }, session_id: "sid-api" }, 80);
    expect(rows[3]).toStartWith("[api]");
    expect(rows[3]).toContain("...");
  });
});
