import { Platform } from "react-native";
import { EXACT, TEMPLATES } from "./dictionary";
import { EXTRA_EXACT, EXTRA_TEMPLATES, WEB_EXACT } from "./extra";
import { createTranslator, type Translator } from "./translate";

// 只有这里碰网页元素（DOM）。桌面版、网页版 Platform.OS 是 "web"；手机原生 App 直接什么都不做。
// tsconfig 故意不带 DOM 类型，这里用到的网页对象统一按 any 处理，全部包在 try/catch 里。
// 铁律：只换界面文字；对话内容、代码、命令行、输入框一律不碰；出错就停手并把改过的字还原。

/* eslint-disable @typescript-eslint/no-explicit-any */
type DomNode = any;

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const ATTRS = ["placeholder", "title"] as const;
const MAX_ERRORS = 10;
const PRUNE_AT = 4000;

// 这些区域里的字一律不碰：AI 回复、你发的消息、代码、终端、编辑器、文件预览、AI 提的问题和计划
const CONTENT_ZONES = [
  "pre",
  "code",
  "kbd",
  "samp",
  "script",
  "style",
  "noscript",
  "template",
  "webview",
  "iframe",
  ".xterm",
  ".cm-editor",
  ".monaco-editor",
  "[translate='no']",
  ".notranslate",
  "[data-paseo-zh-skip]",
  "[data-testid='assistant-message']",
  "[data-testid='user-message']",
  "[data-testid='markdown-preview-frame']",
  "[data-testid='markdown-front-matter']",
  "[data-testid='file-mode-source']",
  "[data-testid='file-mode-preview']",
  "[data-testid='file-html-preview']",
  "[data-testid='image-file-preview']",
  "[data-testid='composer-readonly-content']",
  "[data-testid='chat-outline-preview']",
  "[data-testid='question-form-card']",
  "[data-testid='permission-request-question']",
  "[data-testid='permission-plan-card']",
  "[data-testid='timeline-plan-card']",
  "[data-testid='turn-summary']",
  "[data-testid='provider-update-output']",
  "[data-testid='root-error-boundary-details']",
].join(",");
// 输入框本身：里面的字不碰，但占位提示（placeholder）可以换
const INPUT_ZONES = "textarea,input,[contenteditable]:not([contenteditable='false'])";
const TEXT_ZONES = `${CONTENT_ZONES},${INPUT_ZONES}`;
// 对话区里只做整句替换，不用带变量的句式，免得误伤工具调用里的文件名、命令
const CHAT_ZONE = "[data-testid='agent-chat-scroll']";
// 等宽字体显示的多半是代码、命令、路径、模型 ID，跳过
const MONO_FONT = /mono|consol|courier|menlo|monaco|code\b/i;

interface TextRecord {
  original: string;
  applied: string;
}

interface Running {
  count: number;
  stop: () => void;
}

const GLOBAL_KEY = "__paseoZhCnTranslator";

