/**
 * Workspace 绑定解析（0.3 path 兼容 / 0.4 environments.mainDirectory 优先）。
 *
 * 0.4 workspace v3 起 Workspace 不再有 path：主目录由
 * registry.environments.mainDirectory(workspace.defaultEnvironmentId) 提供；
 * 多 workspace 可同目录同名，因此归属优先按显式 workspaceId / 会话成员关系，
 * 其次才按唯一主目录匹配；匹配到多个时不猜，交由调用方如实告警并保持未分组。
 * 0.3 的 workspace.path 与 resolveByPath/attachSession 语义继续保留为兜底。
 */

/** 取一个 workspace 的主目录：0.4 environments.mainDirectory 优先，0.3 path 兜底。 */
export function workspaceMainDirectory(registry, workspace) {
	if (!workspace || typeof workspace !== "object") return null;
	try {
		const environments = registry && registry.environments;
		if (workspace.defaultEnvironmentId && environments && typeof environments.mainDirectory === "function") {
			const dir = environments.mainDirectory(workspace.defaultEnvironmentId);
			if (typeof dir === "string" && dir.length > 0) return dir;
		}
	} catch { /* 0.4 环境不可取（或 0.3 无 environments）⇒ 回退旧 path */ }
	return typeof workspace.path === "string" && workspace.path.length > 0 ? workspace.path : null;
}

/** 按显式 id 查 workspace：0.4 get(id) 优先，list 兜底。 */
export function workspaceById(registry, workspaceId) {
	if (!registry || typeof workspaceId !== "string" || !workspaceId) return null;
	try {
		if (typeof registry.get === "function") {
			const found = registry.get(workspaceId);
			if (found && typeof found === "object") return found;
		}
	} catch { /* 继续 list 兜底 */ }
	try {
		const list = typeof registry.list === "function" ? registry.list() : [];
		if (Array.isArray(list)) return list.find((ws) => ws && ws.id === workspaceId) ?? null;
	} catch { /* 无工作区服务 */ }
	return null;
}

/** 按会话成员关系查 workspace：0.4 resolveBySession 优先，list.sessionIds 兜底（兼容 0.3）。 */
export function workspaceForSession(registry, sessionId) {
	if (!registry || typeof sessionId !== "string" || !sessionId) return null;
	try {
		if (typeof registry.resolveBySession === "function") {
			const found = registry.resolveBySession(sessionId);
			if (found && typeof found === "object") return found;
		}
	} catch { /* 继续 list 兜底 */ }
	try {
		const list = typeof registry.list === "function" ? registry.list() : [];
		if (Array.isArray(list)) {
			return list.find((ws) => ws && Array.isArray(ws.sessionIds) && ws.sessionIds.includes(sessionId)) ?? null;
		}
	} catch { /* 无工作区服务 */ }
	return null;
}

/** 按主目录（0.4）或 path（0.3）列出匹配的 workspace；可能多个（同名/同目录）。 */
export function workspacesByMainDirectory(registry, cwd) {
	if (!registry || typeof cwd !== "string" || !cwd) return [];
	try {
		const list = typeof registry.list === "function" ? registry.list() : [];
		if (!Array.isArray(list)) return [];
		return list.filter((ws) => workspaceMainDirectory(registry, ws) === cwd);
	} catch { return []; }
}

/**
 * 解析任务目标（新会话）的工作区绑定。
 * 优先级：显式 workspaceId > 入队会话所属 workspace > 会话 cwd > 唯一主目录匹配 > fallbackCwd。
 * 返回 { cwd, workspace, workspaceId, source, ambiguous }；多主目录命中视为 ambiguous，不任选其一。
 */
