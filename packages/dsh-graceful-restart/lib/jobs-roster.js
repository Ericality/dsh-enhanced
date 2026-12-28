/**
 * jobs 清单适配（DSH 0.4 视图；0.3/缺字段时降级）：
 * - 0.4 `jobs.list(caller?)` 无参只返回无主作业；有主作业需按 live agent 的 session id 逐个 list(sid)。
 * - 0.4 `JobView.attached === true` 表示前台等待中的作业（超时后可 promote 成后台）；detached（字段缺省/false）
 *   是后台 roster 里的作业。0.3 没有 attached 字段，全部按 detached 降级归类，不报错。
 * - 纯函数层：不读宿主全局、不写盘；任何单个 list 调用失败都只影响该来源，不向调用方抛错。
 */

export const JOB_ROSTER_CARD_MAX_JOBS = 5;
export const JOB_ROSTER_LABEL_MAX = 64;

/** 0.4 JobStatus 中仍占用运行态的两个值（completed/killed/failed 为终态，不计入被打断清单）。 */
export function isLiveJobStatus(status) {
	return status === "running" || status === "stopping";
}

/** 单个列表安全读取：服务缺失、方法缺失、抛错、返回非数组一律当空清单。 */
function safeList(jobs, caller) {
	try {
		if (!jobs || typeof jobs.list !== "function") return [];
		const value = caller === undefined ? jobs.list() : jobs.list(caller);
		return Array.isArray(value) ? value : [];
	} catch {
		return [];
	}
}

/** 把 JobView 收敛成卡面/status 需要的只读摘要；缺 id 的畸形项返回 null。 */
export function normalizeJobView(job) {
	if (!job || typeof job !== "object") return null;
	const id = job.id === undefined || job.id === null ? "" : String(job.id);
	if (!id) return null;
	const attached = job.attached === true;
	return {
		id,
		kind: job.kind === undefined || job.kind === null ? "" : String(job.kind),
		label: job.label === undefined || job.label === null ? "" : String(job.label),
		owner: job.owner === undefined || job.owner === null ? null : String(job.owner),
		status: job.status === undefined || job.status === null ? "" : String(job.status),
		attached
	};
}

/**
 * 汇总当前所有运行中作业：无主清单（无参 list）＋ 每个 live agent 的 list(sid)，按 id 去重。
 * 首个来源胜出（无主清单可能已含全部/部分作业；重复项不会二次入列）。
 * @param {object|null} jobs 宿主 ctx.get("jobs") 返回的服务（可缺失）。
 * @param {string[]} agentIds live agent 的 session id 列表（可空/可含非字符串）。
 * @returns {object[]} 归一化的 live 作业摘要数组（保持发现顺序）。
 */
export function collectLiveJobs(jobs, agentIds = []) {
	const out = [];
	const seen = new Set();
	const push = (raw) => {
		const job = normalizeJobView(raw);
		if (!job || !isLiveJobStatus(job.status)) return;
		if (seen.has(job.id)) return;
		seen.add(job.id);
		out.push(job);
	};
	for (const raw of safeList(jobs)) push(raw);
	const ids = Array.isArray(agentIds) ? agentIds : [];
	for (const sid of ids) {
		if (sid === undefined || sid === null || sid === "") continue;
		for (const raw of safeList(jobs, String(sid))) push(raw);
	}
	return out;
}

/**
 * 按 attached/detached 分组（0.4 attached===true 归 attached；字段缺省或 false 归 detached）。
 * @param {object[]} liveJobs collectLiveJobs 的返回值（或任意 JobView 数组）。
 * @returns {{total:number, attached:object[], detached:object[]}}
 */
export function buildJobRoster(liveJobs) {
	const attached = [];
	const detached = [];
	for (const raw of Array.isArray(liveJobs) ? liveJobs : []) {
		const job = normalizeJobView(raw);
		if (!job) continue;
		if (job.attached) attached.push(job);
		else detached.push(job);
	}
	return { total: attached.length + detached.length, attached, detached };
}

function clipText(value, max) {
	const text = String(value ?? "");
	if (text.length <= max) return text;
	return text.slice(0, Math.max(0, max - 1)) + "…";
}

/**
 * 生成确认卡正文行（仅当存在运行中作业时返回非空数组；无作业返回 []，避免空壳）。
 * 说明立即重启会打断、等待重启会等其结束；attached 在前、detached 在后，最多 maxJobs 条，余量合并一行。
 * @param {{total:number, attached:object[], detached:object[]}|null} roster buildJobRoster 的结构。
 * @param {{maxJobs?:number, labelMax?:number}} opts 展示上限。
 * @returns {string[]}
 */
export function formatJobRosterLines(roster, opts = {}) {
	const maxJobs = Number.isInteger(opts.maxJobs) && opts.maxJobs > 0 ? opts.maxJobs : JOB_ROSTER_CARD_MAX_JOBS;
	const labelMax = Number.isInteger(opts.labelMax) && opts.labelMax > 0 ? opts.labelMax : JOB_ROSTER_LABEL_MAX;
	const attached = Array.isArray(roster?.attached) ? roster.attached : [];
	const detached = Array.isArray(roster?.detached) ? roster.detached : [];
	const total = attached.length + detached.length;
	if (total === 0) return [];
	const lines = [
		`立即重启将打断 ${total} 个运行中作业（attached ${attached.length} / detached ${detached.length}）；选择等待重启会等其自然结束。`
	];
	const ordered = [...attached, ...detached].slice(0, maxJobs);
	for (const job of ordered) {
		const mode = job.attached ? "attached" : "detached";
		const kind = job.kind || "job";
		const id = clipText(job.id, 32);
		const label = clipText(job.label, labelMax);
		const owner = job.owner ? `会话 ${clipText(job.owner, 12)}` : "无主";
		const status = job.status || "running";
		lines.push(`· [${mode}] ${kind} ${id}${label ? `：${label}` : ""}（${status}；${owner}）`);
	}
	if (total > ordered.length) lines.push(`· 另有 ${total - ordered.length} 个作业未列出（见 status.interruptedJobs）`);
	return lines;
}
