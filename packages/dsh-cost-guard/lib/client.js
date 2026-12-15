window.__ModuleLoader__.load({
	id: "@ericality/dsh-cost-guard",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		let react = require("react");
		// 宿主 0.1.2-rc.1 已移除 client-runtime 模块表 (照源文件部署会整页装载失败) ⇒ 走 client-store 包
		let { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// ═══════════════════════════════════════════════════════════════════
		//  「费用提醒」设置卡 (设计方案 §11, 2026-09-06 预览区块 13 确认落地)
		//  插件页本插件配置段 (plugins.bundle.config key=@ericality/dsh-cost-guard；旧 settings.localplugin 列已退役)。
		//  卡 = 唯一配置入口: 配置经 /costguard-cfg RPC 读写服务端
		//  值由宿主官方 Config 保存（volatile），所有浏览器统一。
		//  读取链 内置默认 ← patch config ← 卡内覆盖, 改后即时生效无需重启。
		// ═══════════════════════════════════════════════════════════════════
		const ROW_ID = "cost-guard";
		const NS = "ui-cost-guard";

		/** 键分组与展示元数据 (与服务端 /costguard-cfg 白名单键一一对应, 字段名即契约)。 */
		// A/B/C 键: 覆盖写入后覆盖 patch 默认; D 键 (原 /costguard-stats set 语义, 会话级→全局):
		//   留空 = 不覆盖 (空值即无此键, 用实测均值/config 兜底)。
		const CONS_FIELDS = [
			{ key: "consTurnYuan", zh: "当前回合费用", unit: "元" },
			{ key: "consCumYuan", zh: "累计费用", unit: "元" },
			{ key: "consCtxTokens", zh: "上下文阈值", unit: "tokens" },
			{ key: "consTurns", zh: "回合数阈值", unit: "回合" }
		];
		const AGG_FIELDS = [
			{ key: "aggTurnYuan", zh: "当前回合费用", unit: "元" },
			{ key: "aggCumYuan", zh: "累计费用", unit: "元" },
			{ key: "aggCtxTokens", zh: "上下文阈值", unit: "tokens" },
			{ key: "aggTurns", zh: "回合数阈值", unit: "回合" }
		];
		const PRED_FIELDS = [
			{ key: "continueFactor", zh: "继续本会话乘数", unit: "×" },
			{ key: "switchFactor", zh: "切换新会话乘数", unit: "×" },
			{ key: "predictTurns", zh: "预测未来回合数", unit: "回合" }
		];
		const OVR_FIELDS = [
			{ key: "inputPerTurn", zh: "预测输入（/回合）", unit: "tokens", ph: "留空 = 不覆盖（用实测均值）", note: "实测统计均值 → config → 内置兜底" },
			{ key: "outputPerTurn", zh: "预测输出+推理（/回合）", unit: "tokens", ph: "留空 = 不覆盖（用实测均值）", note: "均值缺失时兜底 config outputTokensPerTurn" },
			{ key: "firstTurnOutput", zh: "首回合输出", unit: "tokens", ph: "留空 = 不覆盖", note: "默认与每回合输出同源" },
			{ key: "taskFileTokens", zh: "任务文件大小估算", unit: "tokens", ph: "留空 = 用 config 值", note: "config 默认 taskFileTokens" }
		];
		const GROUPS = [
			{ id: "cons", title: "保守阈值（省钱优先）", tag: "触发「建议切换」", open: true, fields: CONS_FIELDS, ovrLike: false },
			{ id: "agg", title: "激进阈值（效率优先）", tag: "触发「建议切换」/「丰俭由人」", open: true, fields: AGG_FIELDS, ovrLike: false },
			{ id: "pred", title: "预测参数（v5 未来回合）", tag: "继续×1.2 · 切换×0.6 · N=5", open: false, fields: PRED_FIELDS, ovrLike: false },
			{ id: "ovr", title: "全局覆盖（原 /costguard-stats set 语义 · 会话级 → 全局）", tag: "空 = 不覆盖", open: false, fields: OVR_FIELDS, ovrLike: true }
		];
		const OVR_KEY_SET = Object.fromEntries(OVR_FIELDS.map((f) => [f.key, true]));
		/** summary 摘要用「档位」判定 (契约 §5.1): 覆盖命中保守组 ⇒ 保守; 否则命中激进组 ⇒ 激进; 均无覆盖 ⇒ 默认。
		 *  (卡内覆盖 = 服务端 cfg.overrides 白名单键; 两组都覆盖时取"省钱优先"的保守档, 与卡内分组顺序一致) */
		function tierOf(ovr) {
			const has = (f) => Object.prototype.hasOwnProperty.call(ovr, f.key);
			if (CONS_FIELDS.some(has)) return "保守";
			return AGG_FIELDS.some(has) ? "激进" : "默认";
		}
		/** 遗留只读键 (只读展示, 不再参与触发; 仅 /costguard-test 参考口径)。 */
		const RO_ITEMS = [
			{ key: "thresholdYuan", tag: "废弃", note: "v5 起不再参与触发" },
			{ key: "estimateTurns", tag: "废弃", note: "v2 对比回合数" },
			{ key: "diffThresholdYuan", tag: "仅展示", note: "差异阈值 · 仅 /costguard-test 参考" },
			{ key: "firstTurnOutputTokens", tag: "废弃兜底", note: "首回合输出已与每回合输出同源" }
		];

		// ---------- 样式 (cg-* 家族 = 预览 banner-styles.html 区块 13; 用宿主主题变量,
		// 琥珀系 var(--dsw-alias-state-warn-primary,#f59e0b) 自适应深浅主题, 色值兜底同预览) ----------
		function injectCss() {
			if (typeof document === "undefined") return;
			if (document.getElementById("dsh-cg-card-css")) return;
			var st = document.createElement("style");
			st.id = "dsh-cg-card-css";
			st.textContent = [
				"/* @ui-kernel:settings:begin */",
				"body{--pp-text-primary:var(--dsw-alias-label-primary);--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 42%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 50%,var(--dsw-alias-label-primary))}",
				"body{--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 25%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-label-primary))}",
				"body{--pp-sf-page:65%;--pp-sf-field:52%;--pp-sf-panel:50%;--pp-sf-list:50%;--pp-sf-row:30%;--pp-sf-entry:48%;--pp-sf-solid:84%;--pp-sf-chip:45%}",
				"body{--pp-blur-page:10px;--pp-sat-page:1.7;--pp-blur-panel:10px;--pp-sat-panel:1.3;--pp-blur-field:8px;--pp-sat-field:1.2;--pp-blur-solid:2px;--pp-sat-solid:1.02;--pp-blur-row:6px;--pp-sat-row:1.15}",
				"body[data-ds-dark-theme]{--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 68%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 70%,var(--dsw-alias-label-primary));--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 15%,var(--dsw-alias-label-primary))}",
				"body[data-ds-dark-theme]{--pp-sf-page:72%;--pp-sf-field:55%;--pp-sf-panel:52%;--pp-sf-list:52%;--pp-sf-row:28%;--pp-sf-entry:50%;--pp-sf-solid:86%;--pp-sf-chip:48%}",
				"body[data-ds-dark-theme]{--pp-sat-page:1.6;--pp-sat-panel:1.35;--pp-sat-field:1.25;--pp-sat-solid:1.02;--pp-sat-row:1.15}",
				".dsh-pp-page,.cfg-card{--pp-line-accent:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 60%,var(--dsw-alias-label-primary));--pp-line-accent-soft:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 18%,transparent);--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,var(--dsw-alias-label-primary))}",
				"body[data-ds-dark-theme] .dsh-pp-page,body[data-ds-dark-theme] .cfg-card{--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 10%,var(--dsw-alias-label-primary))}",
				".cfg-card{display:flex;flex-direction:column;gap:16px;color:var(--dsw-alias-label-primary)}",
				".cfg-intro{color:var(--pp-text-secondary);margin:0;font-size:13px;line-height:20px}",
				".cfg-section{display:flex;flex-direction:column;gap:12px}",
				".cfg-section-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}",
				".cfg-section-t{font-size:13px;font-weight:600;line-height:20px}",
				".cfg-section-meta{font-size:11.5px;line-height:16px;color:var(--pp-text-tertiary);margin-left:auto}",
				".cfg-fields{display:flex;flex-direction:column;gap:6px}",
				".cfg-field{border:1px solid var(--pp-line-accent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);display:flex;flex-direction:column;gap:4px;padding:6px 10px;backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));-webkit-backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
				".cfg-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px}",
				".cfg-label{color:var(--dsw-alias-label-primary);flex:1;min-width:0;font-size:13px;font-weight:500;line-height:20px}",
				".cfg-hint{color:var(--pp-text-tertiary);margin:0;font-size:12px;line-height:18px}",
				".cfg-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}",
				".cfg-switch-line{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;line-height:18px;color:var(--pp-text-secondary)}",
				".cfg-switch{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3);background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
				".cfg-switch:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
				".cfg-switch[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 68%,transparent)}",
				".cfg-switch[aria-checked=\"true\"]:after{left:19px;background:var(--dsw-alias-label-primary-foreground)}",
				".cfg-switch:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
				".cfg-switch:disabled{opacity:.55;cursor:default}",
				".cfg-check{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;line-height:18px;color:var(--pp-text-secondary);cursor:pointer}",
				".cfg-check input{width:16px;height:16px;margin:0;accent-color:var(--pp-accent,var(--dsw-alias-state-business-primary));cursor:pointer}",
				".cfg-input,.cfg-select,.cfg-textarea{box-sizing:border-box;border:1px solid var(--pp-line-accent-soft);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;height:32px;backdrop-filter:blur(var(--pp-blur-solid,2px)) saturate(var(--pp-sat-solid,1.02));-webkit-backdrop-filter:blur(var(--pp-blur-solid,2px)) saturate(var(--pp-sat-solid,1.02))}",
				".cfg-input{padding:0 10px;width:120px}",
				".cfg-input:focus,.cfg-select:focus,.cfg-textarea:focus{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 15%,transparent)}",
				".cfg-input:disabled,.cfg-select:disabled,.cfg-textarea:disabled{opacity:.55;cursor:default}",
				".cfg-select{padding:0 8px;width:100%}",
				".cfg-textarea{height:auto;min-height:72px;line-height:20px;padding:8px 10px;width:100%;resize:vertical}",
				".cfg-plain{font-size:12.5px;line-height:18px;color:var(--pp-text-secondary)}",
				".cfg-actions{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--pp-line-accent-soft);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-panel,50%),transparent);backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3))}",
				".cfg-status{flex:1;min-width:0;font-size:12.5px;line-height:18px}",
				".cfg-status[data-tone=ok]{color:var(--pp-state-ok)}",
				".cfg-status[data-tone=warn]{color:var(--pp-state-warn)}",
				".cfg-status[data-tone=error]{color:var(--pp-state-error)}",
				".cfg-status[data-tone=muted]{color:var(--pp-text-tertiary)}",
				".cfg-btn{box-sizing:border-box;height:32px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer;padding:0 16px}",
				".cfg-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
				".cfg-btn:disabled{opacity:.75;cursor:default;color:var(--pp-text-secondary)}",
				".cfg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
				"body .cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}",
				"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 86%,var(--dsw-alias-label-primary-foreground))}",
				".cfg-btn-danger{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 62%,transparent)}",
				".cfg-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--pp-state-error) 10%,transparent)}",
				".cfg-btn-ghost{border-color:transparent;background:transparent;color:var(--pp-text-secondary)}",
				".cfg-btn-sm{box-sizing:border-box;height:26px;padding:0 12px;border-radius:999px;font-size:12px}",
				".cfg-btn-icon{box-sizing:border-box;width:26px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}",
				".cfg-btn-icon[data-tone=error]{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 62%,transparent)}",
				".cfg-note{border:1px solid var(--pp-line-accent);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-panel,50%),transparent);padding:8px 10px;font-size:12px;line-height:18px;color:var(--pp-text-secondary)}",
				".cfg-note[data-tone=warn]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 42%,transparent);color:var(--pp-state-warn)}",
				".cfg-empty{padding:24px 12px;text-align:center;font-size:12.5px;line-height:18px;color:var(--pp-text-tertiary)}",
				".cfg-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);border:1px solid var(--dsw-alias-border-l2);border-radius:5px;padding:0 5px;word-break:break-all}",
				".cfg-dep{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;font-size:12px;line-height:18px;color:var(--pp-text-tertiary);padding:1px 0;margin:0 0 6px}",
				".cfg-dep-ico{flex:none;width:13px;height:13px;border-radius:50%;border:1.3px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:9.5px;line-height:10px;font-weight:700;text-align:center;box-sizing:border-box;align-self:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
				".cfg-dep-line{min-width:0}",
				".cfg-dep-title{color:var(--pp-state-warn);font-weight:650}",
				".cfg-dep-text{color:var(--pp-text-tertiary)}",
				".cfg-dep-more{flex:none}",
				".cfg-dep-summary{list-style:none;cursor:pointer;color:var(--pp-text-secondary);font-size:11.5px;text-decoration:underline dotted;text-underline-offset:3px;white-space:nowrap}",
				".cfg-dep-summary::-webkit-details-marker{display:none}",
				".cfg-dep-more[open]{flex-basis:100%;margin:2px 0 0 20px}",
				".cfg-dep-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);border:1px solid var(--dsw-alias-border-l2);border-radius:5px;padding:1px 6px;word-break:break-all}",
				".cfg-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2);margin:0 0 12px;min-width:0;overflow-x:auto}",
				".cfg-tab{box-sizing:border-box;font:inherit;font-size:12.5px;font-weight:600;line-height:18px;height:30px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--pp-text-secondary);cursor:pointer;flex:none}",
				".cfg-tab:hover{color:var(--dsw-alias-label-primary)}",
				".cfg-tab[aria-selected=\"true\"]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--pp-accent,var(--dsw-alias-state-business-primary))}",
				".cfg-tab:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}",
				".cfg-seg{display:inline-flex;gap:2px;padding:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-chip,45%),transparent);border:1px solid var(--pp-line-accent-soft)}",
				".cfg-seg-btn{box-sizing:border-box;height:26px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:12px;cursor:pointer}",
				".cfg-seg-btn[aria-pressed=\"true\"]{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
				".cfg-options{display:flex;gap:10px;flex-wrap:wrap;min-width:0}",
				".cfg-option{box-sizing:border-box;min-width:0;flex:1 1 180px;border:1px solid var(--pp-line-accent-soft);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;padding:10px 12px;color:var(--dsw-alias-label-primary);cursor:pointer}",
				".cfg-option[aria-pressed=\"true\"]{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));border-width:1.5px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 8%,color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent))}",
				".cfg-badge{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px;border-radius:999px;border:1px solid transparent;font-size:11px;line-height:16px;font-weight:600;flex:none}",
				".cfg-badge[data-tone=neutral]{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-chip,45%),transparent);color:var(--pp-text-secondary);border-color:var(--dsw-alias-border-l2)}",
				".cfg-badge[data-tone=accent]{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,transparent);color:var(--pp-accent-text);border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 42%,transparent)}",
				".cfg-badge[data-tone=ok]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--pp-state-ok);border-color:color-mix(in srgb,var(--pp-state-ok) 40%,transparent)}",
				".cfg-badge[data-tone=warn]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);color:var(--pp-state-warn);border-color:color-mix(in srgb,var(--pp-state-warn) 40%,transparent)}",
				".cfg-badge[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 38%,transparent)}",
				".cfg-list{display:flex;flex-direction:column;border:1px solid var(--pp-line-accent);border-radius:10px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-list,50%),transparent);backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3))}",
				".cfg-row{display:flex;align-items:center;gap:8px;padding:8px 10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-row,30%),transparent);min-width:0}",
				".cfg-row+.cfg-row{border-top:1px solid var(--dsw-alias-border-l2)}",
				".cfg-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
				".cfg-row-t{font-size:12.5px;line-height:18px;font-weight:500}",
				".cfg-row-d{font-size:11.5px;line-height:16px;color:var(--pp-text-tertiary)}",
				".cfg-table-wrap{width:100%;overflow-x:auto;border:1px solid var(--pp-line-accent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent)}",
				".cfg-table{border-collapse:collapse;width:100%;font-size:12px;min-width:560px}",
				".cfg-table th,.cfg-table td{border-bottom:1px solid var(--dsw-alias-border-l2);padding:6px 9px;text-align:left;white-space:nowrap}",
				".cfg-table th{color:var(--pp-text-tertiary);font-weight:600}",
				".cfg-table tr:last-child td{border-bottom:0}",
				"@media (max-width:480px){.cfg-grid-2{grid-template-columns:1fr}}",
				"body{--pp-glass-bg:color-mix(in srgb,white 52%,transparent);--pp-glass-bg-hover:color-mix(in srgb,white 70%,transparent);--pp-glass-brd:color-mix(in srgb,white 62%,transparent);--pp-glass-blur:blur(8px) saturate(1.45);--pp-glass-sh:0 10px 24px color-mix(in srgb,black 10%,transparent);--pp-seg-bg:color-mix(in srgb,black 12%,transparent);--pp-seg-on:color-mix(in srgb,white 92%,transparent);--pp-group-bg:color-mix(in srgb,white 44%,transparent);--pp-group-brd:color-mix(in srgb,white 62%,transparent);--pp-row-line:color-mix(in srgb,black 8%,transparent);--pp-field-bg:color-mix(in srgb,white 58%,transparent);--pp-field-brd:color-mix(in srgb,black 10%,transparent);--pp-tabbar-bg:color-mix(in srgb,white 40%,transparent);--pp-tab-on:color-mix(in srgb,white 92%,transparent)}",
				"body[data-ds-dark-theme]{--pp-glass-bg:color-mix(in srgb,black 38%,transparent);--pp-glass-bg-hover:color-mix(in srgb,black 48%,transparent);--pp-glass-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 24%,color-mix(in srgb,white 12%,transparent));--pp-glass-blur:blur(8px) saturate(1.55);--pp-glass-sh:0 10px 26px color-mix(in srgb,black 30%,transparent);--pp-seg-bg:color-mix(in srgb,white 6%,transparent);--pp-seg-on:color-mix(in srgb,white 16%,transparent);--pp-group-bg:color-mix(in srgb,black 34%,transparent);--pp-group-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 24%,color-mix(in srgb,white 10%,transparent));--pp-row-line:color-mix(in srgb,white 7%,transparent);--pp-field-bg:color-mix(in srgb,black 26%,transparent);--pp-field-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,color-mix(in srgb,white 10%,transparent));--pp-tabbar-bg:color-mix(in srgb,black 46%,transparent);--pp-tab-on:color-mix(in srgb,white 14%,transparent)}",
				".cfg-section{display:flex;flex-direction:column;gap:10px;padding-top:14px;margin-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}",
				".cfg-card>.cfg-section:first-child{padding-top:0;margin-top:0;border-top:0}",
				".cfg-section-head{display:flex;align-items:center;gap:8px;margin-bottom:2px;flex-wrap:wrap}",
				".cfg-section-t{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:650;line-height:18px}",
				".cfg-section-t::before{content:\"\";width:2.5px;height:12px;border-radius:2px;background:var(--pp-accent,var(--dsw-alias-state-business-primary));flex:none}",
				".cfg-section-hint{font-size:11px;line-height:15px;color:var(--pp-text-tertiary);min-width:0}",
				".cfg-section-meta{margin-left:auto;font-size:11px;line-height:15px;color:var(--pp-text-tertiary);white-space:nowrap}",
				".cfg-group{border-radius:14px;border:1px solid var(--pp-group-brd);background:var(--pp-group-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 16%,transparent);overflow:hidden}",
				"body[data-ds-dark-theme] .cfg-group{box-shadow:inset 0 1px 0 color-mix(in srgb,white 30%,transparent),inset 1px 0 0 color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,transparent),inset -1px 0 0 color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 20%,transparent),inset 0 0 20px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 8%,transparent)}",
				".cfg-group-hd{display:flex;align-items:center;gap:8px;padding:6px 12px;border-bottom:1px solid var(--pp-row-line);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 40%,transparent)}",
				".cfg-group-hd b{font-size:12px;font-weight:600}",
				".cfg-group-hd .meta{margin-left:auto;font-size:11px;color:var(--pp-text-tertiary)}",
				".cfg-row{display:flex;align-items:center;gap:10px;padding:4px 12px;min-height:36px}",
				".cfg-row+.cfg-row{border-top:1px solid var(--pp-row-line)}",
				".cfg-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:0}",
				".cfg-row-t{font-size:12.5px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-primary)}",
				".cfg-row-d{font-size:10.5px;line-height:14px;color:var(--pp-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
				".cfg-row-ctl{flex:none;display:flex;align-items:center;gap:6px;max-width:58%}",
				".cfg-row-ctl .cfg-input{width:108px}",
				".cfg-row-ctl .cfg-select{width:auto;min-width:132px}",
				".cfg-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;box-sizing:border-box;min-height:28px;height:auto;padding:4px 13px;border-radius:999px;border:1px solid var(--pp-glass-brd);background:var(--pp-glass-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:550;line-height:17px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;flex:none;backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 20%,transparent),var(--pp-glass-sh)}",
				".cfg-btn:hover{background:var(--pp-glass-bg-hover)}",
				".cfg-btn:disabled{opacity:.55;cursor:default}",
				".cfg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
				".cfg-btn-primary{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 74%,transparent);border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 52%,var(--pp-glass-brd));color:var(--dsw-alias-label-primary-foreground);font-weight:600;text-shadow:0 1px 2px color-mix(in srgb,black 22%,transparent)}",
				"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 86%,color-mix(in srgb,white 10%,transparent))}",
				".cfg-btn-danger{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 42%,var(--pp-glass-brd))}",
				".cfg-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--pp-state-error) 10%,transparent)}",
				".cfg-btn-ghost{border-color:transparent;background:transparent;box-shadow:none;backdrop-filter:none;color:var(--pp-text-secondary)}",
				".cfg-btn-ghost:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);box-shadow:none}",
				".cfg-btn-sm{box-sizing:border-box;min-height:24px;padding:3px 10px;border-radius:999px;font-size:11.5px;line-height:15px}",
				".cfg-btn-icon{box-sizing:border-box;width:27px;height:27px;min-height:27px;padding:0;border-radius:9px;flex:none}",
				".cfg-btn-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end;min-width:0}",
				".cfg-input,.cfg-select,.cfg-textarea{box-sizing:border-box;border:1px solid var(--pp-field-brd);border-radius:9px;background:var(--pp-field-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;min-height:28px;height:28px;padding:0 9px;box-shadow:inset 0 1px 2px color-mix(in srgb,black 10%,transparent)}",
				".cfg-textarea{height:auto;min-height:64px;line-height:18px;padding:6px 9px;width:100%;resize:vertical}",
				".cfg-input{padding:0 9px;width:120px}",
				".cfg-input:focus,.cfg-select:focus,.cfg-textarea:focus{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,transparent)}",
				".cfg-input:disabled,.cfg-select:disabled,.cfg-textarea:disabled{opacity:.55;cursor:default}",
				".cfg-select{padding:0 7px;width:100%}",
				".cfg-tabs{position:sticky;top:0;z-index:6;display:flex;gap:2px;padding:3px;margin:0 0 11px;border-radius:14px;border:1px solid var(--pp-glass-brd);background:var(--pp-tabbar-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 22%,transparent),var(--pp-glass-sh);overflow-x:auto;scrollbar-width:none;min-width:0}",
				".cfg-tabs::-webkit-scrollbar{display:none}",
				".cfg-tab{appearance:none;border:0;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:12.5px;font-weight:550;line-height:17px;min-height:29px;padding:5px 13px;border-radius:11px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex:none;transition:background .16s,color .16s,box-shadow .16s}",
				".cfg-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}",
				".cfg-tab[aria-selected=\"true\"]{color:var(--dsw-alias-label-primary);font-weight:600;background:var(--pp-tab-on);box-shadow:0 1px 4px color-mix(in srgb,black 18%,transparent),inset 0 1px 0 color-mix(in srgb,white 24%,transparent)}",
				".cfg-tab:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
				".cfg-tab .cnt{font-size:10px;font-weight:650;line-height:14px;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 17%,transparent);color:var(--pp-accent-text)}",
				".cfg-tab:not([aria-selected=\"true\"]) .cnt{background:var(--dsw-alias-border-l1);color:var(--pp-text-tertiary)}",
				".cfg-seg{display:inline-flex;gap:1px;padding:2px;border-radius:999px;border:1px solid var(--pp-group-brd);background:var(--pp-seg-bg);flex:none;box-shadow:inset 0 1px 2px color-mix(in srgb,black 10%,transparent)}",
				".cfg-seg-btn{box-sizing:border-box;min-height:24px;padding:3px 10px;border:0;border-radius:999px;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:11.5px;line-height:15px;cursor:pointer;white-space:nowrap}",
				".cfg-seg-btn[aria-pressed=\"true\"]{background:var(--pp-seg-on);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:0 1px 3px color-mix(in srgb,black 16%,transparent),inset 0 1px 0 color-mix(in srgb,white 24%,transparent)}",
				".cfg-seg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
				".cfg-badge{max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
				".cfg-chip{display:inline-flex;align-items:center;gap:4px;min-height:19px;max-width:170px;padding:1px 7px;border-radius:7px;font-size:11px;line-height:15px;color:var(--pp-text-secondary);background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 13%,transparent);border:1px solid var(--pp-group-brd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
				".cfg-chip[data-on=\"1\"]{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,transparent);color:var(--pp-accent-text);background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 12%,transparent)}",
				".cfg-savebar{position:sticky;bottom:6px;z-index:7;display:flex;align-items:center;gap:9px;margin:12px 0 2px;padding:6px 9px;border-radius:15px;border:1px solid var(--pp-glass-brd);background:var(--pp-glass-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 22%,transparent),var(--pp-glass-sh)}",
				".cfg-savebar .cfg-status{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
				".cfg-actions{display:flex;align-items:center;gap:6px;flex:none}",
				".cfg-road{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;padding:5px 12px;min-height:44px}",
				".cfg-road:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}",
				".cfg-road+.cfg-road{border-top:1px solid var(--pp-row-line)}",
				".cfg-road-main{display:contents}",
				".cfg-road .cfg-row-t{order:1;flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
				".cfg-road-chips{order:3;flex:1 1 100%;display:flex;gap:4px;flex-wrap:wrap;min-width:0}",
				".cfg-road .cfg-row-ctl{order:2;flex:none;margin-left:auto;max-width:none}",
				".cfg-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:10px}",
				".cfg-thumb{aspect-ratio:16/10;border-radius:9px;border:1px solid var(--pp-group-brd);overflow:hidden;position:relative;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 12%,transparent)}",
				".cfg-thumb[data-sel=\"1\"]{box-shadow:0 0 0 2px var(--pp-accent,var(--dsw-alias-state-business-primary))}",
				".cfg-table-wrap{border-radius:13px;border:1px solid var(--pp-group-brd);background:var(--pp-group-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur)}",
				".cfg-table{font-size:11.5px;min-width:0}",
				".cfg-table th,.cfg-table td{padding:6px 10px;white-space:nowrap}",
				".cfg-table th{font-size:11px;color:var(--pp-text-tertiary);font-weight:600;position:sticky;top:0;background:var(--pp-group-bg);z-index:1}",
				".cfg-empty,.cfg-note,.cfg-code{font-size:11.5px}",
				"textarea.cfg-textarea{width:100%}",
				".cfg-field{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);border:1px solid var(--pp-group-brd)}",
				".cfg-option{max-width:100%;min-width:0}",
				".cfg-option[aria-pressed=\"true\"]{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));border-width:1.5px}",
				"@media (max-width:480px){.cfg-row{flex-wrap:nowrap}.cfg-row-d{display:none}.cfg-row-ctl{max-width:52%}.cfg-tab{padding:5px 11px}.cfg-thumbs{grid-template-columns:repeat(2,1fr)}}",
				".cfg-row-ctl .cfg-range{flex:1 1 0;min-width:0;max-width:220px}",
				".cfg-row-ctl .cfg-val{flex:none;min-width:30px}",
				".cfg-row-ctl .cfg-btn{max-width:100%}",
				"@media (max-width:480px){.cfg-row-ctl{max-width:64%}.cfg-seg-btn{padding:3px 7px;font-size:11px}.cfg-range{min-width:44px;max-width:180px}.cfg-val{min-width:26px}}",
				".cfg-group{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),var(--pp-group-bg))}",
				".cfg-tabs{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),var(--pp-tabbar-bg))}",
				".cfg-btn:not(.cfg-btn-primary):not(.cfg-btn-ghost){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-glass-bg))}",
				".cfg-btn:hover{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l3,6%),var(--pp-glass-bg-hover))}",
				".cfg-chip,.cfg-badge{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent))}",
				".cfg-input,.cfg-select,.cfg-textarea{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-field-bg))}",
				".cfg-tab[aria-selected=\"true\"]{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),var(--pp-tab-on))}",
				".cfg-seg{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-seg-bg))}",
				".cfg-empty,.cfg-note{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
				"body{--pp-l0:0%;--pp-l1:10%;--pp-l2:8%;--pp-l3:6%;--pp-l4:4%;--pp-l5:2%}",
				"body[data-ds-dark-theme]{--pp-l0:0%;--pp-l1:30%;--pp-l2:25%;--pp-l3:20%;--pp-l4:15%;--pp-l5:10%}",
				".cfg-note[data-tone=warn]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 48%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-warn)}",
				".cfg-note[data-tone=error]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-error)}",
				".cfg-note[data-tone=ok]{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 13%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-ok)}",
				"body[data-ds-dark-theme] .cfg-note[data-tone=warn]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 24%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
				"body[data-ds-dark-theme] .cfg-note[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
				"body[data-ds-dark-theme] .cfg-note[data-tone=ok]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 20%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
				".cfg-row{background:transparent}",
				".cfg-group{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
				".cfg-row{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent));border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 20%,var(--pp-row-line));border-radius:12px;margin:4px 0;padding:5px 12px}",
				".cfg-row+.cfg-row{border-top:0}",
				"body[data-ds-dark-theme] .cfg-row{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,25%),color-mix(in srgb,var(--pp-glass-bg) 78%,transparent))}",
				".cfg-section,.cfg-list,.cfg-actions,.cfg-fields,.cfg-tabpanel,.cfg-table-wrap,.cfg-list-wrap{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
				".cfg-group,.cfg-group-hd{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
				".cfg-group-hd{border-bottom:0}",
				"body .cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 52%,var(--pp-glass-brd))}",
				"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 88%,var(--dsw-alias-label-primary))}",
				"body .cfg-btn-primary:disabled{opacity:1;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 26%,var(--pp-glass-bg));color:color-mix(in srgb,var(--dsw-alias-label-primary) 82%,transparent);text-shadow:none}",
				"body .cfg-field{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
				"body .cfg-input,body .cfg-select,body .cfg-textarea{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
				"body .cfg-btn{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
				"body .cfg-savebar{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
				"body .cfg-row{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line))}",
				".cfg-savebar[data-empty]{display:none}",
				"body{--pp-sec-gap:16px;--pp-row-h:34px;--pp-tab-gap:12px}",
				"body .cfg-card{display:flex;flex-direction:column;gap:var(--pp-tab-gap)}",
				"body .cfg-card>.cfg-section{margin:0;padding:0;border-top:0}",
				"body .cfg-section{display:flex;flex-direction:column;gap:8px}",
				"body .cfg-section+.cfg-section{margin-top:var(--pp-sec-gap);padding-top:12px;border-top:1px solid var(--pp-row-line)}",
				"body .cfg-section-head{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;margin-bottom:6px;min-width:0}",
				"body .cfg-section-t{flex:none;white-space:nowrap}",
				"body .cfg-section-hint{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
				"body .cfg-section-meta{flex:none}",
				"body .cfg-tabs{margin:0}",
				"body .cfg-tabpanel>.cfg-section:first-child{margin-top:0;padding-top:0;border-top:0}",
				"body .cfg-row{min-height:var(--pp-row-h);padding:4px 12px}",
				"body .cfg-row[data-empty],body .cfg-row:empty,body .cfg-group:empty,body .cfg-tabpanel:empty{display:none}",
				"body .cfg-grid-2c{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}",
				"body .cfg-grid-2c>.cfg-row,body .cfg-grid-2c>.cfg-tile{margin:0}",
				"body .cfg-tile{display:flex;align-items:center;gap:8px;min-height:var(--pp-row-h);padding:4px 12px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line));border-radius:12px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent));min-width:0}",
				"body .cfg-tile>.cfg-t{font-size:12.5px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-primary);flex:none}",
				"body .cfg-tile>.cfg-ctl{margin-left:auto;display:flex;align-items:center;gap:6px;min-width:0}",
				"body .cfg-tile .cfg-input,body .cfg-tile .cfg-select{height:26px;min-height:26px}",
				"body .cfg-tile .cfg-d{font-size:10.5px;color:var(--pp-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
				"@media (max-width:720px){body .cfg-grid-2c{grid-template-columns:repeat(2,minmax(0,1fr))}}",
				"@media (max-width:480px){body .cfg-grid-2c{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}body .cfg-tile{padding:3px 8px;gap:4px}body .cfg-tile>.cfg-t{font-size:11.5px}body .cfg-tile .cfg-input{min-width:0;width:100%}}",
				"body [data-pp-entry]{min-height:28px!important;height:28px!important;box-sizing:border-box!important;padding:0 10px!important;margin:0 0 4px!important;border-radius:9px!important;gap:8px!important;display:flex!important;align-items:center!important;max-width:100%!important;flex:none!important}",
				"body [data-pp-entry] .cfg-row-main,body [data-pp-entry] .dsh-pp-entry-main{display:flex!important;flex-direction:row!important;align-items:center!important;gap:8px!important;flex:1 1 auto!important;min-width:0!important;overflow:hidden!important}",
				"body [data-pp-entry] .cfg-row-t,body [data-pp-entry] .dsh-pp-entry-title{flex:none!important;margin:0!important;font-size:12px!important;line-height:18px!important;font-weight:500!important;white-space:nowrap!important}",
				"body [data-pp-entry] .cfg-row-d,body [data-pp-entry] .dsh-pp-entry-desc{display:block!important;flex:1 1 auto!important;min-width:0!important;margin:0!important;font-size:10.5px!important;line-height:16px!important;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary))!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}",
				"body [data-pp-entry] .cfg-row-ctl,body [data-pp-entry]>.dsh-pp-sw{flex:none!important;margin:0!important}",
				"@media (max-width:480px){body [data-pp-entry]{padding:0 8px!important}body [data-pp-entry] .cfg-row-d,body [data-pp-entry] .dsh-pp-entry-desc{display:none!important}}",
				"/* @ui-kernel:settings:end */",
				".cfg-card[data-cg-root]{--pp-accent:light-dark(#cc4000,#ff5f26)}",
				".cfg-card[data-cg-root] .cg-group>summary{list-style:none;cursor:pointer;align-items:baseline;gap:8px;flex-wrap:wrap;padding:2px 0}",
				".cfg-card[data-cg-root] .cg-group>summary::-webkit-details-marker{display:none}",
				".cfg-card[data-cg-root] .cfg-input{flex:1;width:auto;min-width:0}",
				".cfg-card[data-cg-root] .cg-unit{flex:none;font-size:10.5px;color:var(--pp-text-tertiary);min-width:0}",
				".cfg-card[data-cg-root] .cg-key{color:var(--pp-text-tertiary);font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}",
				".cfg-card[data-cg-root] code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 70%,transparent);border:1px solid var(--dsw-alias-border-l2);border-radius:4px;padding:0 4px}",
				".cfg-card[data-cg-root] .cg-note b{color:var(--pp-state-warn);font-weight:600}"
			].join("\n");
			(document.head || document.documentElement).appendChild(st);
		}

		// ---------- 控制器: /costguard-cfg RPC + snapshot store ----------
		/* ★`#A57`：通道面双路 —— 先打官方 Fetch 面 `/api/<channel>/<ep>`（0.2.2），
		   失败回落旧通道 `<channel>/<ep>`（0.1.2）；模式缓存 + 诊断锚（禁静默）。 */
		var _faceMode = null;
		function faceRpc(rpc, chName, endpoint, payload) {
			var callApi = function () { return rpc.call("/api", chName + "/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/" + chName, endpoint, payload || {}); };
			var p = _faceMode === "api" ? callApi()
				: _faceMode === "legacy" ? callLegacy()
				: callApi().then(function (r) { _faceMode = "api"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { [chName]: "api" }); } catch (e) {} return r; },
					function () { _faceMode = "legacy"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { [chName]: "legacy" }); } catch (e) {} return callLegacy(); });
			return Promise.resolve(p);
		}

		function createController(connection) {
			var store = createSnapshotStore({ status: "loading", loaded: false, cfg: null, error: "" });
			var lastValue = null;
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "costguard-cfg", endpoint, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch(function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			function publish(value) {
				lastValue = value;
				store.set({ status: "ready", loaded: true, cfg: value, error: "" });
			}
			function fail(message) {
				store.set({ status: "error", loaded: lastValue !== null, cfg: lastValue, error: message || "读取失败" });
			}
			/** get: 卡加载即拉取 (服务端为权威源)。 */
			function refresh() {
				return call("get", {}).then(function (res) {
					if (res && res.ok) { publish(res.value); return res.value; }
					fail(res && res.error && res.error.message);
					return null;
				});
			}
			/** 写端点通用: set/reset/resetAll → 服务端返回最新全量 (defaults/patch/overrides/effective) */
			function mutate(endpoint, payload) {
				return call(endpoint, payload).then(function (res) {
					if (res && res.ok) publish(res.value);
					else fail(res && res.error && res.error.message);
					return res;
				});
			}
			refresh();
			return {
				store: store,
				refresh: refresh,
				setKey: function (key, value) { return mutate("set", { key: key, value: value }); },
				resetKey: function (key) { return mutate("reset", { key: key }); },
				resetAll: function () { return mutate("resetAll", {}); }
			};
		}

		// ---------- 「费用提醒」设置卡 ----------
		function CostGuardCard(props) {
			var state = props.useCostGuardCfg(function (s) { return s; });
			var h = react.createElement;
			var cfg = state && state.cfg;
			var patch = cfg && cfg.patch ? cfg.patch : {};
			var ovr = cfg && cfg.overrides ? cfg.overrides : {};
			var legacy = cfg && cfg.legacy ? cfg.legacy : {};
			var loaded = !!(state && state.loaded);
			// 编辑草稿: 输入中未提交的值 (提交/恢复后清除)
			var [drafts, setDrafts] = react.useState({});
			var [errors, setErrors] = react.useState({});
			var [savedAt, setSavedAt] = react.useState(null);
			var [busy, setBusy] = react.useState(false);
			var flashTimer = react.useRef(null);
			react.useEffect(function () {
				return function () { if (flashTimer.current) clearTimeout(flashTimer.current); };
			}, []);

			/** 字段当前显示值 (草稿优先; 未覆盖 → patch 层, D 键空 = 不覆盖) */
			function displayOf(key, f) {
				if (Object.prototype.hasOwnProperty.call(drafts, key)) return drafts[key];
				if (ovr[key] !== undefined) return String(ovr[key]);
				if (OVR_KEY_SET[key]) return "";
				return patch[key] !== undefined ? String(patch[key]) : "";
			}
			function commit(key) {
				if (!Object.prototype.hasOwnProperty.call(drafts, key)) return;
				var raw = (drafts[key] || "").trim();
				var next = Object.assign({}, drafts);
				delete next[key];
				setDrafts(next);
				if (raw === "") {
					// D 键留空 = 恢复"不覆盖"; A/B/C 空值非法
					if (OVR_KEY_SET[key]) { resetOne(key); return; }
					setErrors(Object.assign({}, errors, { [key]: "值不能为空" }));
					return;
				}
				var n = Number(raw);
				if (!Number.isFinite(n) || n <= 0) {
					setErrors(Object.assign({}, errors, { [key]: "需为正数" }));
					return;
				}
				setBusy(true);
				props.setKey(key, n).then(function (res) {
					setBusy(false);
					if (res && res.ok) flashSaved();
					else setErrors(Object.assign({}, errors, { [key]: (res && res.error && res.error.message) || "保存失败" }));
				}, function () { setBusy(false); });
			}
			function resetOne(key) {
				setErrors(Object.assign({}, errors, { [key]: "" }));
				setBusy(true);
				props.resetKey(key).then(function (res) {
					setBusy(false);
					if (res && res.ok) flashSaved();
					else setErrors(Object.assign({}, errors, { [key]: (res && res.error && res.error.message) || "重置失败" }));
				}, function () { setBusy(false); });
			}
			function resetAll() {
				setBusy(true);
				props.resetAll().then(function (res) {
					setBusy(false);
					if (res && res.ok) { setDrafts({}); setErrors({}); flashSaved(); }
				}, function () { setBusy(false); });
			}
			function flashSaved() {
				setSavedAt(Date.now());
				if (flashTimer.current) clearTimeout(flashTimer.current);
				flashTimer.current = setTimeout(function () { setSavedAt(null); }, 1800);
			}
			function fmtTime(iso) {
				if (!iso) return "";
				try {
					return new Date(iso).toLocaleString("zh-CN", { hour12: false });
				} catch (e) { return iso; }
			}

		/* ---------- 横幅链路可用性（2026-12-07 · 任务 #391） ----------
		   改前只判 window.__DSH_NOTICE_CLIENT_VER__（横幅**装没装**）。装了但链路坏（host-compat 端点丢失 /
		   notice-banner store 缺 banner-kit / 服务未起）时卡片永不上屏、提醒恒空 ⇒ 降级方案无意义。
		   现口径：以渲染器发布的 window.__DSH_NOTICE_HEALTH__ 为准 —— ok:false 才判不可用（走文字降级）；
		   ok:true / null / 缺键 ⇒ 按在位可用处理（旧渲染器无该面 ⇒ 保持旧行为，不误报）。 */
		function bannerRendererPresent() {
			try { return typeof window !== "undefined" && !!window.__DSH_NOTICE_CLIENT_VER__; } catch (e) { return false; }
		}
		function bannerHealthNow() {
			try { var h = typeof window !== "undefined" ? window.__DSH_NOTICE_HEALTH__ : null; return h && typeof h === "object" ? h : null; } catch (e) { return null; }
		}
		function bannerReasonText(h) {
			var r = h && typeof h.reason === "string" ? h.reason : "";
			if (!r) return "运行状态异常";
			if (r.indexOf("degraded:banner-kit") === 0) return "横幅共享库缺失";
			if (r.indexOf("degraded:") === 0) return "横幅服务降级";
			if (r === "fetch-failed") return "取数通道不可用";
			if (r.indexOf("capability:") === 0) return "事件类型未就绪";
			if (r === "connection") return "连接服务不可用";
			return "运行状态异常";
		}
		function bannerUsable(h) {
			if (!bannerRendererPresent()) return false;
			var hh = h === undefined ? bannerHealthNow() : h;
			return !(hh && hh.ok === false);
		}
		/** 挂载期订阅健康面变化，并在未知/过期/故障时请渲染器按需复探（旧渲染器无事件/钩子 ⇒ 保持旧行为）。 */
		function useBannerHealth() {
			var hs = react.useState(bannerHealthNow);
			var health = hs[0], setHealth = hs[1];
			react.useEffect(function () {
				var alive = true;
				function onHealth(ev) { if (alive) setHealth((ev && ev.detail) || bannerHealthNow()); }
				try { if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("dsh-notice-health", onHealth); } catch (e0) { /* 忽略 */ }
				try {
					var cur = bannerHealthNow();
					if ((!cur || !cur.at || Date.now() - cur.at > 15000 || cur.ok === false) && typeof window !== "undefined" && typeof window.__DSH_NOTICE_HEALTH_REFETCH__ === "function") {
						window.__DSH_NOTICE_HEALTH_REFETCH__();
					}
				} catch (e1) { /* 忽略 */ }
				return function () {
					alive = false;
					try { if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("dsh-notice-health", onHealth); } catch (e2) { /* 忽略 */ }
				};
			}, []);
			return health;
		}
		function DepNotice() {
			var health = useBannerHealth();
			if (bannerUsable(health)) return null;
			var missing = !bannerRendererPresent();
			return react.createElement("div", { className: "cfg-dep", "data-cfg-dep": "dsh-notice-banner", "data-cfg-dep-state": missing ? "missing" : "unavailable", role: "note" }, [
				react.createElement("span", { className: "cfg-dep-ico", key: "i" }, "!"),
				react.createElement("span", { className: "cfg-dep-line", key: "l" }, [
					react.createElement("b", { className: "cfg-dep-title", key: "t" }, missing ? "未安装横幅插件" : "横幅插件不可用"),
					react.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 状态行与告警卡暂不显示，守门逻辑照常" : " · 状态行与告警卡暂不显示，守门逻辑照常（" + bannerReasonText(health) + "）")
				]),
				missing ? react.createElement("details", { className: "cfg-dep-more", key: "d" }, [
					react.createElement("summary", { className: "cfg-dep-summary", key: "s" }, "安装命令"),
					react.createElement("code", { className: "cfg-dep-code", key: "c" }, "dsh plugin add @ericality/dsh-notice-banner")
				]) : null
			]);
		}
		function depNotice() { return react.createElement(DepNotice); }

			var note = h("div", { className: "cfg-note cg-note", "data-cg-note": "1" }, [
				h("b", null, "唯一配置入口"),
				"：本卡取代 patch config / 命令配置 —— 修改经 ",
				h("code", null, "/costguard-cfg"),
				" RPC 写服务端 ",
				h("code", null, "插件配置（插件页保存）"),
				" · 读取链 ",
				h("b", null, "默认 ← patch ← 卡内覆盖"),
				" · 改后",
				h("b", null, "即时生效无需重启"),
				"（仿壁纸卡持久化先例）"
			]);

			if (!loaded) {
				return h("div", { className: "cfg-card", "data-cg-root": "" }, [
					depNotice(),
					note,
					h("p", { className: "cfg-hint" }, state && state.status === "error"
						? "配置读取失败：" + (state.error || "") + "（RPC 未注册？需容器重启后生效）"
						: "加载中…")
				]);
			}

			var groupEls = GROUPS.map(function (g) {
				var fieldEls = g.fields.map(function (f) {
					var val = displayOf(f.key, f);
					var noteLine = g.ovrLike
						? (f.note || "")
						: (patch[f.key] !== undefined ? "patch 默认 " + patch[f.key] + (f.unit === "元" ? " 元" : f.unit === "回合" ? " 回合" : f.unit === "×" ? "" : " " + f.unit) : "");
					var overridden = ovr[f.key] !== undefined;
					var err = errors[f.key];
					return h("div", { className: "cfg-field", key: f.key }, [
						h("div", { className: "cfg-head" }, [
							h("span", { className: "cfg-label" }, f.zh),
							h("code", { className: "cg-key" }, f.key),
							overridden ? h("span", { className: "cfg-badge", "data-tone": "accent", "data-cg-overridden": f.key }, "已覆盖") : null
						]),
						noteLine ? h("p", { className: "cfg-hint" }, noteLine) : null,
						h("div", { className: "cfg-head" }, [
							h("input", {
								className: "cfg-input",
								type: "text",
								inputMode: "decimal",
								value: val,
								placeholder: f.ph || (patch[f.key] !== undefined ? String(patch[f.key]) : ""),
								disabled: busy,
								onChange: function (e) {
									setDrafts(Object.assign({}, drafts, { [f.key]: e.target.value }));
									if (errors[f.key]) setErrors(Object.assign({}, errors, { [f.key]: "" }));
								},
								onBlur: function () { commit(f.key); },
								onKeyDown: function (e) {
									if (e.key === "Enter") { commit(f.key); e.currentTarget.blur(); }
								}
							}),
							h("span", { className: "cg-unit" }, f.unit),
							h("button", {
								type: "button",
								className: "cfg-btn-icon",
								title: overridden ? "恢复默认（清除该覆盖，回到 patch 值）" : (g.ovrLike ? "该键未覆盖（留空即为不覆盖）" : "当前已是默认（patch 值）"),
								disabled: busy || (!overridden && !Object.prototype.hasOwnProperty.call(drafts, f.key)),
								onClick: function () {
									if (Object.prototype.hasOwnProperty.call(drafts, f.key)) {
										var next = Object.assign({}, drafts);
										delete next[f.key];
										setDrafts(next);
										return;
									}
									if (overridden) resetOne(f.key);
								}
							}, "↺")
						]),
						err ? h("p", { className: "cfg-status", "data-tone": "error" }, err) : null
					]);
				});
				return h("details", { className: "cfg-section cg-group", key: g.id, open: g.open, "data-cg-group": g.id }, [
					h("summary", { className: "cfg-section-head" }, [
						h("span", { className: "cfg-section-t" }, g.title),
						h("span", { className: "cfg-section-meta" }, g.tag)
					]),
					h("div", { className: "cfg-fields" }, fieldEls)
				]);
			});

			var roEl = h("details", { className: "cfg-section cg-group", "data-cg-group": "legacy" }, [
				h("summary", { className: "cfg-section-head" }, [
					h("span", { className: "cfg-section-t" }, "遗留仅展示（只读 · 不再参与触发）"),
					h("span", { className: "cfg-section-meta" }, "废弃 / 仅 /costguard-test 参考")
				]),
				h("div", { className: "cfg-list" }, RO_ITEMS.map(function (r) {
					var v = legacy[r.key];
					return h("div", { className: "cfg-row", key: r.key }, [
						h("div", { className: "cfg-row-main" }, [
							h("span", { className: "cfg-row-t" }, [r.key, h("span", { className: "cfg-badge", "data-tone": "neutral", key: "b" }, r.tag)]),
							h("span", { className: "cfg-row-d" }, "默认 " + (v !== undefined ? v : "—") + " · " + r.note)
						])
					]);
				}))
			]);

			var actions = h("div", { className: "cfg-actions" }, [
				h("button", {
					type: "button",
					className: "cfg-btn cfg-btn-primary",
					disabled: busy,
					onClick: resetAll
				}, "整卡重置默认（patch 默认）"),
				savedAt !== null
					? h("span", { className: "cfg-status", "data-tone": "ok", key: "saved" }, "✓ 已保存")
					: h("span", { className: "cfg-hint" }, "单项 ↺ 恢复默认 · 修改即时生效"),
				cfg && cfg.updatedAt
					? h("span", { className: "cfg-hint" }, "服务端同步于 " + fmtTime(cfg.updatedAt))
					: null
			]);

			var footer = h("p", { className: "cfg-hint" }, [
				"命令调整：",
				h("code", null, "/costguard-stats"),
				" 查看 与 ",
				h("code", null, "/costguard-test"),
				" 验证保留 · ",
				h("code", null, "set / clear"),
				" 已移除；原 set 另支持的 ",
				h("code", null, "cacheReadPerTurn / stepsPerTurn"),
				" 两覆盖字段随 set/clear 一并移除（不入卡，回落实测均值链）。数值以实际保存为准。"
			]);

			return h("div", { className: "cfg-card", "data-cg-root": "" }, [depNotice(), note].concat(groupEls, [actions, roEl, footer]));
		}

		// ---------- 注册 ----------
		var inject = ["slots", "locale", "connection"];
		// 中文卡 (zh 即 en, 免英文回退缺失)
		var dict = {};

		function apply(ctx) {
			injectCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: dict, en: dict }); }, "ui-cost-guard: settings card dictionaries");
			var controller = createController(ctx.get("connection"));

			// 设置菜单「本地插件」列: 「费用提醒」卡 body (仿 bg-image/quick-insert 卡先例)
			// 卡只注册 body: 胶囊外壳 + 折叠 + 箭头由容器 (quick-insert) 提供 (契约 §1/§5.1)
			var cardInjected = function () {
				return {
					hooks: { costGuardCfg: controller.store },
					setKey: controller.setKey,
					resetKey: controller.resetKey,
					resetAll: controller.resetAll,
					refresh: controller.refresh
				};
			};
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({
					name: "plugins.bundle.config",
					key: "@ericality/dsh-cost-guard",
					locale: NS,
					inject: cardInjected
				}, CostGuardCard);
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
