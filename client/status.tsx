import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { nativeDiag, refreshFrom } from "./native";

export const PLUGIN_VERSION = "0.3.0";

// 「设置 → 界面汉化」：显示手机端汉化有没有生效，并能手动让界面重画一次
export function StatusScreen({ theme }: PluginSurfaceProps) {
  const ref = useRef<any>(null);
  const [, setTick] = useState(0);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const color = (theme as any)?.colors?.foreground ?? (theme as any)?.foreground ?? "#888";
  const lines =
    Platform.OS === "web"
      ? ["电脑版 / 网页版：直接替换网页文字，不需要这里的设置。"]
      : [
          `已启动：${nativeDiag.started ? "是" : "否"}`,
          `已接管的绘制函数：${nativeDiag.patched.join("、") || "无"}`,
          `已翻译的文字次数：${nativeDiag.translated}`,
          `找到界面树：${nativeDiag.fiberFound ? "是" : "否"}（试探 ${nativeDiag.probes} 次）`,
          `找到多语言对象：${nativeDiag.i18nFound ? "是" : "否"}`,
          `上次重画：${nativeDiag.refreshedAt || "还没有"}`,
          nativeDiag.lastError ? `最近错误：${nativeDiag.lastError}` : "",
        ].filter(Boolean);
  return (
    <View ref={ref} style={{ padding: 16, gap: 8 }}>
      <Text style={{ color, fontSize: 13 }} selectable>{`插件版本 ${PLUGIN_VERSION}`}</Text>
      {lines.map((l) => (
        <Text key={l} style={{ color, fontSize: 13 }} selectable>
          {l}
        </Text>
      ))}
      {Platform.OS !== "web" ? (
        <Pressable
          onPress={() => setMsg(refreshFrom(ref.current) ? "已让界面重画" : "没找到多语言对象，重画失败")}
          style={{ marginTop: 8, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: color, alignSelf: "flex-start" }}
        >
          <Text style={{ color, fontSize: 13 }} selectable>
            让界面重画一次
          </Text>
        </Pressable>
      ) : null}
      {msg ? (
        <Text style={{ color, fontSize: 13 }} selectable>
          {msg}
        </Text>
      ) : null}
    </View>
  );
}
