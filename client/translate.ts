// 纯文字对照逻辑：不碰界面、不碰文件，方便单独测试。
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
const RULES: ReadonlyArray<readonly [RegExp, (m: RegExpExecArray) => string]> = [
  [/^(\d+)\s?(s|m|h|d|w|mo|y) ago$/, (m) => `${m[1]} ${UNIT[m[2]]}`],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})$/, (m) => `${MONTHS.indexOf(m[1]) + 1}月${m[2]}日`],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/, (m) => `${m[3]}年${MONTHS.indexOf(m[1]) + 1}月${m[2]}日`],
];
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
      if (!text || text.length > MAX_LEN || !LATIN.test(text)) return null;
      const t = text.trim();
      if (!t) return null;
      let out = map.get(t);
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
