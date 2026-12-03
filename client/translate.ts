// 纯文字对照逻辑：不碰界面、不碰文件，方便单独测试。
import { SKILL_PREFIXES } from "./skills";
// 只做「整段完全一致」的替换；带 {{变量}} 的句式按固定文字匹配，变量部分原样搬过去。

export type Pair = readonly [string, string];

export interface TranslateResult {
  text: string;
  viaTemplate: boolean;
}

export interface Translator {
  translate(text: string, allowTemplates: boolean): TranslateResult | null;
  readonly exactCount: number;
  readonly templateCount: number;
}

interface Compiled {
  re: RegExp;
  names: string[];
  target: string;
  prefix: string;
  suffix: string;
  anchor: string;
}

// 界面上的按钮、菜单、提示一般很短；太长的多半是内容，直接跳过
const MAX_LEN = 600;

// Paseo 代码里拼出来的时间（不走语言包）：「5m ago」「Dec 2」。只认整段完全是这种格式的
const UNIT: Record<string, string> = { s: "秒前", m: "分钟前", h: "小时前", d: "天前", w: "周前", mo: "个月前", y: "年前" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const RULES: Array<readonly [RegExp, (m: RegExpExecArray) => string]> = [
  [/^(\d+)\s?(s|m|h|d|w|mo|y) ago$/, (m) => `${m[1]} ${UNIT[m[2]]}`],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})$/, (m) => `${MONTHS.indexOf(m[1]) + 1}月${m[2]}日`],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/, (m) => `${m[3]}年${MONTHS.indexOf(m[1]) + 1}月${m[2]}日`],
];
// 用时：「4m 31s」「1h 2m」「14s」→ 中文；Paseo 自带中文「工作了 14s」里的用时也换掉
function durationZh(d: string): string | null {
  const m = /^(?:(\d+)h)?\s?(?:(\d+)m)?\s?(?:(\d+)s)?$/.exec(d.trim());
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return `${m[1] ? `${m[1]}小时` : ""}${m[2] ? `${m[2]}分` : ""}${m[3] ? `${m[3]}秒` : ""}`;
}
RULES.push(
  [/^(\d+h\s?\d+m|\d+m\s?\d+s|\d+h|\d+s)$/, (m) => durationZh(m[1]) ?? m[1]],
  [/^工作了 (\S+(?: \S+)?)$/, (m) => `工作了 ${durationZh(m[1]) ?? m[1]}`],
);