export function startTranslator(): () => void {
  if (Platform.OS !== "web") return () => {};
  const g = globalThis as any;
  const doc = g.document;
  if (!doc || typeof g.MutationObserver !== "function" || typeof g.getComputedStyle !== "function") return () => {};

  // 连了几台电脑时，插件前端会被加载多次；只跑一份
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

  const translator: Translator = createTranslator([...EXACT, ...EXTRA_EXACT, ...WEB_EXACT], [...TEMPLATES, ...EXTRA_TEMPLATES]);
  const textRecords = new Map<DomNode, TextRecord>();
  const attrRecords = new Map<DomNode, Map<string, TextRecord>>();
  const monoCache = new WeakMap<object, boolean>();
  let errors = 0;
  let stopped = false;
  let observer: any = null;
  let startTimer: any = null;

  const isMono = (el: DomNode): boolean => {
    const cached = monoCache.get(el);
    if (cached !== undefined) return cached;
    let mono = false;
    try {
      mono = MONO_FONT.test(String(g.getComputedStyle(el).fontFamily ?? ""));
    } catch {
      mono = false;
    }
    monoCache.set(el, mono);
    return mono;
  };

  const prune = () => {
    if (textRecords.size > PRUNE_AT) for (const n of textRecords.keys()) if (!n.isConnected) textRecords.delete(n);
    if (attrRecords.size > PRUNE_AT) for (const n of attrRecords.keys()) if (!n.isConnected) attrRecords.delete(n);
  };

  const processText = (node: DomNode) => {
    const value: string | null = node.nodeValue;
    if (!value) return;
    const rec = textRecords.get(node);
    if (rec && rec.applied === value) return;
    const hit = translator.translate(value, true);
    if (!hit) return;
    const parent = node.parentElement;
    if (!parent || parent.closest(TEXT_ZONES)) return;
    if (hit.viaTemplate && parent.closest(CHAT_ZONE)) return;
    if (isMono(parent)) return;
    textRecords.set(node, { original: value, applied: hit.text });
    node.nodeValue = hit.text;
  };

  const processAttr = (el: DomNode, name: string) => {
    const value: string | null = el.getAttribute(name);
    if (!value) return;
    const recs = attrRecords.get(el);
    const rec = recs?.get(name);
    if (rec && rec.applied === value) return;
    const hit = translator.translate(value, true);
    if (!hit || el.closest(CONTENT_ZONES)) return;
    if (hit.viaTemplate && el.closest(CHAT_ZONE)) return;
    const map = recs ?? new Map<string, TextRecord>();
    map.set(name, { original: value, applied: hit.text });
    attrRecords.set(el, map);
    el.setAttribute(name, hit.text);
  };

  const processTree = (root: DomNode) => {
    if (root.nodeType === TEXT_NODE) return processText(root);
    if (root.nodeType !== ELEMENT_NODE) return;
    if (root.closest(CONTENT_ZONES)) return;
    for (const name of ATTRS) if (root.hasAttribute(name)) processAttr(root, name);
    const NodeFilter = g.NodeFilter;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n: DomNode) =>
        n.nodeType === ELEMENT_NODE && n.matches(CONTENT_ZONES) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    let n = walker.nextNode();
    while (n) {
      if (n.nodeType === TEXT_NODE) processText(n);
      else for (const name of ATTRS) if (n.hasAttribute(name)) processAttr(n, name);
      n = walker.nextNode();
    }
  };

  const restore = () => {
    for (const [node, rec] of textRecords) {
      try {
        if (node.nodeValue === rec.applied) node.nodeValue = rec.original;
      } catch {
        // 节点已经不在了，不用管
      }
    }
    for (const [el, recs] of attrRecords) {
      for (const [name, rec] of recs) {
        try {
          if (el.getAttribute(name) === rec.applied) el.setAttribute(name, rec.original);
        } catch {
          // 同上
        }
      }
    }
    textRecords.clear();
    attrRecords.clear();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      if (startTimer) g.clearTimeout(startTimer);
      observer?.disconnect();
    } catch {
      // 忽略
    }
    restore();
    if (g[GLOBAL_KEY] === running) delete g[GLOBAL_KEY];
  };

  const guard = (fn: () => void) => {
    if (stopped) return;
    try {
      fn();
    } catch (error) {
      errors++;
      if (errors >= MAX_ERRORS) {
        try {
          g.console?.warn?.("[界面汉化] 出错太多，已停止并还原界面", error);
        } catch {
          // 忽略
        }
        stop();
      }
    }
  };

  const onMutations = (mutations: any[]) =>
    guard(() => {
      for (const m of mutations) {
        if (m.type === "characterData") processText(m.target);
        else if (m.type === "attributes") processAttr(m.target, m.attributeName);
        else for (const added of m.addedNodes) processTree(added);
      }
      prune();
    });

  const begin = () =>
    guard(() => {
      const body = doc.body;
      if (!body) {
        startTimer = g.setTimeout(begin, 200);
        return;
      }
      observer = new g.MutationObserver(onMutations);
      observer.observe(body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...ATTRS],
      });
      processTree(body);
    });

  const running: Running = { count: 1, stop };
  g[GLOBAL_KEY] = running;
  begin();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    running.count--;
    if (running.count <= 0) stop();
  };
}
