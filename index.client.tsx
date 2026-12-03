import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { startNativeTranslator } from "./client/native";
import { startTranslator } from "./client/web";
import { StatusScreen } from "./client/status";

// 插件入口：App 加载插件时调用一次。出任何错都当没装，界面保持原样。
export default function contribute(client: PluginClientContext) {
  let stop: () => void = () => {};
  let removeScreen: () => void = () => {};
  try {
    const r = client.addSettingsScreen({ id: "status", title: "界面汉化", icon: "languages", Component: StatusScreen });
    removeScreen = typeof r === "function" ? r : () => {};
  } catch {
    removeScreen = () => {};
  }
  try {
    stop = Platform.OS === "web" ? startTranslator() : startNativeTranslator();
  } catch {
    stop = () => {};
  }
  return () => {
    try {
      removeScreen();
    } catch {
      // 忽略
    }
    try {
      stop();
    } catch {
      // 忽略：清理失败也不能影响 Paseo
    }
  };
}
