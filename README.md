# Paseo 界面汉化插件（非官方）

把 [Paseo](https://paseo.sh) 桌面版、网页版和手机 App 界面上剩下的英文按钮、菜单、提示文字换成中文。

- 只换界面文字。AI 的回复、你发的消息、代码、命令、文件内容、输入框里的字一律不动。
- Paseo 更新后不用做任何事；新版本多出来的英文会先保持英文。
- 插件出错时自动停下并把界面换回原样英文，不会让 Paseo 用不了。
- 没有后台代码：不联网、不读写文件、不运行命令、不碰账号。

## 安装（Paseo 0.18 或更新）

1. 打开 Paseo →「设置」→「插件」。如果写着「插件已关闭」，点「开启插件」。
2. 在终端里运行：

   macOS：

   ```
   /Applications/Paseo.app/Contents/Resources/bin/paseo plugin install github:Wwendr/paseo-zh-cn
   ```

   Windows（PowerShell）：

   ```
   & "$env:LOCALAPPDATA\Programs\Paseo\resources\bin\paseo.cmd" plugin install github:Wwendr/paseo-zh-cn
   ```

3. 看到 `running` 就装好了。

## 更新

「设置」→「插件」里点「更新」，或者在终端运行 `paseo plugin update paseo-zh-cn`（`paseo` 换成上面那串完整路径）。

## 关掉

「设置」→「插件」→「界面汉化」的开关。关掉后界面马上恢复英文，不用重启。

## 说明

对照表由脚本从 Paseo 安装包自带的语言包生成，再加人工补充的翻译。译名尽量和 Paseo 自带的中文一致（主机、终端、智能体、工作区、守护进程……）。手机 App 连上装了插件的电脑后会自动生效；手机上可选中的文字（AI 回复、消息）和等宽字体不改。
