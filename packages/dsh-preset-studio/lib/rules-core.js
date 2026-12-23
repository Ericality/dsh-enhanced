/**
 * 规则拼装纯逻辑（不依赖宿主服务，便于独立测试）：
 *   preset.json 的 budget + rules.json 的规则列表 → 系统提示词文本。
 *
 * 规则项：
 *   - text：文字规则，支持 {{budget.searchMax}} / {{budget.fetchMax}} / {{budget.mode}} 占位符；
 *   - file：文件规则，读文件内容注入；缺失/为空/读取失败写进提示词并要求告知用户。
 * 文件项会在结尾汇总成「规则文件清单」。
 */
import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { presetDir, presetFile, rulesJsonFile } from "./paths.js";
import { readJsonFile } from "./json-read.js";

export const DEFAULT_BUDGET = Object.freeze({ mode: "advisory", searchMax: 3, fetchMax: 6 });
const PLACEHOLDER_RE = /\{\{\s*budget\.(searchMax|fetchMax|mode)\s*\}\}/g;

export function substitute(text, budget) {
	return String(text ?? "").replace(PLACEHOLDER_RE, (_all, key) => String(budget[key]));
}

export function resolveRulePath(presetId, path) {
	const raw = String(path ?? "").trim();
	if (raw.length === 0) throw new Error("文件规则缺少路径");
	return isAbsolute(raw) ? raw : join(presetDir(presetId), raw);
}

/** 组装提示词：文字规则原样注入，文件规则读文件，最后附「规则文件清单」。 */
export function buildRulesPrompt(presetId) {
	const preset = readJsonFile(presetFile(presetId));
	const budget = { ...DEFAULT_BUDGET, ...(preset && typeof preset.budget === "object" ? preset.budget : {}) };
	const rules = readJsonFile(rulesJsonFile(presetId));
	if (!Array.isArray(rules) || rules.length === 0) throw new Error(`规则列表为空: ${rulesJsonFile(presetId)}`);

	const parts = [];
	const manifest = [];
	for (const rule of rules) {
		if (rule === null || typeof rule !== "object") continue;
		const title = String(rule.title ?? "").trim();
		if (rule.kind === "file") {
			let path;
			try {
				path = resolveRulePath(presetId, rule.path);
				const text = readFileSync(path, "utf8");
				if (text.trim().length === 0) throw new Error("内容为空");
				manifest.push({ path, ok: true });
				parts.push(`${title ? `## ${title}\n\n` : ""}${substitute(text, budget)}`);
			} catch (err) {
				const code = String(err?.code ?? "");
				const reason = code === "EACCES" || code === "EPERM" ? `没有读取权限（${code}）`
					: code === "ENOENT" ? "文件不存在（ENOENT）"
						: code === "EISDIR" ? "路径是目录（EISDIR）"
							: String(err?.message ?? err);
				const shown = path ?? String(rule.path ?? "");
				manifest.push({ path: shown, ok: false, error: reason });
				parts.push(`${title ? `## ${title}\n\n` : ""}[规则文件读取失败：${shown}（${reason}）—— 这条规则未生效，请在回答前告知用户。]`);
			}
			continue;
		}
		const text = substitute(rule.text, budget).trim();
		if (text.length > 0) parts.push(`${title ? `## ${title}\n\n` : ""}${text}`);
	}

	if (manifest.length > 0) {
		parts.push([
			"## 规则文件清单",
			...manifest.map((item) => `- ${item.path} — ${item.ok ? "已注入" : `读取失败（${item.error}），请告知用户`}`)
		].join("\n"));
	}

	const prompt = parts.join("\n\n").trim();
	if (prompt.length === 0) throw new Error("规则内容为空");
	return prompt;
}
