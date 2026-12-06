import { homedir } from "node:os";
import { join } from "node:path";

/**
 * 工作室数据根：DSH_HOME/plugin-data/preset-studio（DSH_HOME 缺省 ~/.dsh）。
 * 环境变量 DSH_PRESET_STUDIO_DIR 可整体覆盖（隔离实例/测试用）。
 */
export function studioRoot() {
	return process.env.DSH_PRESET_STUDIO_DIR
		|| join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "preset-studio");
}

export function presetsDir() {
	return join(studioRoot(), "presets");
}

export function presetDir(id) {
	return join(presetsDir(), String(id));
}

export function presetFile(id) {
	return join(presetDir(id), "preset.json");
}

export function rulesJsonFile(id) {
	return join(presetDir(id), "rules.json");
}

/** 旧版单文件规则（v1 数据兼容，仅迁移时读）。 */
export function legacyRulesFile(id) {
	return join(presetDir(id), "rules.md");
}

/** 插件自有界面偏好（左栏入口开关等）。 */
export function uiPrefsFile() {
	return join(studioRoot(), "ui.json");
}
