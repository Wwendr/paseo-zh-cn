// 人工补充的翻译（不会被自动生成的 dictionary.ts 覆盖）。
// 主要是 Paseo 安装包语言包里没有、但界面上会出现的英文，比如额度插件显示的文字。
export const EXTRA_EXACT: ReadonlyArray<readonly [string, string]> = [
  ["Extra usage", "额外用量"],
  ["Ultracode", "Ultracode（大任务自动规划）"],
  // Claude 工具名（权限确认卡片的标题）
  ["Write", "写文件"],
  ["MultiEdit", "批量改文件"],
  ["Bash", "运行命令"],
  // 上下文窗口弹窗里的用量行
  ["Tokens", "Token 用量"],
  ["Cache (last turn)", "缓存命中（上一轮）"],
  ["Cost", "费用"],
  // 手机 App 自带中文里漏翻的
  ["新建 workspace", "新建工作区"],
];
export const EXTRA_TEMPLATES: ReadonlyArray<readonly [string, string]> = [
  ["Weekly · {{name}}", "每周 · {{name}}"],
];

// Codex 输入栏的桌面悬浮提示和说明由客户端及守护进程生成。
export const WEB_EXACT: ReadonlyArray<readonly [string, string]> = [
  ["Toggle plan mode", "切换计划模式"],
  ["Switch Codex into planning-only collaboration mode", "让 Codex 切换到仅制定计划的模式"],
  ["Select speed", "选择速度"],
  ["Choose processing speed. Faster tiers increase usage.", "选择处理速度。速度越快，用量越高。"],
  ["Speed: Normal", "速度：普通档"],
  ["Speed: Fast", "速度：快速档"],
  ["Speed: Ultrafast", "速度：极速档"],
  ["Speed: Flex", "速度：灵活档"],
];
