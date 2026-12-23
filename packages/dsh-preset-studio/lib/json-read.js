// 可编辑 JSON 读取统一去 BOM（2026-12-23）：preset.json / rules.json 等用户可编辑文件经
// Windows 记事本等工具保存可能带 UTF-8 BOM；直接 JSON.parse 会抛错（预设不可读、tool-guard
// 静默不施策略）。插件自写文件无 BOM，本 helper 只去掉首部 BOM、不改其余内容。
import { readFileSync } from "node:fs";

/** 去掉文本首部 UTF-8 BOM（U+FEFF）。 */
export function stripBom(text) {
	return String(text ?? "").replace(/^\uFEFF/, "");
}

/** 解析 JSON 文本（先去首部 BOM）。 */
export function parseJsonText(text) {
	return JSON.parse(stripBom(text));
}

/** 读取并解析 JSON 文件（先去首部 BOM）。 */
export function readJsonFile(file) {
	return parseJsonText(readFileSync(file, "utf8"));
}
