import { EXACT, TEMPLATES } from "./dictionary";
import { EXTRA_EXACT, EXTRA_TEMPLATES } from "./extra";
import { createTranslator } from "./translate";

// 手机 App（iOS / Android）用：手机上没有网页元素可改，所以在 App 画界面那一步拦一下——
// 凡是要画成「文字」(Text) 的英文，和对照表一字不差就换成中文；输入框只换占位提示。
// 做法：App 和插件共用同一份 react/jsx-runtime，把它的 jsx / jsxs 包一层。
// 铁律：出错就原样放行；停用时把原来的函数还回去。
// 手机上分不清哪块是 AI 回复，所以：可选中的文字（AI 回复、消息一般可选中）不碰、等宽字体不碰、
// 带变量的句式只用在短的单行文字上。

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const require: (id: string) => any;

const MONO_FONT = /mono|consol|courier|menlo|monaco|code\b/i;
const TEMPLATE_MAX = 60;
const CACHE_MAX = 5000;
const MAX_ERRORS = 20;
const GLOBAL_KEY = "__paseoZhCnNative";

// 状态记录：给「设置 → 界面汉化」页面看，方便排查手机上有没有生效
export const nativeDiag = {
  started: false,
  patched: [] as string[],
  translated: 0,
  probes: 0,
  fiberFound: false,
  i18nFound: false,
  refreshedAt: "",
  lastError: "",
  seen: "",
};
let refreshFromHook: ((inst: any) => boolean) | null = null;
/** 用某个界面元素的 ref 让整个界面重画一次。返回是否成功找到多语言对象。 */
export function refreshFrom(inst: any): boolean {
  return refreshFromHook ? refreshFromHook(inst) : false;
}

interface Running {
  count: number;
  stop: () => void;
}