// Claude Code 的权限提示：整句换成说人话的中文，路径原样保留。只认这几种固定句式。
const SENTENCE_HINT = /Claude requested permissions|resolves through a symlink|outside the allowed working directories/;
const NET_REASON = /, which (?:appears to be a UNC (?:path|pattern)|is under [^.]*?|contains a suspicious Windows path pattern)[^.]*\./;
const SENTENCES: ReadonlyArray<readonly [RegExp, (...g: string[]) => string]> = [
  [/Claude requested permissions to edit (.+?) which is a sensitive file\./g, (_, p) => `Claude 想修改 ${p}。这是受保护的位置（Claude 自己的设置或记忆文件夹之类），所以每次都要你点头。`],
  [/Claude requested permissions to write to (.+?), but you haven't granted it yet\./g, (_, p) => `Claude 想写入 ${p}，你之前没允许过，所以先问你。`],
  [/Claude requested permissions to read from (.+?), but you haven't granted it yet\./g, (_, p) => `Claude 想读取 ${p}，你之前没允许过，所以先问你。`],
  [/Claude requested permissions to use (.+?), but you haven't granted it yet\./g, (_, t) => `Claude 想使用「${t}」这个工具，你之前没允许过，所以先问你。`],
  [/Claude requested permissions to (\w+) (.+?), but you haven't granted it yet\./g, (_, a, p) => `Claude 想对 ${p} 做「${a}」操作，你之前没允许过，所以先问你。`],
  [new RegExp(`Claude requested permissions to (?:read from|write to|glob) (.+?)${NET_REASON.source}`, "g"), (_, p) => `Claude 想访问 ${p}。这个路径可能会连到网络或远程位置，需要你手动确认。`],
  [/(^|[.。]\s*)([^。]+?) resolves through a symlink to (.+?), which is outside the allowed working directories\.?/g, (_, lead, a, b) => `${lead}（补充：${a} 其实是个"快捷方式"，真正指向 ${b}，那里不在 Claude 能随便改的文件夹范围内。）`],
  [/(^|[.。]\s*)([^。]+?) resolves through a symlink to (\S+)/g, (_, lead, a, b) => `${lead}${a} 其实是个"快捷方式"，真正指向 ${b}`],
  [/\[\+(\d+) chars\]/g, (_, n) => `[省略 ${n} 个字]`],
  [/, which is outside the allowed working directories\.?/g, () => `，这里不在 Claude 能随便改的文件夹范围内。`],
];
function translateSentences(t: string): string | null {
  if (!SENTENCE_HINT.test(t)) return null;
  let out = t;
  for (const [re, fn] of SENTENCES) out = out.replace(re, fn as (...a: string[]) => string);
  return out === t ? null : out;
}

const PLACEHOLDER = /\{\{\s*([^}]+?)\s*\}\}/g;
const LATIN = /[A-Za-z]/;

function varName(raw: string): string {
  return raw.split(",")[0].trim();
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function compileTemplate(src: string, target: string): Compiled | null {
  const names: string[] = [];
  const literals: string[] = [];
  let pattern = "^";
  let last = 0;
  for (const m of src.matchAll(PLACEHOLDER)) {
    const index = m.index ?? 0;
    const literal = src.slice(last, index);
    literals.push(literal);
    pattern += escapeRe(literal) + "([\\s\\S]+?)";
    names.push(varName(m[1]));
    last = index + m[0].length;
  }
  if (names.length === 0) return null;
  const tail = src.slice(last);
  literals.push(tail);
  pattern += escapeRe(tail) + "$";
  const anchor = literals.reduce((a, b) => (b.trim().length > a.length ? b.trim() : a), "");
  if (!anchor) return null;
  try {
    return { re: new RegExp(pattern), names, target, prefix: literals[0], suffix: tail, anchor };
  } catch {
    return null;
  }
}

export function createTranslator(exact: ReadonlyArray<Pair>, templates: ReadonlyArray<Pair>): Translator {
  const map = new Map<string, string>();
  for (const [s, d] of exact) map.set(s, d);

  const byFirst = new Map<string, Compiled[]>();
  const noPrefix: Compiled[] = [];
  let templateCount = 0;
  for (const [s, d] of templates) {
    const c = compileTemplate(s, d);
    if (!c) continue;
    templateCount++;
    if (c.prefix) {
      const k = c.prefix[0];
      const list = byFirst.get(k);
      if (list) list.push(c);
      else byFirst.set(k, [c]);
    } else {
      noPrefix.push(c);
    }
  }

  function fill(c: Compiled, m: RegExpExecArray): string {
    const values = new Map<string, string>();
    c.names.forEach((n, i) => {
      if (!values.has(n)) values.set(n, m[i + 1]);
    });
    return c.target.replace(PLACEHOLDER, (all, raw: string) => values.get(varName(raw)) ?? all);
  }

  function tryList(list: Compiled[] | undefined, t: string): string | null {
    if (!list) return null;
    for (const c of list) {
      if (!t.startsWith(c.prefix) || !t.endsWith(c.suffix) || !t.includes(c.anchor)) continue;
      const m = c.re.exec(t);
      if (m) return fill(c, m);
    }
    return null;
  }

  return {
    exactCount: map.size,
    templateCount,
    translate(text, allowTemplates) {
      if (!text || !LATIN.test(text)) return null;
      // 技能说明：按开头认，整段换成中文
      if (text.length > 30 && text.length <= 4000) {
        const head = text.trimStart();
        for (const [k, v] of SKILL_PREFIXES) if (head.startsWith(k)) return { text: v, viaTemplate: false };
      }
      if (text.length > MAX_LEN) {
        // 太长的一般是内容；只有 Claude 权限提示这种固定句式例外
        if (text.length > 4000) return null;
        const hit = translateSentences(text);
        return hit === null ? null : { text: hit, viaTemplate: false };
      }
      const t = text.trim();
      if (!t) return null;
      let out = map.get(t) ?? translateSentences(t) ?? undefined;
      let viaTemplate = false;
      if (out === undefined) {
        for (const [re, fn] of RULES) {
          const m = re.exec(t);
          if (m) {
            out = fn(m);
            break;
          }
        }
      }
      if (out === undefined && allowTemplates) {
        const hit = tryList(byFirst.get(t[0]), t) ?? tryList(noPrefix, t);
        if (hit !== null) {
          out = hit;
          viaTemplate = true;
        }
      }
      if (out === undefined || out === t) return null;
      const lead = text.slice(0, text.length - text.trimStart().length);
      const trail = text.slice(text.trimEnd().length);
      return { text: lead + out + trail, viaTemplate };
    },
  };
}
