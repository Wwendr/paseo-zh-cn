// 技能（skill）说明：输入 / 弹出的列表里，把英文说明换成一句好懂的中文。
// 按英文说明的「开头」来认：技能更新后说明后半段变了也认得出；开头也变了就保持英文。
// 只换显示，不动技能文件本身（技能文件是给 AI 看的，改了会影响它判断什么时候用）。
export const SKILL_PREFIXES: ReadonlyArray<readonly [string, string]> = [
  // 浏览器 / 操作电脑
  ["When you need a browser, read this Skill by default", "【浏览器】用 ego lite 帮你开网页、点按钮、填表、截图、抓网页内容"],
  ["Drives the GUI of a local app window", "【操作电脑】在后台操作电脑上的软件窗口（点击、输入、截图），不抢你的鼠标"],
  ["Run work in separate Orca worker agents", "【分派】在 Orca 里派多个「工人」智能体分头干活，再收结果"],
  ["Read this skill before the first step that uses the built-in browser", "【浏览器】Claude 桌面版自带的浏览器（平时不用）"],
  ["Read this skill before the first step that uses Claude in Chrome", "【浏览器】通过 Chrome 扩展操作 Chrome（平时不用）"],
  ["Read this skill before the first step of any request to do something in an app", "【操作电脑】Claude 桌面版直接看屏幕、操作电脑"],
  // Paseo
  ["Paseo reference for managing hosts", "【Paseo】管理主机、项目、工作区、智能体、定时任务的参考手册"],
  ["Spin up a single agent as an advisor", "【第二意见】找另一个智能体当顾问，听听它怎么看"],
  ["Form a committee of two high-reasoning agents", "【卡住时用】找两个高水平智能体一起找问题根源、出方案"],
  ["Hand off the current task to another agent", "【交接】把当前任务连同前因后果交给另一个智能体"],
  ["Answer questions about the Paseo product and app", "【Paseo 帮助】Paseo 怎么用、怎么设置、为什么出问题"],
  ["Build and manage trusted Paseo plugins", "【Paseo 插件】写和管理 Paseo 插件（比如汉化插件、额度插件）"],
  // 写代码 / 检查
  ["Review the current diff", "【查 bug】检查改过的代码有没有错误"],
  ["Review the changed code for reuse", "【整理代码】把改过的代码弄得更简洁（不找 bug）"],
  ["Launch and drive this project's app", "【运行】把项目跑起来，亲眼确认改动生效"],
  ["Complete a security review", "【安全检查】看改动有没有安全漏洞"],
  ["Initialize a new CLAUDE.md file", "【初始化】给项目生成一份 CLAUDE.md 说明文件"],
  ["Reference for the Claude API", "【资料】调用 Claude 接口的参考（模型名、价格、参数）"],
  ["Reference for writing a Workflow tool script", "【资料】写多智能体流水线脚本（很费额度）"],
  ["Make a mod: a change to Claude's own interface", "【改 Claude】改 Claude 自己的界面或行为（主题、状态栏等）"],
  ["Use this skill whenever you are about to create ANY chart", "【画图表】做图表、数据看板时的配色和排版规范"],
  // 做文件
  ["Use this skill whenever the user wants to create, read, edit, or manipulate Word", "【Word】做 / 改 Word 文件"],
  ["Use this skill any time a spreadsheet file", "【Excel】做 / 改表格"],
  ["Use this skill any time a .pptx", "【PPT】做 / 改幻灯片"],
  ["Use this skill whenever the user wants to do anything with PDF", "【PDF】合并、拆分、提取文字、加水印等"],
  ["docs (editable docs people share", "【在线文档】在 Claude 网页里做可分享的文档"],
  ["Read this before the first Google Drive", "【谷歌文档】改谷歌文档 / 表格 / 幻灯片"],
  ["Use this skill when the user's prompt requires (1) researching", "【调研】上网查很多资料，写成一份报告"],
  ["Create new skills, modify and improve existing skills", "【做技能】自己做一个新技能或改进旧技能"],
  // 设置 / 其他
  ["Use this skill to configure the Claude Code harness", "【设置】改 Claude 的权限、自动规则、环境变量"],
  ["Use when the user wants to customize keyboard shortcuts", "【设置】改键盘快捷键"],
  ["Scan your transcripts for common read-only", "【设置】减少「要不要允许」的弹窗"],
  ["Use BEFORE creating, changing, cleaning up or explaining a Claude Approvals", "【GitHub】自动审批规则（基本用不到）"],
  ["Use this agent to configure the user's Claude Code status line", "【设置】改状态栏"],
  ["Run a prompt or slash command on a recurring interval", "【重复跑】让任务每隔一段时间自动再跑（费额度）"],
  ["Create, update, list, or run cloud scheduled tasks", "【定时】在云端定时跑任务"],
  ["Render the user's morning brief", "【早报】生成每日早报"],
  ["Import a memory export from another AI", "【导入记忆】把别的 AI 的记忆导入 Claude"],
  ["See a page, slide deck or design canvas artifact", "【预览】在云端预览做好的网页 / 幻灯片（本机用不了）"],
];