export function resolveWorkspaceSelection(registry, opts = {}) {
	const { workspaceId = null, sessionId = null, cwd = null, fallbackCwd = null } = opts;
	if (workspaceId) {
		const ws = workspaceById(registry, workspaceId);
		if (ws) {
			const main = workspaceMainDirectory(registry, ws);
			// 显式 workspaceId 是确定归属：主目录优先于入队会话 cwd（避免把工作区 A 的任务建到工作区 B 的目录）
			return { cwd: main || cwd || fallbackCwd || null, workspace: ws, workspaceId: ws.id ?? workspaceId, source: "workspaceId", ambiguous: false };
		}
	}
	if (sessionId) {
		const ws = workspaceForSession(registry, sessionId);
		if (ws) {
			const main = workspaceMainDirectory(registry, ws);
			return { cwd: cwd || main || fallbackCwd || null, workspace: ws, workspaceId: ws.id ?? null, source: "session-workspace", ambiguous: false };
		}
	}
	if (cwd) {
		const matches = workspacesByMainDirectory(registry, cwd);
		if (matches.length === 1) return { cwd, workspace: matches[0], workspaceId: matches[0].id ?? null, source: "cwd-main-directory", ambiguous: false };
		if (matches.length > 1) return { cwd, workspace: null, workspaceId: null, source: "ambiguous-cwd", ambiguous: true, matches };
		return { cwd, workspace: null, workspaceId: null, source: "cwd", ambiguous: false };
	}
	return { cwd: fallbackCwd || null, workspace: null, workspaceId: null, source: "fallback", ambiguous: false };
}

/** 校验显式 workspaceId：空/缺省返回 provided:false；非空时按 id 精确查找，不按目录/标题猜。 */
export function resolveExplicitWorkspace(registry, workspaceId) {
	if (typeof workspaceId !== "string" || !workspaceId.trim()) return { provided: false, workspace: null, workspaceId: null };
	const id = workspaceId.trim();
	const ws = workspaceById(registry, id);
	return { provided: true, workspace: ws || null, workspaceId: id };
}

/**
 * 解析新会话任务目标（RPC/工具/表单共用）。
 * 无显式 workspaceId、无入队会话线索时，仅当注册表里唯一工作区的主目录匹配唯一工作区才兜底；
 * 多工作区同目录/同名一律不猜（ambiguous:true，workspaceId 留空）。
 * 显式 workspaceId 不存在 ⇒ source:"unknown-workspace"，不退回会话/目录猜测。
 */
export function resolveNewSessionTarget(registry, opts = {}) {
	const {
		explicitWorkspaceId = null,
		sessionId = null,
		fromSessionCwd = null,
		fallbackCwd = null,
		onlyWorkspaceCwd = null,
	} = opts;
	if (explicitWorkspaceId) {
		const check = resolveExplicitWorkspace(registry, explicitWorkspaceId);
		if (!check.workspace) {
			return {
				cwd: fallbackCwd || null, workspace: null, workspaceId: null,
				source: "unknown-workspace", ambiguous: true, missingWorkspaceId: check.workspaceId,
			};
		}
		const r = resolveWorkspaceSelection(registry, { workspaceId: check.workspaceId, sessionId, cwd: fromSessionCwd, fallbackCwd });
		return { cwd: r.cwd || fallbackCwd || null, workspace: r.workspace, workspaceId: r.workspaceId, source: r.source, ambiguous: false };
	}
	if (!sessionId && !fromSessionCwd && onlyWorkspaceCwd) {
		const matches = workspacesByMainDirectory(registry, onlyWorkspaceCwd);
		if (matches.length === 1) {
			return { cwd: onlyWorkspaceCwd, workspace: matches[0], workspaceId: matches[0].id ?? null, source: "only-workspace", ambiguous: false };
		}
		if (matches.length > 1) {
			return { cwd: onlyWorkspaceCwd, workspace: null, workspaceId: null, source: "ambiguous-cwd", ambiguous: true, matches };
		}
		return { cwd: onlyWorkspaceCwd, workspace: null, workspaceId: null, source: "only-workspace", ambiguous: false };
	}
	const r = resolveWorkspaceSelection(registry, { sessionId, cwd: fromSessionCwd, fallbackCwd });
	return {
		cwd: r.cwd || fallbackCwd || null,
		workspace: r.workspace || null,
		workspaceId: r.workspaceId || null,
		source: r.source || "fallback",
		ambiguous: r.ambiguous === true,
		...(r.matches ? { matches: r.matches } : {}),
	};
}

/** 把解析结果写回任务对象：cwd 与显式/唯一 workspaceId；不猜时清掉旧 workspaceId。 */
export function applyNewSessionTargetToTask(task, registry, opts = {}) {
	const target = resolveNewSessionTarget(registry, opts);
	if (!task || typeof task !== "object") return target;
	if (target.cwd) task.cwd = target.cwd;
	if (target.workspaceId) task.workspaceId = target.workspaceId;
	else delete task.workspaceId;
	return target;
}