export function startNativeTranslator(): () => void {
  const g = globalThis as any;
  const existing: Running | undefined = g[GLOBAL_KEY];
  if (existing) {
    existing.count++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      existing.count--;
      if (existing.count <= 0) existing.stop();
    };
  }

  const RN = require("react-native");
  const runtime = require("react/jsx-runtime");
  const React = require("react");
  const TextComp = RN?.Text;
  const TextInputComp = RN?.TextInput;
  if (!runtime || !TextComp) return () => {};

  nativeDiag.started = true;
  const translator = createTranslator([...EXACT, ...EXTRA_EXACT], [...TEMPLATES, ...EXTRA_TEMPLATES]);
  const cache = new Map<string, string | null>();
  let errors = 0;
  let stopped = false;

  const tr = (s: string): string | null => {
    // 临时排查：把 Ultracode 显示成状态
    if (s === "Ultracode") {
      const d = nativeDiag;
      return `Ultracode [试探${d.probes} 树${d.fiberFound ? "有" : "无"} 语言${d.i18nFound ? "有" : "无"} 重画${d.refreshedAt || "无"} 译${d.translated} 见${d.seen || "无"} ${d.lastError}]`;
    }
    const hit0 = cache.get(s);
    if (hit0 !== undefined) return hit0;
    const allowTemplates = s.length <= TEMPLATE_MAX && !s.includes("\n");
    const hit = translator.translate(s, allowTemplates);
    const out = hit ? hit.text : null;
    if (out !== null) nativeDiag.translated++;
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(s, out);
    return out;
  };

  const isMono = (style: any): boolean => {
    try {
      const flat = RN.StyleSheet?.flatten?.(style);
      return !!flat && typeof flat.fontFamily === "string" && MONO_FONT.test(flat.fontFamily);
    } catch {
      return false;
    }
  };

  const fixText = (props: any): any => {
    const children = props.children;
    try {
      const flat = typeof children === "string" ? children : Array.isArray(children) ? children.map((c: any) => (typeof c === "string" || typeof c === "number" ? String(c) : `<${typeof c}>`)).join("|") : `<${typeof children}>`;
      if (/Workspaces/.test(flat)) {
        let ff = "";
        try {
          ff = String(RN.StyleSheet?.flatten?.(props.style)?.fontFamily ?? "");
        } catch {
          ff = "?";
        }
        nativeDiag.seen = `${JSON.stringify(flat)} sel=${String(props.selectable)} font=${ff}`;
      }
    } catch {
      // 忽略
    }
    if (children == null || props.selectable === true) return props;
    if (typeof children === "string") {
      const out = tr(children);
      if (out === null || isMono(props.style)) return props;
      return { ...props, children: out };
    }
    if (Array.isArray(children) && children.length > 0) {
      // 全是文字/数字（比如 {n} + " agents"）：拼起来整句对照
      if (children.every((c) => typeof c === "string" || typeof c === "number")) {
        const out = tr(children.join(""));
        if (out === null || isMono(props.style)) return props;
        return { ...props, children: out };
      }
      // 混着别的东西：只换单独一段的文字
      let changed = false;
      const next = children.map((c) => {
        if (typeof c !== "string") return c;
        const out = tr(c);
        if (out === null) return c;
        changed = true;
        return out;
      });
      if (!changed || isMono(props.style)) return props;
      return { ...props, children: next };
    }
    return props;
  };

  const fixInput = (props: any): any => {
    const p = props.placeholder;
    if (typeof p !== "string") return props;
    const out = tr(p);
    return out === null ? props : { ...props, placeholder: out };
  };

  // 插件加载前已经画好的界面被缓存着，不会自己重画，英文会一直留着。
  // 办法：借一个文字的 ref 找到界面树，往上找到 Paseo 的多语言对象（i18n），
  // 发一次「语言已切换」通知（语言不变），让所有界面重画一遍。只做一次。
  let refreshed = false;
  let probes = 0;
  const findFiber = (inst: any): any => {
    if (!inst || typeof inst !== "object") return null;
    const direct = inst.__internalInstanceHandle ?? inst._internalInstanceHandle ?? inst._internalFiberInstanceHandleDEV;
    if (direct && typeof direct === "object" && "return" in direct) return direct;
    for (const sym of Object.getOwnPropertySymbols(inst)) {
      const v = inst[sym];
      if (v && typeof v === "object" && "return" in v && "tag" in v) return v;
    }
    return null;
  };
  const tryRefresh = (inst: any, force: boolean): boolean => {
    if ((!force && refreshed) || stopped || !inst) return false;
    try {
      let f = findFiber(inst);
      if (f) nativeDiag.fiberFound = true;
      let depth = 0;
      while (f && depth < 5000) {
        const i18n = f.memoizedProps?.i18n ?? f.memoizedProps?.value?.i18n;
        if (i18n && typeof i18n.emit === "function" && typeof i18n.language === "string") {
          refreshed = true;
          nativeDiag.i18nFound = true;
          g.setTimeout(() => {
            try {
              if (!stopped) {
                i18n.emit("languageChanged", i18n.language);
                nativeDiag.refreshedAt = new Date().toLocaleTimeString();
              }
            } catch (error) {
              nativeDiag.lastError = String(error);
            }
          }, 0);
          return true;
        }
        f = f.return;
        depth++;
      }
    } catch (error) {
      nativeDiag.lastError = String(error);
    }
    return false;
  };
  const onProbe = (inst: any) => {
    tryRefresh(inst, false);
  };
  refreshFromHook = (inst: any) => tryRefresh(inst, true);
  const probe = (props: any): any => {
    if (refreshed || probes >= 50) return props;
    const orig = props.ref;
    // App 自己的 ref 只认函数或 { current } 两种；别的形式不碰
    if (orig != null && typeof orig !== "function" && !(typeof orig === "object" && "current" in orig)) return props;
    probes++;
    nativeDiag.probes = probes;
    const chained = (inst: any) => {
      onProbe(inst);
      if (typeof orig === "function") return orig(inst);
      if (orig) orig.current = inst;
      return undefined;
    };
    return { ...props, ref: chained };
  };

  const fix = (type: any, props: any): any => {
    if (stopped || !props || typeof props !== "object") return props;
    if (type !== TextComp && type !== TextInputComp) return props;
    try {
      return type === TextComp ? probe(fixText(props)) : fixInput(props);
    } catch (error) {
      errors++;
      if (errors >= MAX_ERRORS) {
        try {
          g.console?.warn?.("[界面汉化] 出错太多，已停止", error);
        } catch {
          // 忽略
        }
        stop();
      }
      return props;
    }
  };

  const patched: Array<[any, string, any]> = [];
  const patch = (obj: any, name: string, wrapFor: (orig: any) => any) => {
    try {
      const orig = obj?.[name];
      if (typeof orig !== "function") return;
      const wrapped = wrapFor(orig);
      obj[name] = wrapped;
      if (obj[name] === wrapped) {
        patched.push([obj, name, orig]);
        nativeDiag.patched.push(name);
      }
    } catch {
      // 只读的就算了
    }
  };

  const jsxWrap = (orig: any) =>
    function (this: any, type: any, props: any, ...rest: any[]) {
      return orig.call(this, type, fix(type, props), ...rest);
    };
  // App 交给插件的可能是「复印件」（打包工具的兼容包装），原件挂在 .default 上；两份都改
  const targets = (mod: any, key: string): any[] => {
    const out: any[] = [];
    for (const m of [mod, mod?.default]) {
      if (m && typeof m === "object" && typeof m[key] === "function" && !out.includes(m)) out.push(m);
    }
    return out;
  };
  for (const rt of targets(runtime, "jsx")) {
    patch(rt, "jsx", jsxWrap);
    patch(rt, "jsxs", jsxWrap);
    patch(rt, "jsxDEV", jsxWrap);
  }
  for (const r of targets(React, "createElement")) patch(r, "createElement", (orig: any) =>
    function (this: any, type: any, props: any, ...rest: any[]) {
      // createElement 的文字子节点在后面的参数里
      if (!stopped && type === TextComp && rest.length > 0 && !(props && props.children !== undefined)) {
        const merged = fix(type, { ...(props ?? {}), children: rest.length === 1 ? rest[0] : rest });
        if (merged !== null && typeof merged === "object" && merged.children !== (rest.length === 1 ? rest[0] : rest)) {
          return orig.call(this, type, merged);
        }
        return orig.call(this, type, props, ...rest);
      }
      return orig.call(this, type, fix(type, props), ...rest);
    },
  );

  function stop() {
    if (stopped) return;
    stopped = true;
    refreshFromHook = null;
    for (const [obj, name, orig] of patched) {
      try {
        obj[name] = orig;
      } catch {
        // 忽略
      }
    }
    patched.length = 0;
    cache.clear();
    if (g[GLOBAL_KEY] === running) delete g[GLOBAL_KEY];
  }

  const running: Running = { count: 1, stop };
  g[GLOBAL_KEY] = running;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    running.count--;
    if (running.count <= 0) stop();
  };
}
