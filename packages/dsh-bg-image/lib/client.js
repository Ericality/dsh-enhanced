window.__ModuleLoader__.load({
	id: "@ericality/dsh-bg-image",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		let react = require("react");
		let { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// ═══════════════════════════════════════════════════════════════════
		//  常量
		// ═══════════════════════════════════════════════════════════════════
		/** 包名统一标识: 页根 data-pp-page / 入口 data-pp-entry / 设置卡 data-cfg-root / accent 选择器共用。 */
		const PKG = "@ericality/dsh-bg-image";
		/** 多语言命名空间。 */
		const NS = "ui-bg-image";
		/**
		 * localStorage 缓存键 (v3.0.0 起仅作缓存 + 旧设置迁移源)。
		 * 设置的权威存储是服务端 $DSH_HOME/bg-image-settings.json (经 /bg-image RPC,
		 * 所有浏览器统一); 宿主 settings 平面白名单不可扩展, 故不走 settings.yaml。
		 */
		const STORE_KEY = "dsh.bg-image.v2";
		/** 右下角壁纸介绍本地缓存键 (每日模式): 避免每次页面加载强制服务端重抓外网 (~9s) */
		const CREDIT_STORE_KEY = "dsh.bg-image.credit.v1";
		/** 介绍缓存有效期: 与服务端缓存 TTL (12h) 对齐, 期间直接用本地缓存不请求 */
		const CREDIT_TTL = 12 * 3600 * 1000;
		/** 默认背景: 本地桥插件提供的 Bing 每日壁纸 (同源, 每日自动换图)。 */
		const DEFAULT_IMAGE = "api/wallpaper/daily";
		/** 内置示例图（深蓝渐变），仅兜底展示用。 */
		const SAMPLE_IMAGE = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%221600%22%20height%3D%22900%22%20viewBox%3D%220%200%201600%20900%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22a%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%230b1026%22%2F%3E%3Cstop%20offset%3D%220.5%22%20stop-color%3D%22%231b2450%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%230e1633%22%2F%3E%3C%2FlinearGradient%3E%3CradialGradient%20id%3D%22b%22%20cx%3D%220.28%22%20cy%3D%220.22%22%20r%3D%220.75%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%233b5bdb%22%20stop-opacity%3D%220.55%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%233b5bdb%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3CradialGradient%20id%3D%22c%22%20cx%3D%220.82%22%20cy%3D%220.85%22%20r%3D%220.8%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%237c3aed%22%20stop-opacity%3D%220.4%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%237c3aed%22%20stop-opacity%3D%220%22%2F%3E%3C%2FradialGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%221600%22%20height%3D%22900%22%20fill%3D%22url%28%23a%29%22%2F%3E%3Crect%20width%3D%221600%22%20height%3D%22900%22%20fill%3D%22url%28%23b%29%22%2F%3E%3Crect%20width%3D%221600%22%20height%3D%22900%22%20fill%3D%22url%28%23c%29%22%2F%3E%3C%2Fsvg%3E";
		/** 预设参数（适合 Bing 每日壁纸: 面板 78% 半透明 + 14px 磨砂 + 暗色遮罩提对比）。 */
		const DEFAULT_OPACITY = 78;
		/** 8.0.6 起 blur/surfaceBlur 只作旧键迁移源, 不再直接驱动样式 (见 frostOf)。 */
		const DEFAULT_BLUR = 14;
		const DEFAULT_SURFACE_BLUR = 18;
		/** 登录页与聊天背景同步锁定默认时长 (秒): 登录页 mode=current 锁定该时长,
		 *  锁期内聊天页跟随同一张文件夹壁纸 (覆盖"打开登录页→登录进去"流程)。 */
		const DEFAULT_LOCK_SEC = 120;
		/** 刷新换图间隔默认 (秒): every 策略 N 秒内刷新不换图, 超过 N 秒刷新才换 (默认 1s = 每次刷新换) */
		const DEFAULT_REFRESH_SEC = 1;
		/** 8.0.6 新参数默认值: 全部 additive, 默认与 8.0.5 观感等价 (见 frostOf 的等价式)。 */
		const DEFAULT_FROST = 23; // round(sqrt(14² + 18²)) = 23, 等价 8.0.5 双模糊 14px+18px
		const DEFAULT_SIDEBAR_OPACITY = 0; // 0 = 跟随主遮罩 (不额外压暗)
		const DEFAULT_TINT = "auto"; // auto=跟随主题底色 / dark / light / custom
		const DEFAULT_TINT_COLOR = "#000000";
		const DEFAULT_BRIGHTNESS = 100; // %
		const DEFAULT_SATURATION = 125; // %, 兼容 8.0.5 壁纸层 saturate(1.25)
		const DEFAULT_FILL = "cover";
		const DEFAULT_VIGNETTE = 0; // 0-100
		/** 图片列表 (v7.0.0) 的内置键: 黑名单 / 收藏夹 (自定义列表 = list:<id>) */
		const LIST_ALL = "all";
		const LIST_BLACK = "black";
		const LIST_LIKES = "likes";
		const LIST_PREFIX = "list:";
		/** 图片列表分页 (v7.2.0): 每页条数可选, 选择存 localStorage (纯 UI 偏好, 不同步服务端) */
		const PAGE_SIZES = [12, 24, 48, 96, 192];
		const DEFAULT_PAGE_SIZE = 48;
		const PAGE_SIZE_KEY = "dsh.bg-image.pageSize";
		function loadPageSize() {
			try {
				const n = Number(localStorage.getItem(PAGE_SIZE_KEY));
				return PAGE_SIZES.indexOf(n) >= 0 ? n : DEFAULT_PAGE_SIZE;
			} catch {
				return DEFAULT_PAGE_SIZE;
			}
		}
		function savePageSize(n) {
			try { localStorage.setItem(PAGE_SIZE_KEY, String(n)); } catch { /* 存不了只影响下次默认 */ }
		}
		/** 页面加载级随机数 (cache busting): 每次刷新页面重新生成 → folder 随机 URL
		 *  每次都不同 → 浏览器内存缓存 (F5 普通刷新也会命中) 必不命中 → 每次刷新
		 *  都重新请求新随机图; 同一页面内固定 → 皮肤切换不触发新请求 (v5.4)。 */
		const PAGE_BUST = Math.random().toString(36).slice(2, 10);

		// ═══════════════════════════════════════════════════════════════════
		//  设置段 (v3.0.0: 服务端 RPC 为源, localStorage 仅作缓存 + 旧设置迁移源)
		// ═══════════════════════════════════════════════════════════════════
		/** 当前设置段 (内存态)。服务端 /bg-image RPC 持久化, 所有浏览器统一。 */
		let currentSection = loadLocalCache();
		/** 读 localStorage 缓存 (首屏快速渲染 + 旧设置迁移源; 损坏/缺失 → 空)。 */
		function loadLocalCache() {
			try {
				const raw = localStorage.getItem(STORE_KEY);
				if (!raw) return {};
				const parsed = JSON.parse(raw);
				return parsed && typeof parsed === "object" ? parsed : {};
			} catch {
				return {};
			}
		}
		/** 写 localStorage 缓存 (跨标签页同步 + 离线兜底)。 */
		function saveLocalCache(section) {
			try {
				localStorage.setItem(STORE_KEY, JSON.stringify(section));
			} catch {
				/* 存储满/不可用时静默失败，仅本次会话不持久 */
			}
		}
		/** 读取当前设置段；空 image 表示使用内置示例图。 */
		function loadSection() {
			return currentSection;
		}
		/** 深合并写回（更新内存 + localStorage 缓存；服务端持久化由 apply 内 write 同步）。 */
		function saveSection(patch) {
			currentSection = Object.assign({}, currentSection, patch);
			saveLocalCache(currentSection);
			return currentSection;
		}
		/** 清除设置，回到默认。 */
		function clearSection() {
			currentSection = {};
			try {
				localStorage.removeItem(STORE_KEY);
			} catch {}
		}

		// ═══════════════════════════════════════════════════════════════════
		//  CSS 生成
		// ═══════════════════════════════════════════════════════════════════
		/** 空 image 表示"使用默认 Bing 每日壁纸"。 */
		function effectiveMode(section) {
			if (section && section.mode) return section.mode;
			// 旧设置兼容: 有非默认 image → 自定义; 否则每日壁纸
			if (section && section.image && section.image !== DEFAULT_IMAGE) return "custom";
			return "daily";
		}
		/**
		 * 壁纸目标宽度 (v7.5.0):
		 *   桌面 + 内网  → 0 (不传 w ⇒ 服务端出原图, 画质优先)
		 *   移动端或外网 → 1920 (1080p, 原图 3.3MB → 约 0.57MB, 省 ~83% 流量)
		 * 为什么客户端决定: 服务端拿不到可靠的"设备/链路"判据 (UA 可伪造、Client Hints 未开、
		 * 隧道与内网在容器侧同源), 而浏览器这边有视口宽度和 location.hostname。
		 */
		const COMPRESS_WIDTH = 1920;
		function isPrivateHost(host) {
			return host === "localhost"
				|| host === "127.0.0.1"
				|| host === "::1"
				|| host === "[::1]"
				|| host === "0.0.0.0"
				|| /^10\./.test(host)
				|| /^192\.168\./.test(host)
				|| /^172\.(1[6-9]|2\d|3[01])\./.test(host)
				|| /\.local$/i.test(host)
				|| /\.lan$/i.test(host);
		}
		/** 是否小屏 (与 wallpaperWidth 的阈值一致, 预览图也按它取宽度) */
		function isSmallScreen() {
			try {
				return window.matchMedia ? window.matchMedia("(max-width: 768px)").matches : (window.innerWidth || 0) <= 768;
			} catch {
				return false;
			}
		}
		function wallpaperWidth() {
			try {
				const host = String((window.location && window.location.hostname) || "");
				const external = !!host && !isPrivateHost(host);
				const mobile = window.matchMedia
					? window.matchMedia("(max-width: 768px)").matches
					: (window.innerWidth || 0) <= 768;
				return external || mobile ? COMPRESS_WIDTH : 0;
			} catch {
				return 0;
			}
		}

		/** 8.1.0 路径/文案小工具: 绝对路径判定、目录相对路径换算、模板替换、字节格式化。 */
		function isAbsPath(p) {
			return /^\//.test(p) || /^[A-Za-z]:[\\/]/.test(p);
		}
		function pathNorm(p) {
			return String(p || "").replace(/\\/g, "/").replace(/\/+$/, "");
		}
		/** 所选绝对目录是否在 base 内: 是 ⇒ 返回相对路径 ("" = 根目录), 否 ⇒ null。mac/win 按大小写不敏感比较。 */
		function relUnder(base, picked) {
			const b = pathNorm(base);
			const p = pathNorm(picked);
			if (!b || !p) return null;
			let insensitive = false;
			try {
				insensitive = /mac|darwin|win/i.test(String((navigator && (navigator.platform || navigator.userAgent)) || ""));
			} catch { insensitive = false; }
			const bb = insensitive ? b.toLowerCase() : b;
			const pp = insensitive ? p.toLowerCase() : p;
			if (pp === bb) return "";
			if (pp.indexOf(bb + "/") !== 0) return null;
			return p.slice(b.length).replace(/^\/+/, "");
		}
		function fmtText(tpl, value) {
			return String(tpl == null ? "" : tpl).replace(/\{n\}/g, String(value == null ? "" : value));
		}
		function fmtBytes(n) {
			const v = Number(n) || 0;
			if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + "MB";
			if (v >= 1024) return Math.round(v / 1024) + "KB";
			return v + "B";
		}

		/** 按模式生成背景图 URL: daily=/bing-wallpaper, folder=随机端点, custom=用户填的 URL */
		function effectiveImage(section) {
			const mode = effectiveMode(section || {});
			if (mode === "folder") {
				const strategy = (section && section.strategy) || "every";
				const q = new URLSearchParams();
				if (section && section.folderPath) q.set("path", section.folderPath);
				q.set("mode", strategy);
				if (strategy === "interval") {
					const raw = section && section.intervalMin ? Number(section.intervalMin) : 60;
					const min = Number.isFinite(raw) && raw > 0 ? raw : 60;
					q.set("intervalMs", String(min * 60000));
				}
				// every 策略的换图间隔 (秒): N 秒内刷新不换图, 超过才换; 服务端按此控制随机缓存 TTL
				if (strategy === "every") {
					const raw = section && section.refreshSec ? Number(section.refreshSec) : DEFAULT_REFRESH_SEC;
					const sec = Number.isFinite(raw) && raw >= 1 && raw <= 3600 ? raw : DEFAULT_REFRESH_SEC;
					q.set("refreshSec", String(sec));
				}
				// 随机来源 (v7.0.0): all=全部减黑名单 / likes=收藏夹 / list:<id>=自定义列表
				// (后两者不受黑名单影响; 来源池为空时服务端回落全随机并在 debug 日志留痕)
				const source = (section && section.source) || LIST_ALL;
				if (source && source !== LIST_ALL) q.set("source", source);
				// 目标宽度 (v7.5.0): 移动端/外网才传, 桌面内网不传 (出原图)
				const wantW = wallpaperWidth();
				if (wantW) q.set("w", String(wantW));
				// 页面级 bust 参数: 绕过浏览器内存缓存, 保证每次刷新都重新请求随机图
				// (服务端缓存 key 不含此参数, 不影响 every/daily/interval 策略)
				q.set("_", PAGE_BUST);
				// 页面 token (v7.0.1): 服务端按它记住"发给这页的那张图", /wallpaper-current?c= 才精确
				q.set("c", PAGE_BUST);
				return "api/wallpaper/folder?" + q.toString();
			}
			if (mode === "custom") return (section && section.image) || SAMPLE_IMAGE;
			// 每日壁纸同样按设备/链路决定是否要 1080p (v7.5.0)
			const dailyW = wallpaperWidth();
			return dailyW ? `${DEFAULT_IMAGE}?w=${dailyW}` : DEFAULT_IMAGE;
		}
		// ═══════════════════════════════════════════════════════════════════
		//  8.0.6 参数归一 (读侧统一夹取; 缺省/越界/坏值都回到安全默认)
		// ═══════════════════════════════════════════════════════════════════
		const clampNum = (v, min, max, fallback) => {
			const n = Number(v);
			if (!Number.isFinite(n)) return fallback;
			return Math.min(max, Math.max(min, n));
		};
		const TINTS = ["auto", "dark", "light", "custom"];
		const FILLS = ["cover", "contain", "tile", "blurfill"];
		/**
		 * 旧双模糊 → 单一「壁纸磨砂」的迁移式:
		 *   8.0.5 的观感 = 壁纸层 filter blur(B) 与遮罩层 backdrop blur(S) 两段高斯串联;
		 *   两段高斯串联等价于单段 σ = sqrt(B² + S²) (CSS blur(<length>) 的长度即标准差 σ),
		 *   且遮罩是纯色半透明覆盖, 先糊壁纸再上色 = 先 backdrop 取景糊再上色, 顺序可交换。
		 *   ⇒ frost = round(sqrt(B² + S²)), 夹到 0-40; 旧默认 14/18 → 23。
		 * frostSet=true 表示用户已在 8.0.6 显式设过新键, 此后不再用旧键覆盖。
		 */
		function frostOf(section) {
			const s = section || {};
			if (s.frostSet === true && s.frost !== void 0 && s.frost !== null && s.frost !== "") {
				return Math.round(clampNum(s.frost, 0, 40, DEFAULT_FROST));
			}
			const b = clampNum(s.blur, 0, 40, DEFAULT_BLUR);
			const sf = clampNum(s.surfaceBlur, 0, 40, DEFAULT_SURFACE_BLUR);
			return Math.round(clampNum(Math.sqrt(b * b + sf * sf), 0, 40, DEFAULT_FROST));
		}
		const sidebarOpacityOf = (section) => Math.round(clampNum((section || {}).sidebarOpacity, 0, 100, DEFAULT_SIDEBAR_OPACITY));
		/** 左侧栏磨砂 (面板自己的背景模糊, 挂在侧栏元素自身): 复用旧键 surfaceBlur —— 8.0.4/8.0.5 的「遮罩磨砂」就是 backdrop 模糊,
		 *  8.0.6 合并成壁纸磨砂后被丢掉, 这里按原键恢复; 0-40, 缺省 18 (旧默认)。 */
		const panelBlurOf = (section) => Math.round(clampNum((section || {}).surfaceBlur, 0, 40, DEFAULT_SURFACE_BLUR));
		function tintOf(section) {
			const t = String((section || {}).tint || DEFAULT_TINT);
			return TINTS.indexOf(t) >= 0 ? t : DEFAULT_TINT;
		}
		function tintColorOf(section) {
			const c = String((section || {}).tintColor || DEFAULT_TINT_COLOR).trim();
			return /^#[0-9a-f]{3,8}$/i.test(c) ? c : DEFAULT_TINT_COLOR;
		}
		function fillOf(section) {
			const f = String((section || {}).fill || DEFAULT_FILL);
			return FILLS.indexOf(f) >= 0 ? f : DEFAULT_FILL;
		}
		const brightnessOf = (section) => Math.round(clampNum((section || {}).brightness, 50, 150, DEFAULT_BRIGHTNESS));
		const saturationOf = (section) => Math.round(clampNum((section || {}).saturation, 0, 200, DEFAULT_SATURATION));
		const vignetteOf = (section) => Math.round(clampNum((section || {}).vignette, 0, 100, DEFAULT_VIGNETTE));
		/** 遮罩/侧栏遮罩用的底色 (auto=跟随主题底色变量, dark/light=纯黑/纯白, custom=用户色)。 */
		function tintBaseOf(section) {
			const t = tintOf(section);
			return t === "auto" ? "var(--dsw-alias-bg-base)" : t === "dark" ? "#000000" : t === "light" ? "#ffffff" : tintColorOf(section);
		}

		/** 背景层 CSS: 只含 html/body 与壁纸层 (皮肤/面板变化**不重写**此层,
		 *  保证背景图 URL 不变时浏览器不重复请求 → 一次刷新只有一张随机图)。 */
		function buildBgCss(image) {
			const url = `url("${image}")`;
			return `
/* ── 背景图插件 @deepseek-ai/dsh-bg-image: 背景层 (仅 URL 变化时重写) ──
   v7.3.0: 壁纸改画在**真实元素** .bgImg_layer 上 (不再画在 html/body 背景)。
   8.0.6: 壁纸层 z-index -3; 「模糊填充」时多一层清晰照片 .bgImg_photo (z-index -2);
   其上是遮罩层 .bgImg_mask / 侧栏遮罩 .bgImg_sideMask / 暗角 .bgImg_vignette (均 z-index -1)。
   html 留主题底色兜底 (插件未加载/壁纸未就绪时不是白屏), body 透明 (否则会盖住负 z 层)。 */
html {
	background-color: var(--dsw-alias-bg-base) !important;
}
body {
	background-color: transparent !important;
	background-image: none !important;
}
.bgImg_layer {
	position: fixed;
	inset: -56px; /* 外扩, 避免高斯模糊在视口边缘渗出透明缝 */
	opacity: 0;
	z-index: -3;
	pointer-events: none;
	background-image: ${url} !important;
	background-size: cover;
	background-position: center !important;
	background-repeat: no-repeat;
}
/* 模糊填充的第二层: 清晰照片 (contain), 只在 fill=blurfill 时显示 */
.bgImg_photo {
	position: fixed;
	inset: 0;
	opacity: 0;
	z-index: -2;
	pointer-events: none;
	display: none;
	background-image: ${url} !important;
	background-size: contain !important;
	background-position: center !important;
	background-repeat: no-repeat !important;
}
.bgImg_photo[data-on="1"] { display: block; }
`;
		}
		/** 壁纸磨砂 / 遮罩 / 宿主覆盖 / 右下角 / 设置UI 样式 (滑块或皮肤变化时重写; 不含背景图 URL)。
		 *  8.0.6: 唯一遮罩仍是 .bgImg_mask; 壁纸磨砂作用在壁纸层上;
		 *  hotfix5: 主遮罩整屏静态 (不留洞/不跟踪侧栏几何); 侧栏 = 自己的底色 + 自己的 backdrop 模糊 (同一元素自身属性);
		 *  暗角是独立全屏层, 默认 0 不开, 不改 8.0.5 观感。 */
		function buildRestCss(image, section) {
			const s = section || {};
			const panel = Math.round(clampNum(s.opacity, 50, 100, DEFAULT_OPACITY));
			const frost = frostOf(s);
			const sideOp = sidebarOpacityOf(s);
			const tintBase = tintBaseOf(s);
			const brightness = brightnessOf(s);
			const saturation = saturationOf(s);
			const fill = fillOf(s);
			const vignette = vignetteOf(s);
			const maskPaint = `color-mix(in srgb, ${tintBase} ${panel}%, transparent)`;
			const sidePaint = `color-mix(in srgb, ${tintBase} ${sideOp}%, transparent)`;
			let bgSize = "cover";
			let bgRepeat = "no-repeat";
			if (fill === "contain") bgSize = "contain";
			else if (fill === "tile") { bgSize = "auto"; bgRepeat = "repeat"; }
			const blurfill = fill === "blurfill";
			// 平铺/模糊填充不靠外扩遮糊边; 只有 cover+vignette 与模糊填充保留 -56 外扩
			const layerInset = blurfill ? -56 : (fill === "cover" && frost > 0 ? -56 : 0);
			const layerBlur = blurfill ? Math.min(90, frost + 36) : frost;
			const layerFilter = `${layerBlur > 0 ? `blur(${layerBlur}px) ` : ""}brightness(${brightness}%) saturate(${saturation}%)`;
			const photoFilter = `brightness(${brightness}%) saturate(${saturation}%)`;
			const panelFrost = panelBlurOf(s);
			// 8.0.6-hotfix5 (用户令「侧栏自己就是一个图层, 自己管自己, 为什么加个图层和他一起更新」):
			// 主遮罩恢复整屏静态一层 —— 不再按侧栏几何留洞、不随开合动画更新; 侧栏面板自己画自己的底色。
			const maskRule = `background-color: ${maskPaint};
	background-image: none;`;
			const vig = (vignette / 100 * 0.72).toFixed(3);
			return `
/* ── 背景图插件 @deepseek-ai/dsh-bg-image: 壁纸磨砂/遮罩/宿主覆盖/右下角/设置UI (可重写) ── */
.bgImg_layer {
	inset: ${layerInset}px;
	background-size: ${bgSize};
	background-repeat: ${bgRepeat};
	filter: ${layerFilter} !important;
	-webkit-filter: ${layerFilter} !important;
}
.bgImg_photo {
	filter: ${photoFilter} !important;
	-webkit-filter: ${photoFilter} !important;
}
@keyframes bgImg-fade { from { opacity: 0 } to { opacity: 1 } }
.bgImg_layer.bgImg-reveal, .bgImg_photo.bgImg-reveal { opacity: 1; animation: bgImg-fade .26s ease-out both; }
/* ── 8.0.6 单一全屏遮罩层: 壁纸最底 → 本层 → 内容 ──
   hotfix5: 整屏静态一层, 不留洞、不跟随侧栏几何; 面板自己画自己的底色。
   「背景磨砂」= 本层静态 backdrop 模糊 (作用在壁纸后景, 不挂在会被动画的元素上)。 */
.bgImg_mask {
	position: fixed;
	inset: 0;
	z-index: -1;
	pointer-events: none;
	${maskRule}
	transition: background-color .18s ease;
}
@supports not (background: color-mix(in srgb, red 50%, blue)) {
	.bgImg_mask { background-color: var(--dsw-alias-bg-base) !important; background-image: none !important; }
}
/* 8.0.6-hotfix: 原 .bgImg_sideMask 独立层已退役 —— 它画在内容之下, 手机抽屉透明时后面的页面内容会直接透出;
   hotfix5: 面板背景由左侧栏(含抽屉)元素自身绘制 (浓度 = sidebarOpacity), 无任何跟随侧栏几何更新的伴随层。 */
/* 暗角: 独立全屏层, 默认 0=不显示; 只压边缘, 不挡点击 */
.bgImg_vignette {
	position: fixed;
	inset: 0;
	z-index: -1;
	pointer-events: none;
	display: ${vignette > 0 ? "block" : "none"};
	background-image: radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 42%, rgba(0, 0, 0, ${vig}) 100%);
}
/* ── 宿主覆盖 (8.0.5 最小清单): 只中和"挡住壁纸的宿主自绘不透明底", 不改宿主代码、不碰内容/交互 ──
   判据: W10e 逐页实测 + 8.0.4 VM 宿主普查 (自身 background alpha=1 且覆盖 ≥3% 视口)。
   风险: DSH 升级若换哈希类名, 精确类名失效 ⇒ 该块恢复宿主底色 (不会盖住内容/不挡点击, 降级安全);
   语义后缀 ([class*="_sidebarCol"]/_quietBars/_pageBar/_composerSeat/section[class*="_page"]) 可作为下一版哈希的兜底。
   :root:root 只为抬特异性压过宿主 .a.b 复合选择器的 !important, 不改变作用面。 */
:root:root .pI_x6G_frame,
:root:root [class$="_frame"],
:root:root [data-bgimg-frame] { background-color: transparent !important; } /* 应用画布 (整页不透明底) */
:root:root .pI_x6G_sidebarCol,
:root:root [class*="_sidebarCol"] { background-color: ${sideOp > 0 ? sidePaint : "transparent"} !important;${panelFrost > 0 ? `
	backdrop-filter: blur(${panelFrost}px) saturate(1.06);
	-webkit-backdrop-filter: blur(${panelFrost}px) saturate(1.06);` : ""} } /* 面板自己的背景: 底色浓度 + 自己的 backdrop 模糊 (同一元素属性, 不借伴随层、不随开合更新); 手机抽屉滑出时后面内容化开, 壁纸感仍可见 */
/* ── 8.1.4-win 侧栏列 backdrop-filter 叠加修复 (Windows 桌面壳; 交接 2026-12-10) ──
   依据: 宿主 ui-sidebar 在 data-windows-titlebar 分支把折叠/展开按钮与折叠态「新会话」做成
   position:fixed, 靠视口定位; 侧栏列一旦带 backdrop-filter 即成为 fixed 后代的 containing block,
   两者改为相对列定位, 再被列自身 overflow:hidden 裁切。
   失效表现: 折叠(列宽 0)时按钮整颗消失、侧栏无法呼出; 展开态按钮下移 40px 落进内容区。
   修法: Windows 壳内取消列上的 backdrop-filter (壁纸层已有同值磨砂, 观感差异可忽略);
   双门控: data-windows-titlebar (宿主 preload 打在 html) + data-platform=win32, Web 两个属性都没有。
   双写: 精确 .mP3x-q_sidebarCol (本宿主 0.2.2-rc.5) + 语义 [class*="_sidebarCol"]。 */
:root:root[data-windows-titlebar][data-platform] .mP3x-q_sidebarCol,
:root:root[data-windows-titlebar][data-platform] [class*="_sidebarCol"] {
	backdrop-filter: none !important;
	-webkit-backdrop-filter: none !important;
}
:root:root .hHd-Xa_root,
:root:root [class*="_quietBars"],
:root:root [class*="Hd-Xa_root"] { background-color: transparent !important; } /* 左侧栏内层容器: 保持透明, 底色只由外层画 (否则两层半透明叠加会变暗) */
/* ── 8.1.4-win 侧栏内层根节点常驻透明 (Windows 桌面壳) ──
   依据: 上面用 [class*="_quietBars"] 命中根节点, 但 quietBars 是宿主「指针不在侧栏内 + 2s 宽限」
   的临时类 (SidebarRoot onPointerEnter/onPointerLeave); 指针一进侧栏类即摘除, 根节点回填
   --dsw-specific-sidebar-fill 不透明底色。
   失效表现: 鼠标移到左侧栏, 壁纸被宿主原底色盖住; 移出约 2s 后才恢复。
   双写: 精确 .wtg9ga_root (本宿主 0.2.2-rc.5) + 语义 :has(> [class*="_logoRow"])。 */
:root:root[data-windows-titlebar][data-platform] .wtg9ga_root { background-color: transparent !important; }
@supports selector(:has(*)) {
	:root:root[data-windows-titlebar][data-platform] [class*="_sidebarCol"] [class*="_root"]:has(> [class*="_logoRow"]) { background-color: transparent !important; }
}

/* 8.0.6 侧栏底部横带 (用户报「更多」上方白带): 宿主会话列表底部的 [class*="_fade"] 用
   linear-gradient(透明 → 不透明主题底色 rgb(27,27,28) / 浅色 #f7f7f8) 做渐隐, 8.0.5 把侧栏底色清成透明后
   它变成一条突兀的实色横带 (浅色主题即白带)。在侧栏内取消该渐变 (行裁剪交给列表自身), 其余位置的 fade 不动。 */
:root:root .pI_x6G_sidebarCol [class*="_fade"],
:root:root .hHd-Xa_root [class*="_fade"],
:root:root [class*="_sidebarCol"] [class*="_fade"] { background: none !important; }
/* 8.1.6 侧栏底部渐隐换代 (Windows/macOS/Linux 桌面壳与 Web 同缺陷): 宿主 0.2.2-rc.5 起侧栏底部渐隐类由 _fade 改名 scrollFade,
   上面 8.0.6 的 [class*="_fade"] 失配, 渐变仍按 sidebar-fill 画成账号行上方一条深色横带 (浅色主题为浅色横带)。
   只在侧栏内取消该渐隐, 不动其他位置的 fade; 精确 .wtg9ga_scrollFade 与语义 [class*="scrollFade"] 双写; 无平台门控, 三端同修。 */
:root:root .pI_x6G_sidebarCol .wtg9ga_scrollFade,
:root:root .pI_x6G_sidebarCol [class*="scrollFade"],
:root:root .hHd-Xa_root .wtg9ga_scrollFade,
:root:root .hHd-Xa_root [class*="scrollFade"],
:root:root [class*="_sidebarCol"] .wtg9ga_scrollFade,
:root:root [class*="_sidebarCol"] [class*="scrollFade"] { background: none !important; }
:root:root .wSkVaW_root,
:root:root .EvIC1a_root { background-color: transparent !important; } /* 聊天主面板根 */
:root:root .wSkVaW_composerSeat,
:root:root [class*="_composerSeat"] { background: none !important; } /* 聊天输入区底部渐变(横带来源) */
:root:root .X_2TxG_pageBar::before,
:root:root [class*="_pageBar"]::before { background-color: transparent !important; } /* 插件页 sticky 页栏黑带 */
:root:root .t-XoWW_page,
:root:root section[class*="_page"] { background-color: transparent !important; } /* 官方页面根 (自动化任务等) */
:root:root .nt-group { background-color: transparent !important; } /* 通知页表格组黑块 */
/* 8.0.16 DSH 桌面壳 (macOS/Windows/Linux 桌面版): 宿主 ui-layout 在桌面分支给中栏与右栏画
   不透明主题底色 (为 macOS 毛玻璃侧栏/Windows 标题栏设计), 它绘制在 body 负 z-index 壁纸层之上,
   于是桌面版右侧整片无壁纸 (Web 端无 data-platform 属性, 不受影响)。只在带 data-platform 的
   桌面壳内清掉; 类名哈希随宿主版本变, 精确名与语义后缀双写 (先例: 其余宿主覆盖同策略)。
   桌面版右下角介绍 / 左侧栏不受影响; 右栏内容面板自绘底色仍在, 仅列容器透明。 */
:root:root[data-platform] .pI_x6G_centerCol,
:root:root[data-platform] [class*="_centerCol"],
:root:root[data-platform] .pI_x6G_rightbarCol,
:root:root[data-platform] [class*="_rightbarCol"] { background: none !important; }

/* 8.1.1 macOS 桌面壳: 会话页根节点 (kiGsTW_root) 自绘不透明主题底色, 盖住 body 负 z 壁纸层;
   8.0.16 只清了中栏/右栏列容器, 没有清会话页自己的 root ⇒ 对话页仍是一片纯色。
   精确类名 + 语义兜底 (:has 会话输入区 _composerSeat) 双写; 仅 data-platform 桌面壳生效。 */
:root:root[data-platform] .kiGsTW_root,
:root:root[data-platform] [class*="kiGsTW_root"] { background: none !important; }
@supports selector(:has(*)) {
	:root:root[data-platform] [class*="_root"]:has([class*="_composerSeat"]) { background: none !important; }
}
/* ── 8.1.4-win 会话页根节点换代补名 (Windows 桌面壳) ──
   依据: 宿主本版会话页根为 .an3WzG_root (background: var(--dsw-alias-bg-base) 不透明);
   8.1.1 的精确类 .kiGsTW_root 已随宿主换代失效, 现仅靠 :has(_composerSeat) 语义兜底命中。
   失效表现: 输入区未挂载的瞬间 (会话冷启动/历史载入) 兜底不命中, 根节点回填宿主底色,
   正文背景(壁纸)偶发缺失; 本次真机未稳定复现, 按类名换代风险补齐, 仍限 Windows 壳。
   (语义兜底沿用上方 @supports 内 :has(_composerSeat) 规则, 此处只补精确类。) */
:root:root[data-windows-titlebar][data-platform] .an3WzG_root { background: none !important; }
/* ── 右下角壁纸介绍 (手机隐藏; 可变宽度; 纯展示不拦截鼠标; 定位由 JS layoutCredit 三态控制:
   gutter=输入栏右侧空位(正文完整显示) / above=输入框上方+消息区预留空间 / corner=右下角) ── */
.bgImg_credit {
	position: fixed;
	right: 14px;
	bottom: var(--bgImgCreditBottom, 10px);
	z-index: 50;
	width: fit-content; /* 可变宽度: 盒子只占内容需要的宽度, 受 max-width 限制 */
	max-width: min(46vw, 460px);
	font-size: 14px;
	line-height: 22px;
	text-align: right;
	color: color-mix(in srgb, var(--dsw-alias-label-primary) 92%, transparent);
	text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
	pointer-events: none; /* 纯展示: 不拦截滚动条/点击 (无交互) */
	user-select: none;
}
/* 标题行 (copyright): 醒目标签条 */
.bgImg_creditTitle {
	display: inline-block;
	background: rgba(10, 14, 24, 0.55);
	border: 1px solid rgba(255, 255, 255, 0.18);
	border-radius: 8px;
	padding: 3px 10px;
	font-size: 15px;
	font-weight: 700;
	line-height: 22px;
	color: #ffffff;
	text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
	margin-bottom: 6px;
}
.bgImg_creditBody {
	text-align: left;
	opacity: 0.95;
	max-height: 38vh;
	overflow-y: auto;
}
.bgImg_credit:hover { opacity: 0.9; }
@media (max-width: 768px) {
	.bgImg_credit { display: none !important; }
}
/* ── 路线 B 设置面 owner 例外 (P3): 内核 98 条在独立标签 dsh-bgimg-kernel-css, 这里只放内核无法表达的差异 ──
   每条都带 .cfg-card[data-cfg-root="@ericality/dsh-bg-image"] 前缀提高特异性, 防多包内核顺序互相覆盖。
   · 滑块 = 原生 range (内核无此基元): 统一 32 高 + 强调色
   · 颜色选择器 = 原生 color 固有外观
   · 本机图片 chip / fileThumb = 图片预览 (动态尺寸与缩略图)
   · 图片列表缩略图网格 = 图片尺寸/裁剪例外
   · 行选中态 / 路径省略 / 行内操作行 = 列表领域状态 */
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_range {
	width: 100%; height: 32px; accent-color: var(--pp-accent, var(--dsw-alias-state-business-primary)); cursor: pointer;
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_color {
	width: 46px; height: 30px; padding: 0; flex: none; cursor: pointer;
	border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent;
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_wide { width: 100%; flex: 1 1 auto; min-width: 0; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowline { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 auto; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowline > .cfg-input,
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowline > .cfg-select { flex: 1 1 auto; width: auto; min-width: 0; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowline > .cfg-btn,
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowline > .cfg-btn-sm { flex: none; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_actions { flex-wrap: wrap; justify-content: flex-start; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_psrow { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_ps { flex: 0 0 76px; width: 76px; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_fileInput { display: none; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_fileChip {
	display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 6px 0 4px;
	border: 1px solid var(--pp-line-accent-soft); border-radius: 8px;
	background: color-mix(in srgb, var(--dsw-alias-bg-layer-3) var(--pp-sf-solid, 84%), transparent); min-width: 0; max-width: 100%;
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_fileThumb {
	width: 24px; height: 24px; border-radius: 6px; flex: none;
	border: 1px solid var(--dsw-alias-border-l2);
	/* 图片预览占位缩略图 (未选图/内嵌图时显示), 保留 8.1.0 原观感 */
	background: linear-gradient(140deg, #2f6d5f, #79c7a8 55%, #f0c674);
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_fileName { font-size: 12px; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_fileSize { font-size: 11px; color: var(--pp-text-tertiary); font-variant-numeric: tabular-nums; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_grid {
	display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px;
	max-height: 360px; overflow-y: auto; padding: 2px; box-sizing: border-box;
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_tile {
	position: relative; aspect-ratio: 16 / 10; overflow: hidden; cursor: pointer;
	border-radius: 10px; border: 2px solid transparent;
	background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) var(--pp-sf-list, 50%), transparent);
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_tile[data-sel="1"] { border-color: var(--pp-accent, var(--dsw-alias-state-business-primary)); }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_tileImg { display: block; width: 100%; height: 100%; object-fit: cover; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_badges { position: absolute; left: 4px; top: 4px; display: flex; gap: 3px; pointer-events: none; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rows { max-height: 360px; overflow-y: auto; }
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_rowpath {
	font-family: var(--ds-font-family-code, ui-monospace, monospace);
	overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .cfg-row[data-sel="1"] { box-shadow: inset 0 0 0 1px var(--pp-accent, var(--dsw-alias-state-business-primary)); }
@media (max-width: 640px) {
	.cfg-card[data-cfg-root="@ericality/dsh-bg-image"] .bgImg_grid { grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); }
}

/* 调试角标: 右下角显示当前壁纸目录/文件名 (folder 模式 + 调试模式) */
.bgImg_credit[data-debug="1"] .bgImg_creditTitle { background: rgba(180, 30, 40, .72); }
`;
		}

		// ═══════════════════════════════════════════════════════════════════
		//  设置面统一内核 (P3 路线 B; 单一源 shared/ui/settings.css)
		//  · 静态内核单独注入 (独立 style id), 不并入 buildRestCss 动态模板 (那份随设置值重写, 不能混入内核);
		//  · 标记段内文本由 scripts/sync-ui-kernel.mjs 写入, 禁手改; 本包未登记 migrated.settings (预备段);
		//  · owner 差异 (滑块/颜色选择器/图片预览/缩略图等) 仍在 buildRestCss 动态模板内, 每条带
		//    .cfg-card[data-cfg-root="@ericality/dsh-bg-image"] 前缀, 防多包内核顺序覆盖。
		// ═══════════════════════════════════════════════════════════════════
		var SETTINGS_KERNEL_CSS = [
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
			"/* @ui-kernel:settings:end */"
		].join("");
		function injectSettingsKernelCss() {
			try {
				if (typeof document === "undefined") return;
				if (document.getElementById("dsh-bgimg-kernel-css")) return;
				var st = document.createElement("style");
				st.id = "dsh-bgimg-kernel-css";
				st.textContent = SETTINGS_KERNEL_CSS;
				(document.head || document.documentElement).appendChild(st);
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		// ═══════════════════════════════════════════════════════════════════
		//  通道面双路 (2026-11-22): DSH 0.2.2 起插件自有 RPC 迁到 /api/<通道>/<端点>,
		//  旧通道 <通道>/<端点> 恒回 405 (见 docs/DSH内部机制速查.md "0.2.2 客户端 RPC 面")。
		//  这里先打官方新面, 失败回落旧通道, 并按通道缓存命中模式;
		//  同时写 window.__DSH_CHANNEL_FACE__ (与 quick-insert/taskqueue 同一诊断锚)。
		// ═══════════════════════════════════════════════════════════════════
		/** 通道 → 命中面 ("api" | "legacy") 的进程内缓存 */
		const FACE_MODE = {};
		function faceRpc(rpc, chName, endpoint, payload) {
			const callApi = () => rpc.call("/api", chName + "/" + endpoint, payload || {});
			const callLegacy = () => rpc.call("/" + chName, endpoint, payload || {});
			const mark = (mode) => {
				FACE_MODE[chName] = mode;
				try {
					window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { [chName]: mode });
				} catch { /* 诊断锚失败不影响调用 */ }
			};
			const cached = FACE_MODE[chName];
			if (cached === "api") return Promise.resolve(callApi());
			if (cached === "legacy") return Promise.resolve(callLegacy());
			return Promise.resolve()
				.then(callApi)
				.then((r) => { mark("api"); return r; }, () => { mark("legacy"); return callLegacy(); });
		}

		// ═══════════════════════════════════════════════════════════════════
		//  壁纸源 (服务端) 配置控制器: dsh-bing-wallpaper /bing-wallpaper-cfg RPC
		// ═══════════════════════════════════════════════════════════════════
		/** 封装 /bing-wallpaper-cfg RPC (get/set/reset) + snapshot store。
		 *  cfg: 当前生效配置 (默认←patch配置←状态文件合并); overrides: 状态文件里的覆盖项。 */
		function createWallpaperCfg(connection) {
			const store = createSnapshotStore({ status: "loading", degradeReason: "", loaded: false, cfg: null, overrides: null, error: "" });
			/** 最近一次成功读到的配置/覆盖项: 降级写入时原样保留 (一次失败不清空已渲染的表单)。 */
			let lastCfg = null;
			let lastOverrides = null;
			function call(endpoint, payload) {
				const rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					// 显式降级写入 (状态面): degradeReason = 机器可读失败码; 面板折叠段直接渲染
					store.set({ status: "DEGRADED", degradeReason: "unavailable", loaded: true, cfg: lastCfg, overrides: lastOverrides, error: "connection 服务不可用" });
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "bing-wallpaper", endpoint, payload).then((result) => {
					if (result && typeof result === "object") return result;
					store.set({ status: "DEGRADED", degradeReason: "bad-response", loaded: true, cfg: lastCfg, overrides: lastOverrides, error: "响应格式异常" });
					return { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch((err) => {
					store.set({ status: "DEGRADED", degradeReason: "transport", loaded: true, cfg: lastCfg, overrides: lastOverrides, error: String((err && err.message) || err) });
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			function publish(res) {
				lastCfg = (res.value && res.value.current) || null;
				lastOverrides = (res.value && res.value.overrides) || null;
				store.set({
					status: "ready",
					degradeReason: "",
					loaded: true,
					cfg: lastCfg,
					overrides: lastOverrides,
					error: ""
				});
			}
			function refresh() {
				call("get", {}).then((res) => {
					if (res.ok) publish(res);
					// 保留 call() 写入的降级面 (status/degradeReason), 并带回机器可读码; cfg 沿用上次成功值
					else store.set({ status: "DEGRADED", degradeReason: (res.error && res.error.code) || "unknown", loaded: true, cfg: lastCfg, overrides: lastOverrides, error: (res.error && res.error.message) || "读取失败" });
				});
			}
			refresh();
			return {
				store,
				refresh,
				save: (patch) => call("set", { patch }).then((res) => { if (res.ok) publish(res); return res; }),
				reset: () => call("reset", {}).then((res) => { if (res.ok) publish(res); return res; })
			};
		}

		// ═══════════════════════════════════════════════════════════════════
		//  图片列表控制器 (v7.0.0): /api/wallpaper-lists RPC (get/set)
		//  · 真值在服务端 $DSH_HOME/wallpaper-lists.json (所有浏览器统一)
		//  · set 传整份列表 (服务端清洗 + 落盘 + 清随机缓存); 失败只上屏降级提示, 不改本地
		// ═══════════════════════════════════════════════════════════════════
		/** 空列表结构 (与服务端 sanitizeLists 对齐) */
		function emptyLists() {
			return { version: 1, blacklist: [], likes: [], lists: [] };
		}
		function createListsStore(connection) {
			const store = createSnapshotStore({ status: "loading", lists: emptyLists(), error: "" });
			let last = emptyLists();
			function publish(res) {
				const v = res && res.value && res.value.lists;
				last = v && typeof v === "object" ? v : last;
				store.set({ status: "ready", lists: last, error: "" });
			}
			function call(endpoint, payload) {
				const rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					store.set({ status: "DEGRADED", lists: last, error: "connection 服务不可用" });
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "wallpaper-lists", endpoint, payload || {})
					.then((r) => (r && typeof r === "object" ? r : { ok: false, error: { code: "bad-response", message: "响应格式异常" } }))
					.catch((e) => ({ ok: false, error: { code: "transport", message: String((e && e.message) || e) } }));
			}
			function refresh() {
				return call("get", {}).then((res) => {
					if (res.ok) publish(res);
					else store.set({ status: "DEGRADED", lists: last, error: (res.error && res.error.message) || "读取失败" });
					return res;
				});
			}
			refresh();
			return {
				store,
				refresh,
				/** 删除磁盘上的图片 (v7.6.0) + 服务端顺带从所有列表剔除 */
				remove: (p) => call("delete", { path: p }).then((res) => {
					if (res.ok) publish(res);
					else store.set({ status: "DEGRADED", lists: last, error: (res.error && res.error.message) || "删除失败" });
					return res;
				}),
				save: (lists) => call("set", { lists }).then((res) => {
					if (res.ok) publish(res);
					else store.set({ status: "DEGRADED", lists: last, error: (res.error && res.error.message) || "保存失败" });
					return res;
				})
			};
		}

		// ═══════════════════════════════════════════════════════════════════
		//  设置卡组件
		// ═══════════════════════════════════════════════════════════════════
		/**
		 * 「高级」区: 壁纸源 (服务端) 参数 —— lanBase/wanBase/每日刷新时间/抓取超时/扩展名/递归。
		 * P3 路线 B: 字段改 cfg-field/cfg-input/cfg-switch, 动作条 cfg-actions (保存主按钮 cfg-btn-primary);
		 * RPC 与保存/重置逻辑不变。8.1.0: 壁纸库目录 (baseDir) 在「来源」区, 这里不再重复。
		 * props：t、useWallpaperCfg（store）、saveWallpaperCfg/resetWallpaperCfg（操作）。
		 */
		function WallpaperServerSection(props) {
			const { t, useWallpaperCfg, saveWallpaperCfg, resetWallpaperCfg } = props;
			const cfgState = useWallpaperCfg((s) => s);
			const [draft, setDraft] = react.useState(null); // null = 未编辑 (跟随 store)
			const [flash, setFlash] = react.useState(false);
			const [err, setErr] = react.useState("");
			react.useEffect(() => {
				if (draft === null && cfgState.loaded && cfgState.cfg) {
					setDraft({
						lanBase: cfgState.cfg.lanBase ?? "",
						wanBase: cfgState.cfg.wanBase ?? "",
						dailyRefreshTime: cfgState.cfg.dailyRefreshTime ?? "00:10",
						fetchTimeoutMs: cfgState.cfg.fetchTimeoutMs ?? 60000,
						allowedExts: Array.isArray(cfgState.cfg.allowedExts) ? cfgState.cfg.allowedExts.join(",") : ".jpg,.jpeg,.png,.webp,.gif",
						recursive: cfgState.cfg.recursive !== false
					});
				}
			}, [cfgState.loaded, cfgState.cfg, draft]);
			const set = (k, v) => setDraft((d) => (d ? Object.assign({}, d, { [k]: v }) : d));
			const done = (res) => {
				if (res && res.ok) { setDraft(null); setFlash(true); setErr(""); setTimeout(() => setFlash(false), 1500); }
				else setErr((res && res.error && res.error.message) || t("srv.saveFail"));
			};
			const save = () => {
				if (!draft) return;
				// 只更新本页字段 (patch 合并语义: 缺省字段保留现状; baseDir 归「来源」页, 这里不发)
				const patch = {
					lanBase: String(draft.lanBase || "").trim(),
					wanBase: String(draft.wanBase || "").trim(),
					dailyRefreshTime: String(draft.dailyRefreshTime || "").trim(),
					fetchTimeoutMs: Number(draft.fetchTimeoutMs) || 60000,
					allowedExts: String(draft.allowedExts || "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean),
					recursive: draft.recursive !== false
				};
				saveWallpaperCfg(patch).then(done);
			};
			const h = react.createElement;
			/** 一行 cfg-field: cfg-head[标签 + 控件] + 可选 cfg-hint (统一设置面内核基元)。 */
			const field = (label, inner, key, hint) => h("div", { className: "cfg-field", key, "data-cfg-field": key }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, label),
					inner
				]),
				hint ? h("p", { className: "cfg-hint", key: "h" }, hint) : null
			]);
			/** 布尔项: role=switch 的 cfg-switch (内核禁用原生 checkbox)。 */
			const switchField = (label, on, onToggle, key) => h("div", { className: "cfg-field", key, "data-cfg-field": key }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, label),
					h("button", {
						key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false",
						"aria-label": label, className: "cfg-switch", "data-cfg-switch": key, onClick: onToggle
					})
				])
			]);
			if (cfgState.status === "loading") {
				return h("div", { className: "cfg-fields" }, h("p", { className: "cfg-empty", key: "l" }, t("srv.loading")));
			}
			if ((cfgState.status === "error" || cfgState.status === "DEGRADED") && !cfgState.cfg) {
				return h("div", { className: "cfg-fields" }, [
					h("p", { className: "cfg-status", key: "e", "data-tone": "error" }, t("srv.loadFail") + (cfgState.error ? `: ${cfgState.error}` : "")),
					cfgState.degradeReason ? h("p", { className: "cfg-status", key: "d", "data-tone": "warn" }, `${t("srv.degrade")} (${cfgState.degradeReason})`) : null
				]);
			}
			return h(react.Fragment, null, [
				h("div", { className: "cfg-fields", key: "fs" }, [
					field(t("srv.lanBase"), h("input", {
						key: "i", className: "cfg-input bgImg_wide", type: "text", value: draft ? draft.lanBase : "",
						placeholder: t("srv.emptyMeansDisabled"), "aria-label": t("srv.lanBase"),
						onChange: (e) => set("lanBase", e.target.value)
					}), "lan", t("srv.emptyMeansDisabled")),
					field(t("srv.wanBase"), h("input", {
						key: "i", className: "cfg-input bgImg_wide", type: "text", value: draft ? draft.wanBase : "",
						"aria-label": t("srv.wanBase"), onChange: (e) => set("wanBase", e.target.value)
					}), "wan"),
					field(t("srv.dailyRefreshTime"), h("input", {
						key: "i", className: "cfg-input", type: "text", value: draft ? draft.dailyRefreshTime : "",
						"aria-label": t("srv.dailyRefreshTime"), onChange: (e) => set("dailyRefreshTime", e.target.value)
					}), "daily"),
					field(t("srv.fetchTimeoutMs"), h("input", {
						key: "i", className: "cfg-input", type: "number", min: 1000, value: draft ? draft.fetchTimeoutMs : "",
						"aria-label": t("srv.fetchTimeoutMs"), onChange: (e) => set("fetchTimeoutMs", e.target.value)
					}), "timeout"),
					field(t("srv.allowedExts"), h("input", {
						key: "i", className: "cfg-input bgImg_wide", type: "text", value: draft ? draft.allowedExts : "",
						"aria-label": t("srv.allowedExts"), onChange: (e) => set("allowedExts", e.target.value)
					}), "exts"),
					switchField(t("srv.recursive"), !!(draft && draft.recursive), () => set("recursive", !(draft && draft.recursive)), "recursive")
				]),
				cfgState.degradeReason
					? h("p", { className: "cfg-status", key: "deg", "data-tone": "warn" }, `${t("srv.degrade")} (${cfgState.degradeReason})` + (cfgState.error ? `: ${cfgState.error}` : ""))
					: null,
				err ? h("p", { className: "cfg-status", key: "err", "data-tone": "error" }, err) : null,
				h("div", { className: "cfg-actions", key: "acts" }, [
					h("span", { className: "cfg-status", key: "st", "data-tone": flash ? "ok" : "muted" }, flash ? t("srv.saved") : t("srv.summary")),
					h("button", { key: "reset", type: "button", className: "cfg-btn", "data-cfg-reset": "server", onClick: () => resetWallpaperCfg().then(done) }, t("srv.reset")),
					h("button", { key: "save", type: "button", className: "cfg-btn cfg-btn-primary", "data-cfg-save": "server", onClick: save }, t("srv.save"))
				])
			]);
		}

		/**
		 * 「图片列表」区 (v7.0.0; P3 路线 B 改为 cfg-section 常驻展开): 全部图片 / 黑名单 / 收藏夹 / 自定义列表。
		 * · 筛选 Tab 改 cfg-select; 两种视图仍可切换: 缩略图网格 (grid, 图片尺寸例外) 与文字清单 (rows, 默认);
		 * · 点击行/瓦片选中 (可多选); 工具栏按当前筛选给批量动作; 行内操作 = 预览 / 删除文件 (cfg-btn-icon);
		 * · 自定义列表可新建与删除; 保留预览/删除/加入/新建列表/删除列表全部逻辑与原函数。
		 * props: t、useLists (store)、saveLists、refreshCurrent、listPath (当前文件夹路径, 决定「全部图片」清单)。
		 */
		function WallpaperListsSection(props) {
			const { t, useLists, saveLists, refreshCurrent, listPath, usePreview, setPreview, clearPreview } = props;
			const previewUrl = usePreview ? usePreview((x) => x.url) : null;
			const listsState = useLists((s) => s);
			const lists = listsState.lists || emptyLists();
			const custom = lists.lists || [];
			const lSet = new Set(lists.blacklist || []);
			const kSet = new Set(lists.likes || []);
			const [tab, setTab] = react.useState(LIST_ALL);
			const [view, setView] = react.useState("text");
			const [sel, setSel] = react.useState([]);
			const [all, setAll] = react.useState(null);
			const [loadErr, setLoadErr] = react.useState("");
			const [err, setErr] = react.useState("");
			const [pageSize, setPageSize] = react.useState(loadPageSize);
			const [page, setPage] = react.useState(0);
			const [nameDraft, setNameDraft] = react.useState("");
			const [target, setTarget] = react.useState("");
			const [busy, setBusy] = react.useState(false);
			const selSet = new Set(sel);
			let sizeOf = new Map();
			for (const it of all || []) sizeOf.set(it.p, it.s);

			/**
			 * 拉图片清单: 只在折叠段展开时拉, 且跟随当前"文件夹路径" (总列表 = 当前默认随机的图)。
			 * 1487 张 ≈ 180 KB, 一次拉全量后本地筛选/分页。
			 */
			react.useEffect(() => {
				let alive = true;
				setLoadErr("");
				setAll(null); // 换目录先清空, 免得旧目录的图串台
				const q = "api/wallpaper/list?path=" + encodeURIComponent(listPath || "");
				fetch(q, { cache: "no-store" })
					.then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
					.then((d) => {
						if (!alive) return;
						if (d && d.ok && Array.isArray(d.items)) setAll(d.items);
						else setLoadErr((d && d.error) || t("lists.loadFail"));
					})
					.catch((e) => { if (alive) setLoadErr(t("lists.loadFail") + " (" + String((e && e.message) || e) + ")"); });
				return () => { alive = false; };
			}, [listPath]);

			/** 统一保存: 写服务端整份列表 → 成功清空选择, 失败上屏 (不静默) */
			const commit = (next) => {
				setBusy(true);
				saveLists(next)
					.then((r) => {
						setBusy(false);
						if (r && r.ok) { setErr(""); setSel([]); }
						else setErr((r && r.error && r.error.message) || t("lists.saveFail"));
					})
					.catch(() => { setBusy(false); setErr(t("lists.saveFail")); });
			};
			const uniq = (arr) => Array.from(new Set(arr));
			const addPaths = (base, add) => uniq((base || []).concat(add));
			const dropSel = (base) => (base || []).filter((p) => !selSet.has(p));
			const withList = (id, items) => (custom).map((l) => (l.id === id ? Object.assign({}, l, { items }) : l));
			const activeList = tab.indexOf(LIST_PREFIX) === 0 ? custom.find((l) => l.id === tab.slice(LIST_PREFIX.length)) : null;

			/** 当前页签下要展示的图 (数组 [{p,s}]) */
			/** 去重 (v7.4.1): 老数据若混进重复路径, 渲染时也只出现一次; 写入侧另有 Set 去重 */
			const dedupe = (arr) => {
				const seen = new Set();
				return (Array.isArray(arr) ? arr : []).filter((p) => {
					if (seen.has(p)) return false;
					seen.add(p);
					return true;
				});
			};
			let items = [];
			if (all) {
				if (tab === LIST_ALL) items = all.filter((it) => !lSet.has(it.p));
				else if (tab === LIST_BLACK) items = dedupe(lists.blacklist).map((p) => ({ p, s: sizeOf.get(p) || 0 }));
				else if (tab === LIST_LIKES) items = dedupe(lists.likes).map((p) => ({ p, s: sizeOf.get(p) || 0 }));
				else if (activeList) items = dedupe(activeList.items).map((p) => ({ p, s: sizeOf.get(p) || 0 }));
			}
			const total = items.length;
			const totalPages = Math.max(1, Math.ceil(total / pageSize));
			const curPage = Math.max(0, Math.min(page, totalPages - 1));
			const shown = items.slice(curPage * pageSize, curPage * pageSize + pageSize);

			const toggle = (p) => setSel((prev) => (prev.indexOf(p) >= 0 ? prev.filter((x) => x !== p) : prev.concat([p])));
			const fmtSize = (s) => {
				if (!s) return "";
				if (s >= 1048576) return (s / 1048576).toFixed(1) + " MB";
				return Math.max(1, Math.round(s / 1024)) + " KB";
			};
			/** 删除选中图片 (v7.6.0): **从硬盘移除** + 从所有列表剔除, 二次确认后执行 */
			const removeFiles = () => {
				const targets = sel.slice();
				if (!targets.length) return;
				const ok = typeof window === "undefined" || !window.confirm
					? true
					: window.confirm(t("lists.deleteFilesConfirm").replace("{n}", String(targets.length)) + "\n\n" + targets.slice(0, 5).join("\n") + (targets.length > 5 ? "\n…" : ""));
				if (!ok) return;
				setBusy(true);
				setErr("");
				(async () => {
					const failed = [];
					for (const p of targets) {
						const r = await (saveLists && props.deleteImage ? props.deleteImage(p) : Promise.resolve({ ok: false }));
						if (!r || !r.ok) failed.push(p);
					}
					setBusy(false);
					if (failed.length) setErr(t("lists.deleteFilesFail").replace("{n}", String(failed.length)));
					// 本地剔除已删的 (不用整表重拉)
					const gone = new Set(targets.filter((p) => failed.indexOf(p) < 0));
					if (gone.size && typeof setAll === "function") {
						setAll((prev) => (prev ? prev.filter((it) => !gone.has(it.p)) : prev));
					}
					if (previewUrl && gone.size) { try { clearPreview && clearPreview(); } catch { /* ignore */ } }
					setSel((prev) => prev.filter((p) => !gone.has(p)));
				})();
			};
			const newList = () => {
				const nm = nameDraft.trim();
				if (!nm) return;
				const id = "l" + Date.now().toString(36);
				commit(Object.assign({}, lists, { lists: custom.concat([{ id, name: nm.slice(0, 40), items: [] }]) }));
				setNameDraft("");
				setTab(LIST_PREFIX + id);
			};

			const h = react.createElement;
			/** 列表按钮: 次要 cfg-btn-sm; danger 走 cfg-btn-danger。 */
			const btn = (key, label, onClick, disabled, danger) => h("button", {
				key, type: "button", className: "cfg-btn cfg-btn-sm" + (danger ? " cfg-btn-danger" : ""),
				onClick, disabled: !!disabled
			}, label);
			const stop = (e) => { if (e && typeof e.stopPropagation === "function") e.stopPropagation(); };
			const tabs = [
				[LIST_ALL, t("lists.tabAll")],
				[LIST_BLACK, t("lists.tabBlack")],
				[LIST_LIKES, t("lists.tabLikes")]
			].concat(custom.map((l) => [LIST_PREFIX + l.id, l.name]));
			/** 行内徽标: 黑名单/收藏/自定义列表数 (内核 cfg-badge)。 */
			const badgeEls = (p) => {
				const out = [];
				if (lSet.has(p)) out.push(h("span", { className: "cfg-badge", "data-tone": "error", key: "b" }, t("lists.badgeBlack")));
				if (kSet.has(p)) out.push(h("span", { className: "cfg-badge", "data-tone": "accent", key: "k" }, t("lists.badgeLike")));
				const n = custom.reduce((acc, l) => acc + ((l.items || []).indexOf(p) >= 0 ? 1 : 0), 0);
				if (n) out.push(h("span", { className: "cfg-badge", "data-tone": "neutral", key: "l" }, "L" + n));
				return out;
			};
			/** 行内删除单个图片文件 (原只能批量删; 路线 B 行内操作 cfg-btn-icon)。 */
			const removeOne = (p) => {
				const ok = typeof window === "undefined" || !window.confirm ? true : window.confirm(t("lists.deleteFilesConfirm").replace("{n}", "1"));
				if (!ok) return;
				setBusy(true);
				setErr("");
				Promise.resolve(props.deleteImage ? props.deleteImage(p) : { ok: false }).then((r) => {
					setBusy(false);
					if (!r || !r.ok) { setErr(t("lists.deleteFilesFail").replace("{n}", "1")); return; }
					if (typeof setAll === "function") setAll((prev) => (prev ? prev.filter((it2) => it2.p !== p) : prev));
					if (previewUrl && clearPreview) { try { clearPreview(); } catch (e) { /* ignore */ } }
					setSel((prev) => prev.filter((x) => x !== p));
				}).catch(() => { setBusy(false); setErr(t("lists.saveFail")); });
			};
			const renderItem = (it) => {
				const on = selSet.has(it.p);
				if (view === "text") {
					return h("div", {
						key: it.p, className: "cfg-row", title: it.p, role: "option",
						"data-sel": on ? "1" : "", "aria-selected": on ? "true" : "false",
						onClick: () => toggle(it.p)
					}, [
						h("div", { key: "m", className: "cfg-row-main" }, [
							h("span", { key: "p", className: "cfg-row-t bgImg_rowpath", title: it.p }, it.p),
							h("span", { key: "d", className: "cfg-row-d" }, [fmtSize(it.s) || "—"].concat(badgeEls(it.p)))
						]),
						setPreview ? h("button", {
							key: "pv", type: "button", className: "cfg-btn-icon",
							title: t("lists.preview"), "aria-label": t("lists.preview"),
							onClick: (e) => {
								stop(e);
								const w = isSmallScreen() ? 1280 : 1920;
								setPreview(`api/wallpaper/thumb?p=${encodeURIComponent(it.p)}&w=${w}`);
							}
						}, "▶") : null,
						props.deleteImage ? h("button", {
							key: "dl", type: "button", className: "cfg-btn-icon", "data-tone": "error",
							title: t("lists.deleteFiles"), "aria-label": t("lists.deleteFiles"),
							onClick: (e) => { stop(e); removeOne(it.p); }
						}, "×") : null
					]);
				}
				return h("div", {
					key: it.p, className: "bgImg_tile", "data-sel": on ? "1" : "", title: it.p,
					role: "option", "aria-selected": on ? "true" : "false",
					onClick: () => toggle(it.p),
					onDoubleClick: setPreview ? () => {
						const w = isSmallScreen() ? 1280 : 1920;
						setPreview(`api/wallpaper/thumb?p=${encodeURIComponent(it.p)}&w=${w}`);
					} : void 0
				}, [
					h("img", {
						key: "i", className: "bgImg_tileImg", alt: "", loading: "lazy", draggable: false,
						src: "api/wallpaper/thumb?p=" + encodeURIComponent(it.p) + "&w=160"
					}),
					h("div", { key: "b", className: "bgImg_badges" }, badgeEls(it.p))
				]);
			};
			// 批量动作 (原 Tab 工具栏 → 同一动作条 cfg-btn-sm; 「加入自定义列表」移到上方字段)
			const actionEls = [];
			if (tab === LIST_ALL) {
				actionEls.push(btn("ab", t("lists.addBlack"), () => commit(Object.assign({}, lists, { blacklist: addPaths(lists.blacklist, sel) })), !sel.length || busy));
				actionEls.push(btn("al", t("lists.addLike"), () => commit(Object.assign({}, lists, { likes: addPaths(lists.likes, sel) })), !sel.length || busy));
			} else if (tab === LIST_BLACK) {
				actionEls.push(btn("rb", t("lists.remove"), () => commit(Object.assign({}, lists, { blacklist: dropSel(lists.blacklist) })), !sel.length || busy));
			} else if (tab === LIST_LIKES) {
				actionEls.push(btn("rl", t("lists.remove"), () => commit(Object.assign({}, lists, { likes: dropSel(lists.likes) })), !sel.length || busy));
			} else if (activeList) {
				actionEls.push(btn("rl2", t("lists.remove"), () => commit(Object.assign({}, lists, { lists: withList(activeList.id, dropSel(activeList.items)) })), !sel.length || busy));
				actionEls.push(btn("dl", t("lists.deleteList"), () => {
					if (typeof window !== "undefined" && window.confirm && !window.confirm(t("lists.deleteConfirm"))) return;
					commit(Object.assign({}, lists, { lists: custom.filter((l) => l.id !== activeList.id) }));
					setTab(LIST_ALL);
				}, busy, true));
			}
			actionEls.push(btn("sa", t("lists.selectPage"), () => setSel(shown.map((it) => it.p)), !shown.length));
			actionEls.push(btn("cl", t("lists.clearSel"), () => setSel([]), !sel.length));
			if (setPreview && sel.length) {
				actionEls.push(btn("pv", t("lists.preview"), () => {
					const p = sel[0];
					const w = isSmallScreen() ? 1280 : 1920;
					setPreview(`api/wallpaper/thumb?p=${encodeURIComponent(p)}&w=${w}`);
				}));
			}
			if (props.deleteImage && sel.length) actionEls.push(btn("dlf", t("lists.deleteFiles"), removeFiles, false, true));
			const filterField = h("div", { className: "cfg-field", key: "filter", "data-cfg-field": "filter" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("lists.filter")),
					h("select", {
						key: "s", className: "cfg-select", value: tab, "aria-label": t("lists.filter"),
						onChange: (e) => { setTab(e.target.value); setSel([]); setPage(0); }
					}, tabs.map(([k, label]) => h("option", { value: k, key: k }, label)))
				])
			]);
			const newListField = h("div", { className: "cfg-field", key: "new", "data-cfg-field": "newList" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("lists.create")),
					h("div", { className: "bgImg_rowline", key: "line" }, [
						h("input", {
							key: "n", className: "cfg-input", type: "text", value: nameDraft,
							placeholder: t("lists.namePlaceholder"), "aria-label": t("lists.namePlaceholder"),
							onChange: (e) => setNameDraft(e.target.value),
							onKeyDown: (e) => { if (e.key === "Enter") newList(); }
						}),
						h("button", {
								key: "c", type: "button", className: "cfg-btn cfg-btn-sm",
								"aria-label": t("lists.create"), title: t("lists.create"),
								onClick: newList, disabled: !nameDraft.trim()
							}, "＋")
					])
				])
			]);
			const addToListField = (tab === LIST_ALL && custom.length) ? h("div", { className: "cfg-field", key: "addToList", "data-cfg-field": "addToList" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("lists.addToList")),
					h("div", { className: "bgImg_rowline", key: "line" }, [
						h("select", {
							key: "s", className: "cfg-select", value: target, "aria-label": t("lists.addToList"),
							onChange: (e) => setTarget(e.target.value)
						}, [h("option", { value: "", key: "" }, t("lists.pickList"))].concat(custom.map((l) => h("option", { value: l.id, key: l.id }, l.name)))),
						h("button", {
							key: "b", type: "button", className: "cfg-btn cfg-btn-sm",
							disabled: !sel.length || !target || busy,
							onClick: () => {
								if (!target) return;
								const l = custom.find((x) => x.id === target);
								if (l) commit(Object.assign({}, lists, { lists: withList(target, addPaths(l.items, sel)) }));
							}
						}, t("lists.addToList"))
					])
				])
			]) : null;
			const viewRow = h("div", { className: "cfg-head", key: "view" }, [
				h("span", { className: "cfg-label", key: "l" }, t("lists.view")),
				h("div", { className: "cfg-seg", key: "seg", role: "group", "aria-label": t("lists.view") }, [
					h("button", { key: "g", type: "button", className: "cfg-seg-btn", "aria-pressed": view === "grid", onClick: () => setView("grid") }, t("lists.viewGrid")),
					h("button", { key: "x", type: "button", className: "cfg-seg-btn", "aria-pressed": view === "text", onClick: () => setView("text") }, t("lists.viewText"))
				])
			]);
			const listBody = view === "text"
				? h("div", { className: "cfg-list bgImg_rows", key: "body", role: "listbox", "aria-multiselectable": "true" }, shown.map(renderItem))
				: h("div", { className: "bgImg_grid", key: "body", role: "listbox", "aria-multiselectable": "true" }, shown.map(renderItem));
			const pager = h("div", { className: "cfg-actions bgImg_actions", key: "pager" }, [
				h("span", { className: "cfg-status", key: "info", "data-tone": "muted" }, t("lists.pageOf").replace("{p}", String(curPage + 1)).replace("{n}", String(totalPages)) + " · " + t("lists.total").replace("{n}", String(total))),
				btn("p0", t("lists.first"), () => setPage(0), curPage <= 0),
				btn("pp", t("lists.prev"), () => setPage(curPage - 1), curPage <= 0),
				btn("pn", t("lists.next"), () => setPage(curPage + 1), curPage >= totalPages - 1),
				btn("pl", t("lists.last"), () => setPage(totalPages - 1), curPage >= totalPages - 1),
				h("span", { key: "ps", className: "bgImg_psrow" }, [
					h("span", { key: "l", className: "cfg-hint" }, t("lists.pageSize")),
					h("select", {
						key: "s", className: "cfg-select bgImg_ps", value: String(pageSize), "aria-label": t("lists.pageSize"),
						onChange: (e) => {
							const n = Number(e.target.value) || DEFAULT_PAGE_SIZE;
							setPageSize(n);
							savePageSize(n);
							setPage(0);
						}
					}, PAGE_SIZES.map((n) => h("option", { value: String(n), key: n }, String(n))))
				])
			]);
			return h("div", { className: "cfg-section", "data-cfg-section": "lists" }, [
				h("div", { className: "cfg-section-head", key: "head" }, [
					h("span", { className: "cfg-section-t", key: "t" }, t("tab.lists")),
					h("span", { className: "cfg-section-meta", key: "m" }, all ? t("lists.total").replace("{n}", String(items.length)) : t("lists.loading"))
				]),
				listsState.status === "DEGRADED"
					? h("p", { className: "cfg-status", key: "deg", "data-tone": "error" }, t("lists.loadFail") + (listsState.error ? `: ${listsState.error}` : ""))
					: null,
				h("div", { className: "cfg-fields", key: "fields" }, [filterField, newListField, addToListField].filter(Boolean)),
				h("div", { className: "cfg-actions bgImg_actions", key: "bar" }, [
					h("span", { className: "cfg-status", key: "cnt", "data-tone": "muted" }, sel.length ? t("lists.selected").replace("{n}", String(sel.length)) : t("lists.total").replace("{n}", String(total)))
				].concat(actionEls)),
				previewUrl && clearPreview ? h("div", { className: "cfg-actions bgImg_actions", key: "pvbar" }, [
					h("span", { className: "cfg-status", key: "x", "data-tone": "muted" }, t("lists.previewing")),
					h("span", { className: "cfg-hint bgImg_ellipsis", key: "p", title: previewUrl }, previewUrl.replace(/^.*[?&]p=/, "").replace(/&.*$/, "").slice(0, 80)),
					h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", onClick: () => clearPreview() }, t("lists.previewOff"))
				]) : null,
				viewRow,
				err ? h("p", { className: "cfg-status", key: "e", "data-tone": "error" }, err) : null,
				loadErr ? h("p", { className: "cfg-status", key: "le", "data-tone": "error" }, loadErr) : null,
				!all && !loadErr ? h("p", { className: "cfg-empty", key: "ld" }, t("lists.loading")) : null,
				all && items.length === 0 ? h("p", { className: "cfg-empty", key: "em" }, t("lists.empty")) : null,
				all && items.length ? h(react.Fragment, { key: "body" }, [listBody, pager]) : null,
				refreshCurrent ? h("div", { className: "cfg-actions bgImg_actions", key: "foot" }, [
					btn("rc", t("current.refresh"), refreshCurrent)
				]) : null,
				h("p", { className: "cfg-hint", key: "tip" }, t("lists.tip"))
			]);
		}

		// ═══════════════════════════════════════════════════════════════════
		//  左侧栏入口 + 独立页面 (v7.4.0)
		//  宿主提供两个槽: `sidebar.panellist` (左下图标栏) 与 `main` (主区页面, key 与图标 id 一致)。
		//  与「插件页本插件配置段」是**同一份数据同一个组件** (BgImageCard), 两个入口并存。
		//  槽不可用时静默降级 (只少一个入口, 不影响设置卡与壁纸)。
		// ═══════════════════════════════════════════════════════════════════
		/** 左侧栏 id / main 槽 key (必须一致, 宿主按它配对图标与页面) */
		const PANEL_ID = "bg-image";

		/** 侧栏图标: 鲸鱼家族图标 (现成资产 projects/deepseek-icon/family/bg-image.svg: 鲸鱼 + 相框, 单 path currentColor)。
		 *  8.0.6-hotfix: 原自绘线稿在左侧栏看起来像占位符, 改用家族图标, 不自绘。 */
		const FAMILY_ICON_D = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		/** 家族图标第二条 path: 右上角画框 (family/bg-image.svg 的 <g transform="translate(11.35 1.15) scale(0.88)"> 内)。
		 *  只画鲸鱼会跟默认 DSH logo 一模一样, 必须两条一起画。 */
		const FAMILY_ICON_GLYPH = "M2.95 0.7h6.9a2.7 2.7 0 0 1 2.7 2.7v5.6a2.7 2.7 0 0 1-2.7 2.7H2.95a2.7 2.7 0 0 1-2.7-2.7V3.4A2.7 2.7 0 0 1 2.95 0.7zM2.5 9.45 5.95 4.5 8.35 7.75 10 5.35 11.8 9.45zM10.2 4.35a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z";
		function BgImageIcon(props) {
			const size = props && props.size ? props.size : 18;
			const h = react.createElement;
			return h("svg", {
				width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#017f76,#02a69a)",
				"aria-hidden": "true", style: { display: "block" }
			}, [
				h("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: FAMILY_ICON_D }),
				h("path", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)", fillRule: "evenodd", d: FAMILY_ICON_GLYPH })
			]);
		}

		/** 左侧栏「壁纸」页: 统一页壳 (dsh-pp-page > dsh-pp-inner > dsh-pp-head > dsh-pp-body) + 复用「壁纸」卡。
		 *  路线 B: 页头保留 22px 图标与标题/说明, 模式·不透明度角标放 head 右侧; 保留 data-bgimg-page 锚点。
		 *  注: 当前在役页由 makePanelPage 注册渲染 (同壳同卡), 本组件与之保持同一 markup。 */
		function BgImagePage(props) {
			const t = props.t;
			const state = props.useBgImage((s) => s);
			const section = (state && state.section) || {};
			const mode = effectiveMode(section);
			const modeName = mode === "folder" ? t("mode.folder") : mode === "custom" ? t("mode.custom") : t("mode.daily");
			const opacity = section.opacity !== void 0 ? section.opacity : DEFAULT_OPACITY;
			const h = react.createElement;
			return h("div", { className: "dsh-pp-page", "data-pp-page": PKG, "data-bgimg-page": "1" }, [
				h("div", { className: "dsh-pp-inner", key: "in" }, [
					h("div", { className: "dsh-pp-head", key: "hh" }, [
						h("span", { className: "dsh-pp-ico", key: "i" }, h(BgImageIcon, { size: 22 })),
						h("div", { className: "dsh-pp-headtext", key: "tx" }, [
							h("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
							h("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
						]),
						h("span", { className: "cfg-badge", key: "meta", "data-tone": "accent" }, modeName + " · " + opacity + "%")
					]),
					h("div", { className: "dsh-pp-body", key: "b" }, h(BgImageCard, props))
				])
			]);
		}

		/**
		 * 「壁纸」配置卡 (P3 路线 B): 插件详情页配置段与左栏页共用同一组件。
		 * 取消 8.1.0 的四 Tab 分页, 外观/来源/图片列表/高级 四区纵向表单卡, 每个设置一行;
		 * 全部控件走 shared/ui/settings.css 的 cfg-* 内核 (独立 style id dsh-bgimg-kernel-css 注入),
		 * 本卡不再自带基础控件样式; 原有 store / 操作 / 服务端持久化逻辑不变。
		 * props：t（翻译）、useBgImage（卡状态 store）、useWallpaperCfg（服务端壁纸源 store）、
		 *        setField/setImage/reset/preview（注入的操作）、saveWallpaperCfg/resetWallpaperCfg。
		 */
		function BgImageCard(props) {
			const { t, useBgImage, setField, setImage, reset, preview, useLists, saveLists, useCurrent, refreshCurrent,
				usePreview, setPreview, clearPreview, deleteImage, useWallpaperCfg, saveWallpaperCfg, resetWallpaperCfg, pickDirectory } = props;
			const section = useBgImage((s) => s.section);
			const listsState = useLists((s) => s);
			const listsCustom = (listsState.lists && listsState.lists.lists) || [];
			const currentPath = useCurrent((s) => s.path);
			const degradeReason = useBgImage((s) => s.degradeReason);
			const degradeError = useBgImage((s) => s.error);
			const mode = effectiveMode(section);
			const [activeTab, setActiveTab] = react.useState(() => {
				try { return localStorage.getItem("dsh-pp-tab:dsh-bg-image") || "look"; } catch (e) { return "look"; }
			});
			const switchTab = (k) => { setActiveTab(k); try { localStorage.setItem("dsh-pp-tab:dsh-bg-image", k); } catch (e) {} };
			const [url, setUrl] = react.useState("");
			const [opacity, setOpacity] = react.useState(section ? Math.round(clampNum(section.opacity, 50, 100, DEFAULT_OPACITY)) : DEFAULT_OPACITY);
			const [frost, setFrost] = react.useState(frostOf(section));
			const [sidebarOpacity, setSidebarOpacity] = react.useState(sidebarOpacityOf(section));
			const [panelBlur, setPanelBlur] = react.useState(panelBlurOf(section));
			const [tint, setTint] = react.useState(tintOf(section));
			const [tintColor, setTintColor] = react.useState(tintColorOf(section));
			const [brightness, setBrightness] = react.useState(brightnessOf(section));
			const [saturation, setSaturation] = react.useState(saturationOf(section));
			const [fill, setFill] = react.useState(fillOf(section));
			const [vignette, setVignette] = react.useState(vignetteOf(section));
			const [folderPath, setFolderPath] = react.useState((section && section.folderPath) || "");
			const [strategy, setStrategy] = react.useState((section && section.strategy) || "every");
			const [intervalMin, setIntervalMin] = react.useState(section && section.intervalMin ? String(section.intervalMin) : "60");
			const [lockSec, setLockSec] = react.useState(section && section.lockSec ? String(section.lockSec) : String(DEFAULT_LOCK_SEC));
			const [refreshSec, setRefreshSec] = react.useState(section && section.refreshSec ? String(section.refreshSec) : String(DEFAULT_REFRESH_SEC));
			const [source, setSource] = react.useState((section && section.source) || LIST_ALL);
			const [debugPath, setDebugPath] = react.useState(!!(section && section.debugPath));
			// 「当前壁纸 → 加入列表」快捷操作 (v7.2.0 从"图片列表"折叠段提到卡面)
			const [quickTarget, setQuickTarget] = react.useState(LIST_LIKES);
			const [quickMsg, setQuickMsg] = react.useState("");
			const [hint, setHint] = react.useState("");
			// 8.1.0 壁纸库目录 (baseDir): 从「壁纸源(服务端)」提到「来源」页, 带选择器与可读性校验
			const wallCfgState = useWallpaperCfg((s) => s);
			const serverCfg = wallCfgState && wallCfgState.cfg ? wallCfgState.cfg : null;
			const [baseDir, setBaseDir] = react.useState("");
			const [baseDirInited, setBaseDirInited] = react.useState(false);
			const [baseDirBusy, setBaseDirBusy] = react.useState(false);
			const [baseDirMsg, setBaseDirMsg] = react.useState({ kind: "hint", text: t("baseDir.hint") });
			const [subDirMsg, setSubDirMsg] = react.useState({ kind: "hint", text: t("subdir.hint") });
			const [fileMeta, setFileMeta] = react.useState(null);
			const fileRef = react.useRef(null);
			const persistTimer = react.useRef(null);
			react.useEffect(() => {
				if (section !== void 0) {
					setOpacity(Math.round(clampNum(section.opacity, 50, 100, DEFAULT_OPACITY)));
					setFrost(frostOf(section));
					setSidebarOpacity(sidebarOpacityOf(section));
					setPanelBlur(panelBlurOf(section));
					setTint(tintOf(section));
					setTintColor(tintColorOf(section));
					setBrightness(brightnessOf(section));
					setSaturation(saturationOf(section));
					setFill(fillOf(section));
					setVignette(vignetteOf(section));
					setFolderPath((section.folderPath || ""));
					setStrategy((section.strategy || "every"));
					setIntervalMin(section.intervalMin ? String(section.intervalMin) : "60");
					setLockSec(section.lockSec ? String(section.lockSec) : String(DEFAULT_LOCK_SEC));
					setRefreshSec(section.refreshSec ? String(section.refreshSec) : String(DEFAULT_REFRESH_SEC));
					setSource((section && section.source) || LIST_ALL);
					setDebugPath(!!(section && section.debugPath));
				}
			}, [section]);
			react.useEffect(() => {
				if (baseDirInited || !serverCfg) return;
				const eff = String(serverCfg.baseDir || "");
				setBaseDir(eff);
				setBaseDirMsg({ kind: "hint", text: eff ? t("baseDir.saved") : t("baseDir.hint") });
				setBaseDirInited(true);
			}, [serverCfg, baseDirInited]);
			/** 滑块：本地即时预览 + 400ms 防抖持久化。 */
			const rangeSetters = {
				opacity: setOpacity, frost: setFrost, sidebarOpacity: setSidebarOpacity, surfaceBlur: setPanelBlur,
				brightness: setBrightness, saturation: setSaturation, vignette: setVignette
			};
			const onRange = (field, value) => {
				const setter = rangeSetters[field];
				if (!setter) return;
				setter(value);
				preview({ [field]: value });
				if (persistTimer.current) clearTimeout(persistTimer.current);
				persistTimer.current = setTimeout(() => {
					setField(field, value);
				}, 400);
			};
			/** 下拉/颜色等离散项：立即持久化 (不走防抖, 避免"选了没保存")。 */
			const onLook = (field, value) => {
				if (field === "tint") setTint(value);
				else if (field === "tintColor") setTintColor(value);
				else if (field === "fill") setFill(value);
				setField(field, value);
				preview({ [field]: value });
			};
			/** 文件夹字段: 本地状态 + 即时预览 + 400ms 防抖持久化。 */
			const onFolderField = (field, value) => {
				if (field === "folderPath") setFolderPath(value);
				else if (field === "strategy") setStrategy(value);
				else if (field === "intervalMin") setIntervalMin(value);
				else if (field === "lockSec") setLockSec(value);
				else if (field === "source") setSource(value);
				else if (field === "debugPath") setDebugPath(!!value);
				else setRefreshSec(value);
				preview({ [field]: value });
				if (persistTimer.current) clearTimeout(persistTimer.current);
				persistTimer.current = setTimeout(() => {
					setField(field, value);
				}, 400);
			};
			/** 快捷操作: 把当前正在显示的壁纸加进指定列表 (黑名单/收藏夹/自定义)。 */
			const quickAdd = () => {
				if (!currentPath) return;
				const lists = (listsState.lists || emptyLists());
				const uniq = (arr) => Array.from(new Set(arr));
				/** 目标列表里已经有这张就不重复加 (去重, v7.4.1) */
				const alreadyIn = (arr) => Array.isArray(arr) && arr.indexOf(currentPath) >= 0;
				let next = null;
				if (quickTarget === LIST_BLACK) {
					if (alreadyIn(lists.blacklist)) { setQuickMsg(t("current.exists")); setTimeout(() => setQuickMsg(""), 2000); return; }
					next = Object.assign({}, lists, { blacklist: uniq((lists.blacklist || []).concat([currentPath])) });
				} else if (quickTarget === LIST_LIKES) {
					if (alreadyIn(lists.likes)) { setQuickMsg(t("current.exists")); setTimeout(() => setQuickMsg(""), 2000); return; }
					next = Object.assign({}, lists, { likes: uniq((lists.likes || []).concat([currentPath])) });
				} else if (quickTarget.indexOf(LIST_PREFIX) === 0) {
					const id = quickTarget.slice(LIST_PREFIX.length);
					const target = (lists.lists || []).find((l) => l.id === id);
					if (!target) return;
					next = Object.assign({}, lists, { lists: (lists.lists || []).map((l) => (l.id === id ? Object.assign({}, l, { items: uniq((l.items || []).concat([currentPath])) }) : l)) });
				}
				if (!next) return;
				setQuickMsg("");
				saveLists(next)
					.then((r) => {
						setQuickMsg(r && r.ok ? t("current.added") : t("lists.saveFail"));
						setTimeout(() => setQuickMsg(""), 2000);
					})
					.catch(() => { setQuickMsg(t("lists.saveFail")); setTimeout(() => setQuickMsg(""), 2000); });
			};
			/** 模式切换: 立即持久化生效 (切到需要来源的模式时跳到「来源」页)。 */
			const onMode = (m) => {
				setField("mode", m);
				preview({ mode: m });
			};
			const onFile = (e) => {
				const file = e.target.files && e.target.files[0];
				e.target.value = "";
				if (!file) return;
				if (file.size > 3 * 1024 * 1024) {
					setHint(t("file.tooLarge"));
					return;
				}
				const reader = new FileReader();
				reader.onload = () => {
					setHint("");
					setFileMeta({ name: file.name, size: fmtBytes(file.size) });
					setImage(reader.result);
				};
				reader.readAsDataURL(file);
			};
			const applyUrl = () => {
				const value = url.trim();
				if (!value) return;
				setFileMeta(null);
				setImage(value);
			};
			// ── 壁纸库目录 (baseDir) 与子目录: 宿主目录选择器 + 保存 + 可读性校验 ──
			/** 生成壁纸源服务端 patch (只带已知字段; baseDir 可选覆盖, 其余沿用当前生效值)。 */
			const serverPatch = (overrides) => {
				const cfg = serverCfg || {};
				return Object.assign({
					lanBase: cfg.lanBase !== undefined ? cfg.lanBase : "",
					wanBase: cfg.wanBase !== undefined ? cfg.wanBase : "",
					dailyRefreshTime: cfg.dailyRefreshTime !== undefined ? cfg.dailyRefreshTime : "00:10",
					fetchTimeoutMs: Number(cfg.fetchTimeoutMs) || 60000,
					allowedExts: Array.isArray(cfg.allowedExts) ? cfg.allowedExts : [".jpg", ".jpeg", ".png", ".webp", ".gif"],
					recursive: cfg.recursive !== false
				}, overrides || {});
			};
			const listAt = (rel) => fetch("api/wallpaper/list?path=" + encodeURIComponent(rel || ""), { cache: "no-store" })
				.then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))));
			const validateBaseDir = () => {
				setBaseDirBusy(true);
				setBaseDirMsg({ kind: "hint", text: t("baseDir.checking") });
				listAt("").then((d) => {
					setBaseDirBusy(false);
					if (d && d.ok) setBaseDirMsg({ kind: "ok", text: fmtText(t("baseDir.ok"), d.total) });
					else setBaseDirMsg({ kind: "error", text: fmtText(t("baseDir.errUnreadable"), (d && d.error) || "") });
				}).catch((e) => {
					setBaseDirBusy(false);
					setBaseDirMsg({ kind: "error", text: fmtText(t("baseDir.errUnreadable"), String((e && e.message) || e)) });
				});
			};
			const applyBaseDir = (value) => {
				const next = String(value || "").trim();
				setBaseDir(next);
				if (!next) { setBaseDirMsg({ kind: "hint", text: t("baseDir.hint") }); return; }
				if (!isAbsPath(next)) { setBaseDirMsg({ kind: "error", text: t("baseDir.errFormat") }); return; }
				setBaseDirBusy(true);
				setBaseDirMsg({ kind: "hint", text: t("baseDir.checking") });
				saveWallpaperCfg(serverPatch({ baseDir: next })).then((res) => {
					if (!(res && res.ok)) {
						setBaseDirBusy(false);
						setBaseDirMsg({ kind: "error", text: t("baseDir.errSave") + (res && res.error && res.error.message ? ": " + res.error.message : "") });
						return;
					}
					validateBaseDir();
				}).catch((e) => {
					setBaseDirBusy(false);
					setBaseDirMsg({ kind: "error", text: String((e && e.message) || e) });
				});
			};
			const commitBaseDir = () => {
				const v = String(baseDir || "").trim();
				if (!v) { setBaseDirMsg({ kind: "hint", text: t("baseDir.hint") }); return; }
				if (!isAbsPath(v)) { setBaseDirMsg({ kind: "error", text: t("baseDir.errFormat") }); return; }
				const current = String((serverCfg && serverCfg.baseDir) || "").trim();
				if (v === current) { validateBaseDir(); return; }
				applyBaseDir(v);
			};
			const pickDir = () => (typeof pickDirectory === "function" ? pickDirectory() : Promise.resolve({ path: null, error: "missing" }));
			const onPickBaseDir = () => {
				pickDir().then((r) => {
					if (!r || r.error) { setBaseDirMsg({ kind: "warn", text: t("picker.unavailable") }); return; }
					if (!r.path) return;
					applyBaseDir(r.path);
				});
			};
			const validateSubDir = (rel) => {
				const v = String(rel === undefined ? folderPath : rel).trim();
				if (!v) { setSubDirMsg({ kind: "hint", text: t("subdir.hint") }); return; }
				if (isAbsPath(v) || v.indexOf("..") >= 0) { setSubDirMsg({ kind: "error", text: t("subdir.invalid") }); return; }
				setSubDirMsg({ kind: "hint", text: t("subdir.checking") });
				listAt(v).then((d) => {
					if (d && d.ok) setSubDirMsg({ kind: "ok", text: fmtText(t("subdir.ok"), d.total) });
					else setSubDirMsg({ kind: "error", text: fmtText(t("subdir.err"), (d && d.error) || "") });
				}).catch((e) => setSubDirMsg({ kind: "error", text: fmtText(t("subdir.err"), String((e && e.message) || e)) }));
			};
			const onPickSubDir = () => {
				pickDir().then((r) => {
					if (!r || r.error) { setSubDirMsg({ kind: "warn", text: t("picker.unavailable") }); return; }
					if (!r.path) return;
					const base = String((serverCfg && serverCfg.baseDir) || baseDir || "");
					const rel = relUnder(base, r.path);
					if (rel === null) { setSubDirMsg({ kind: "error", text: t("subdir.outside") }); return; }
					onFolderField("folderPath", rel);
					validateSubDir(rel);
				});
			};
			const h = react.createElement;
			const modeOptions = [
				["daily", t("mode.daily")],
				["folder", t("mode.folder")],
				["custom", t("mode.custom")]
			];
			const modeName = mode === "folder" ? t("mode.folder") : mode === "custom" ? t("mode.custom") : t("mode.daily");
			/** 状态消息 tone: 统一写 cfg-status 的 data-tone (ok/warn/error/muted)。 */
			const statusTone = (kind) => kind === "ok" ? "ok" : kind === "error" ? "error" : kind === "warn" ? "warn" : "muted";
			/** 滑块: cfg-field + 原生 range; 内核无 range 基元 ⇒ owner 类 .bgImg_range (buildRestCss 内: 32 高 + 强调色)。 */
			const slider = (key, label, min, max, value, text) => h("div", { className: "cfg-row", key, "data-cfg-field": key }, [
				h("div", { className: "cfg-row-main", key: "m" }, h("span", { className: "cfg-row-t", key: "l" }, label)),
				h("div", { className: "cfg-row-ctl", key: "hd" }, [
					h("input", {
						key: "r", className: "cfg-range", type: "range", min, max, value,
						style: { ["--fill"]: Math.round(((value - min) / Math.max(1, max - min)) * 100) + "%" },
						"aria-label": label, onInput: (e) => onRange(key, Number(e.target.value))
					}),
					h("span", { className: "cfg-val", key: "v" }, text)
				])
			]);

			// ── 外观区 (原「外观」Tab): 模式 / 遮罩与磨砂 / 画面细节 / 恢复默认 ──
			const modeField = h("div", { className: "cfg-row", key: "mode", "data-cfg-field": "mode" }, [
				h("div", { className: "cfg-row-main", key: "m" }, [
					h("span", { className: "cfg-row-t", key: "l" }, t("mode.label")),
					h("span", { className: "cfg-row-d", key: "h" }, t("mode.hint." + mode))
				]),
				h("div", { className: "cfg-row-ctl", key: "hd" }, h("div", { className: "cfg-seg", role: "group", "aria-label": t("mode.label") }, modeOptions.map(([m, label]) =>
					h("button", {
						key: m, type: "button", className: "cfg-seg-btn", "aria-pressed": String(mode === m),
						"data-cfg-option": m, onClick: () => onMode(m)
					}, label)
				)))
			]);
			const tintField = h("div", { className: "cfg-field", key: "tint", "data-cfg-field": "tint" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("tint.label")),
					h("select", {
						key: "s", className: "cfg-select", value: tint, "aria-label": t("tint.label"),
						onChange: (e) => onLook("tint", e.target.value)
					}, [
						h("option", { value: "auto", key: "auto" }, t("tint.auto")),
						h("option", { value: "dark", key: "dark" }, t("tint.dark")),
						h("option", { value: "light", key: "light" }, t("tint.light")),
						h("option", { value: "custom", key: "custom" }, t("tint.custom"))
					])
				]),
				tint === "custom" ? h("div", { className: "cfg-head", key: "color" }, [
					h("span", { className: "cfg-label", key: "l" }, t("tint.custom")),
					h("input", {
						key: "c", className: "bgImg_color", type: "color", value: tintColor,
						"aria-label": t("tint.custom"), onChange: (e) => onLook("tintColor", e.target.value)
					}),
					h("span", { className: "cfg-hint", key: "v" }, tintColor)
				]) : null,
				h("p", { className: "cfg-hint", key: "hint" }, t("tint.hint"))
			]);
			const fillField = h("div", { className: "cfg-field", key: "fill", "data-cfg-field": "fill" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("fill.label")),
					h("select", {
						key: "s", className: "cfg-select", value: fill, "aria-label": t("fill.label"),
						onChange: (e) => onLook("fill", e.target.value)
					}, [
						h("option", { value: "cover", key: "cover" }, t("fill.cover")),
						h("option", { value: "contain", key: "contain" }, t("fill.contain")),
						h("option", { value: "tile", key: "tile" }, t("fill.tile")),
						h("option", { value: "blurfill", key: "blurfill" }, t("fill.blurfill"))
					])
				])
			]);
			const lookSection = h("div", { className: "cfg-section", key: "look", "data-cfg-section": "look" }, [
				h("div", { className: "cfg-section-head", key: "head" }, [
					h("span", { className: "cfg-section-t", key: "t" }, t("tab.look")),
					h("span", { className: "cfg-section-hint", key: "hint" }, t("sidebar.hint")),
					h("span", { className: "cfg-section-meta", key: "m" }, `${modeName} · ${opacity}%`)
				]),
				h("div", { className: "cfg-group", key: "fields" }, [
					modeField,
					slider("opacity", t("opacity"), 50, 100, opacity, `${opacity}%`),
					slider("frost", t("frost"), 0, 40, frost, frost > 0 ? `${frost}px` : t("blur.off")),
					slider("surfaceBlur", t("panelBlur"), 0, 40, panelBlur, panelBlur > 0 ? `${panelBlur}px` : t("blur.off")),
					slider("sidebarOpacity", t("sidebarOpacity"), 0, 100, sidebarOpacity, sidebarOpacity > 0 ? `${sidebarOpacity}%` : t("sidebar.follow")),
					tintField,
					fillField,
					slider("brightness", t("brightness"), 50, 150, brightness, `${brightness}%`),
					slider("saturation", t("saturation"), 0, 200, saturation, `${saturation}%`),
					slider("vignette", t("vignette"), 0, 100, vignette, vignette > 0 ? `${vignette}%` : t("blur.off"))
				]),
				h("div", { className: "cfg-actions", key: "actions" }, [
					h("span", { className: "cfg-status", key: "s", "data-tone": "muted" }, t("look.footHint")),
					h("button", { key: "reset", type: "button", className: "cfg-btn", "data-cfg-reset": "", onClick: () => reset() }, t("reset"))
				])
			]);

			// ── 来源区 (原「来源」Tab): 壁纸库目录 / 随机策略 / 自定义图片 (按模式渲染) ──
			const baseDirField = h("div", { className: "cfg-field", key: "baseDir", "data-cfg-field": "baseDir" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("baseDir.label")),
					h("button", { key: "pick", type: "button", className: "cfg-btn cfg-btn-sm", onClick: onPickBaseDir, disabled: baseDirBusy }, t("baseDir.pick"))
				]),
				h("input", {
					key: "in", className: "cfg-input bgImg_wide", type: "text", value: baseDir,
					placeholder: t("baseDir.hint"), spellCheck: false, "aria-label": t("baseDir.label"),
					onChange: (e) => { setBaseDir(e.target.value); setBaseDirMsg({ kind: "hint", text: t("baseDir.unchecked") }); },
					onBlur: commitBaseDir,
					onKeyDown: (e) => { if (e.key === "Enter") commitBaseDir(); }
				}),
				h("p", { className: "cfg-hint", key: "tip" }, t("baseDir.tip")),
				h("p", { className: "cfg-status", key: "msg", "data-tone": statusTone(baseDirMsg.kind) }, baseDirMsg.text)
			]);
			const subDirField = h("div", { className: "cfg-field", key: "subDir", "data-cfg-field": "subDir" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("subdir.label")),
					h("span", { className: "cfg-hint", key: "opt" }, t("subdir.optional")),
					h("button", { key: "pick", type: "button", className: "cfg-btn cfg-btn-sm", onClick: onPickSubDir }, t("subdir.pick"))
				]),
				h("input", {
					key: "in", className: "cfg-input bgImg_wide", type: "text", value: folderPath,
					placeholder: t("folder.path.placeholder"), spellCheck: false, "aria-label": t("subdir.label"),
					onChange: (e) => { onFolderField("folderPath", e.target.value); setSubDirMsg({ kind: "hint", text: t("subdir.hint") }); },
					onBlur: () => validateSubDir(),
					onKeyDown: (e) => { if (e.key === "Enter") validateSubDir(); }
				}),
				h("p", { className: "cfg-hint", key: "tip" }, t("subdir.tip")),
				h("p", { className: "cfg-status", key: "msg", "data-tone": statusTone(subDirMsg.kind) }, subDirMsg.text)
			]);
			const strategyField = h("div", { className: "cfg-field", key: "strategy", "data-cfg-field": "strategy" }, [
				h("div", { className: "cfg-head", key: "hd" }, [h("span", { className: "cfg-label", key: "l" }, t("folder.strategy"))]),
				h("div", { className: "cfg-options", key: "opts", role: "group", "aria-label": t("folder.strategy") }, [
					["every", t("folder.strategy.every")],
					["daily", t("folder.strategy.daily")],
					["interval", t("folder.strategy.interval")]
				].map(([k, label]) => h("button", {
					key: k, type: "button", className: "cfg-option", "aria-pressed": strategy === k,
					"data-cfg-option": k, onClick: () => onFolderField("strategy", k)
				}, h("span", { key: "t" }, label))))
			]);
			const intervalField = strategy === "interval" ? h("div", { className: "cfg-field", key: "interval", "data-cfg-field": "interval" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("folder.interval.label")),
					h("input", {
						key: "i", className: "cfg-input", type: "number", min: 1, value: intervalMin,
						"aria-label": t("folder.interval.label"), onChange: (e) => onFolderField("intervalMin", e.target.value)
					}),
					h("span", { className: "cfg-plain", key: "u" }, t("folder.interval.unit"))
				])
			]) : null;
			const sourceSelectField = h("div", { className: "cfg-field", key: "source", "data-cfg-field": "source" }, [
				h("div", { className: "cfg-head", key: "hd" }, [h("span", { className: "cfg-label", key: "l" }, t("source.label"))]),
				h("select", {
					key: "s", className: "cfg-select", value: source, "aria-label": t("source.label"),
					onChange: (e) => onFolderField("source", e.target.value)
				}, [h("option", { value: LIST_ALL, key: LIST_ALL }, t("source.all")), h("option", { value: LIST_LIKES, key: LIST_LIKES }, t("source.likes"))]
					.concat(listsCustom.map((l) => h("option", { value: LIST_PREFIX + l.id, key: l.id }, l.name)))),
				h("p", { className: "cfg-hint", key: "hint" }, t("source.hint"))
			]);
			const lockSecField = h("div", { className: "cfg-field", key: "lockSec", "data-cfg-field": "lockSec" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("folder.lockSec")),
					h("input", {
						key: "i", className: "cfg-input", type: "number", min: 1, max: 3600, value: lockSec,
						"aria-label": t("folder.lockSec"), onChange: (e) => onFolderField("lockSec", e.target.value)
					}),
					h("span", { className: "cfg-plain", key: "u" }, t("folder.lockSec.unit"))
				]),
				h("p", { className: "cfg-hint", key: "hint" }, t("folder.lockSec.desc"))
			]);
			const refreshSecField = h("div", { className: "cfg-field", key: "refreshSec", "data-cfg-field": "refreshSec" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("folder.refreshSec")),
					h("input", {
						key: "i", className: "cfg-input", type: "number", min: 1, max: 3600, value: refreshSec,
						"aria-label": t("folder.refreshSec"), onChange: (e) => onFolderField("refreshSec", e.target.value)
					}),
					h("span", { className: "cfg-plain", key: "u" }, t("folder.refreshSec.unit"))
				]),
				h("p", { className: "cfg-hint", key: "hint" }, t("folder.refreshSec.desc"))
			]);
			const debugField = h("div", { className: "cfg-field", key: "debug", "data-cfg-field": "debugPath" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("debug.label")),
					h("button", {
						key: "sw", type: "button", role: "switch", "aria-checked": debugPath ? "true" : "false",
						"aria-label": t("debug.label"), className: "cfg-switch", "data-cfg-switch": "debugPath",
						onClick: () => onFolderField("debugPath", !debugPath)
					})
				])
			]);
			const quickField = h("div", { className: "cfg-field", key: "quick", "data-cfg-field": "quick" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("current.label")),
					h("div", { className: "bgImg_rowline", key: "line" }, [
						h("select", {
							key: "s", className: "cfg-select", value: quickTarget, "aria-label": t("current.label"),
							onChange: (e) => setQuickTarget(e.target.value)
						}, [h("option", { value: LIST_BLACK, key: LIST_BLACK }, t("lists.tabBlack")), h("option", { value: LIST_LIKES, key: LIST_LIKES }, t("lists.tabLikes"))]
							.concat(listsCustom.map((l) => h("option", { value: LIST_PREFIX + l.id, key: l.id }, l.name)))),
						h("button", { key: "add", type: "button", className: "cfg-btn cfg-btn-sm", onClick: quickAdd, disabled: !currentPath }, t("current.add"))
					])
				]),
				h("p", { className: "cfg-hint", key: "path" }, currentPath || t("current.unknown")),
				quickMsg ? h("p", { className: "cfg-status", key: "msg", "data-tone": quickMsg.indexOf("✓") === 0 ? "ok" : "warn" }, quickMsg) : null
			]);
			// ── 来源区: 自定义图片 (图片链接 / 本机图片) ──
			const embedded = !!(section && typeof section.image === "string" && section.image.indexOf("data:image/") === 0);
			const chipInfo = fileMeta || (embedded ? { name: t("custom.embedded"), size: "" } : null);
			const fileField = h("div", { className: "cfg-field", key: "file", "data-cfg-field": "file" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("custom.localImage")),
					h("button", { key: "pick", type: "button", className: "cfg-btn cfg-btn-sm", onClick: () => fileRef.current && fileRef.current.click() }, t("custom.filePick"))
				]),
				chipInfo ? h("div", { className: "cfg-head", key: "chip" }, [
					h("span", { className: "bgImg_fileChip", key: "c" }, [
						h("span", { className: "bgImg_fileThumb", key: "thumb" }),
						h("span", { className: "bgImg_fileName", key: "name", title: chipInfo.name }, chipInfo.name),
						chipInfo.size ? h("span", { className: "bgImg_fileSize", key: "size" }, chipInfo.size) : null,
						h("button", {
							key: "clear", type: "button", className: "cfg-btn-icon", "data-tone": "error",
							title: t("custom.fileClear"), "aria-label": t("custom.fileClear"),
							onClick: () => { setFileMeta(null); setImage(""); }
						}, "×")
					])
				]) : null,
				h("input", { key: "ref", ref: fileRef, type: "file", accept: "image/*", className: "bgImg_fileInput", onChange: onFile }),
				h("p", { className: "cfg-hint", key: "hint" }, t("custom.fileHint"))
			]);
			const urlField = h("div", { className: "cfg-field", key: "url", "data-cfg-field": "url" }, [
				h("div", { className: "cfg-head", key: "hd" }, [
					h("span", { className: "cfg-label", key: "l" }, t("url.label")),
					h("div", { className: "bgImg_rowline", key: "line" }, [
						h("input", {
							key: "in", className: "cfg-input", type: "text", value: url, placeholder: t("url.placeholder"),
							"aria-label": t("url.label"),
							onChange: (e) => setUrl(e.target.value),
							onKeyDown: (e) => { if (e.key === "Enter") applyUrl(); }
						}),
						h("button", { key: "apply", type: "button", className: "cfg-btn cfg-btn-primary", onClick: applyUrl }, t("url.apply"))
					])
				]),
				h("p", { className: "cfg-hint", key: "hint" }, t("url.tip"))
			]);
			const folderFields = [
				baseDirField, subDirField, strategyField, intervalField, sourceSelectField,
				lockSecField, refreshSecField, debugField, quickField,
				h("p", { className: "cfg-hint", key: "folderhint" }, t("folder.hint"))
			].filter(Boolean);
			const sourceBody = mode === "folder"
				? h("div", { className: "cfg-fields", key: "folder" }, folderFields)
				: mode === "custom"
					? h("div", { className: "cfg-fields", key: "custom" }, [urlField, fileField])
					: h("p", { className: "cfg-note", key: "daily" }, t("source.dailyHint"));
			const sourceSection = h("div", { className: "cfg-section", key: "source", "data-cfg-section": "source" }, [
				h("div", { className: "cfg-section-head", key: "head" }, [
					h("span", { className: "cfg-section-t", key: "t" }, t("tab.source")),
					h("span", { className: "cfg-section-meta", key: "m" }, t("current.modePrefix") + modeName)
				]),
				sourceBody,
				h("p", { className: "cfg-hint", key: "picknote" }, t("picker.note"))
			]);

			// ── 图片列表区 (WallpaperListsSection 自带 cfg-section; 原「图片列表」Tab 整块展开) ──
			const listsSection = h(WallpaperListsSection, {
				key: "lists", t, useLists, saveLists, refreshCurrent, listPath: folderPath,
				usePreview, setPreview, clearPreview, deleteImage
			});

			// ── 高级区 (原「高级」Tab): 壁纸源服务端参数 (baseDir 已在「来源」区) ──
			const advancedSection = h("div", { className: "cfg-section", key: "advanced", "data-cfg-section": "advanced" }, [
				h("div", { className: "cfg-section-head", key: "head" }, [
					h("span", { className: "cfg-section-t", key: "t" }, t("tab.advanced")),
					h("span", { className: "cfg-section-meta", key: "m" }, t("sec.server"))
				]),
				h(WallpaperServerSection, {
					key: "srv", t,
					useWallpaperCfg: props.useWallpaperCfg,
					saveWallpaperCfg: props.saveWallpaperCfg,
					resetWallpaperCfg: props.resetWallpaperCfg
				}),
				h("p", { className: "cfg-note", key: "moved" }, t("advanced.basedirMoved"))
			]);
			const hintEl = hint ? h("p", { className: "cfg-status", key: "hint", "data-tone": "warn" }, hint) : null;
			const degradeEl = degradeReason
				? h("p", { className: "cfg-status", key: "degrade", "data-tone": "error" }, `${t("card.degrade")} (${degradeReason})` + (degradeError ? `: ${degradeError}` : ""))
				: null;
			// v5（2026-12-11 插件 UI 重设计）：页面级 4 Tab；Tab 记忆存 localStorage。
			const tabDefs = [["look", t("tab.look")], ["source", t("tab.source")], ["lists", t("tab.lists")], ["adv", t("tab.advanced")]];
			const tabBar = h("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-bgimg-tabs": "1" }, tabDefs.map(([k, label]) =>
				h("button", {
					key: k, type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === k),
					onClick: () => switchTab(k)
				}, label)
			));
			const tabPanel = (key, children) => activeTab === key ? h("div", { className: "cfg-tabpanel", key, "data-tab": key }, children) : null;
			return h("div", { className: "cfg-card bgImg_card", "data-cfg-root": PKG, "data-bgimg-config": "1" }, [
				tabBar,
				tabPanel("look", [lookSection]),
				tabPanel("source", [sourceSection]),
				tabPanel("lists", [listsSection]),
				tabPanel("adv", [advancedSection]),
				hintEl,
				degradeEl
			]);
		}

		// ═══════════════════════════════════════════════════════════════════
		//  多语言
		// ═══════════════════════════════════════════════════════════════════
		const zh = {
			"title": "背景图",
			"cardTitle": "壁纸",
			"cardHint": "背景壁纸与壁纸源设置 · 所有浏览器统一",
			"desc": "自定义整个页面的背景壁纸，侧边栏与聊天区呈半透明磨砂效果。三种模式：每日壁纸（Bing，默认）/ 文件夹随机 / 自定义。右下角显示壁纸介绍（手机端自动隐藏）。基础组另有左侧栏自己的磨砂与底色浓度。设置保存于服务端，所有浏览器统一。",
			"mode.label": "模式",
			"mode.daily": "每日壁纸",
			"mode.folder": "文件夹随机",
			"mode.custom": "自定义图片",
			"folder.path": "子目录",
			"folder.path.placeholder": "留空 = 壁纸库根目录，如 风景/",
			"folder.strategy": "随机策略",
			"folder.strategy.every": "每次刷新随机",
			"folder.strategy.daily": "每天一张（当天固定）",
			"folder.strategy.interval": "每 N 分钟随机",
			"folder.interval.unit": "分钟",
			"folder.lockSec": "登录页同步锁定",
			"folder.lockSec.unit": "秒",
			"folder.lockSec.desc": "打开登录页时锁定该时长，登录页与聊天背景保持一致（锁定期内聊天页跟随同一张）。",
			"folder.refreshSec": "刷新换图间隔",
			"folder.refreshSec.unit": "秒",
			"folder.refreshSec.desc": "每次刷新随机模式下：间隔小于该秒数的刷新不换图，超过后才换新图。",
			"folder.hint": "图片来自「壁纸库目录」（持久卷或本机目录）；子目录相对它。",
			"page.title": "壁纸",
			"page.sub": "来源 · 图片列表 · 不透明度/磨砂 —— 与插件页本插件配置段同一份数据",
			"page.badge": "本地插件",
			"source.label": "随机来源",
			"source.all": "全部图片（应用黑名单）",
			"source.likes": "只从收藏夹",
			"source.hint": "黑名单只在“全部图片”里生效；收藏夹与自定义列表里的图不受黑名单影响。",
			"debug.label": "调试模式（右下角显示当前壁纸的目录与文件名）",
			"current.label": "当前壁纸",
			"current.unknown": "（当前页还没有随机到文件夹壁纸）",
			"current.add": "加入",
			"current.exists": "已在列表中（不重复添加）",
			"current.added": "✓ 已加入",
			"current.refresh": "重新读取当前壁纸",
			"lists.summary": "图片列表（黑名单 / 收藏夹 / 自定义）",
			"lists.filter": "列表筛选",
			"lists.view": "视图",
			"lists.loading": "读取图片清单…",
			"lists.loadFail": "图片清单读取失败",
			"lists.saveFail": "列表保存失败",
			"lists.tabAll": "全部图片",
			"lists.tabBlack": "黑名单",
			"lists.tabLikes": "收藏夹",
			"lists.namePlaceholder": "新列表名",
			"lists.create": "新建列表",
			"lists.deleteList": "删除该列表",
			"lists.deleteConfirm": "删除这个自定义列表？（列表里的图片回到“全部图片”，不会删文件）",
			"lists.pickList": "选择列表…",
			"lists.addBlack": "加入黑名单",
			"lists.addLike": "加入收藏夹",
			"lists.addToList": "加入该列表",
			"lists.remove": "移出",
			"lists.clearSel": "清空选择",
			"lists.total": "共 {n} 张",
			"lists.selected": "已选 {n} 张",
			"lists.more": "加载更多",
			"lists.empty": "（这个列表还是空的）",
			"lists.viewGrid": "缩略图",
			"lists.viewText": "文字",
			"lists.badgeBlack": "黑",
			"lists.badgeLike": "喜",
			"lists.preview": "预览这张",
			"lists.previewing": "预览中·",
			"lists.previewOff": "取消预览",
			"lists.deleteFiles": "删除文件",
			"lists.deleteFilesConfirm": "将把选中的 {n} 个图片文件从硬盘删除（不可恢复），并同时从所有列表里移除。确认？",
			"lists.deleteFilesFail": "有 {n} 个文件删除失败（可能已被移动/无权限），其余已删。",
			"lists.selectPage": "全选本页",
			"lists.first": "首页",
			"lists.prev": "‹ 上一页",
			"lists.next": "下一页 ›",
			"lists.last": "末页",
			"lists.pageOf": "第 {p} / {n} 页",
			"lists.pageSize": "每页",
			"lists.tip": "点击图片多选，再用上方按钮批量加入/移出；鼠标悬停可看到文件路径（缩略图按需压缩缓存）。",
			"url.label": "图片链接",
			"url.placeholder": "api/wallpaper/daily 或 https://… 或 data:image/…",
			"url.apply": "应用",
			"file.pick": "选择本地图片",
			"file.hint": "图片会内嵌进设置（建议 ≤ 3MB）",
			"file.tooLarge": "图片超过 3MB，请换一张或使用图片链接。",
			"opacity": "遮罩不透明度",
			"frost": "壁纸磨砂",
			"blur": "磨砂模糊",
			"surfaceBlur": "遮罩磨砂",
			"blur.off": "关闭",
			"group.core": "基础",
			"group.visual": "画面细节",
			"group.source": "壁纸来源",
			"source.dailyHint": "每日壁纸（Bing）不需要额外来源配置；切换到文件夹随机或自定义图片后在这里设置。",
			"tint.label": "遮罩色调",
			"tint.auto": "跟随主题",
			"tint.dark": "深色",
			"tint.light": "浅色",
			"tint.custom": "自定义颜色",
			"tint.hint": "跟随主题 = 用当前主题底色（8.0.5 默认）；深/浅 = 纯黑/纯白；自定义色取下方颜色。",
			"brightness": "壁纸亮度",
			"saturation": "壁纸饱和度",
			"fill.label": "壁纸填充方式",
			"fill.cover": "铺满裁切",
			"fill.contain": "完整显示",
			"fill.tile": "平铺",
			"fill.blurfill": "模糊填充（完整图 + 模糊背景）",
			"vignette": "暗角强度",
			"sidebarOpacity": "左侧栏不透明度",
			"sidebar.follow": "跟随主遮罩",
			"panelBlur": "左侧栏磨砂",
			"sidebar.hint": "磨砂＝面板背后的模糊；不透明度＝面板自身底色浓度（0＝跟随主遮罩）",
			"visual.hint": "这些都是叠加项：默认值与 8.0.5 观感一致；滑杆为 0 表示关闭该项。左侧栏的磨砂与不透明度在「基础」组。",
			"reset": "恢复默认 (Bing 每日壁纸)",
			"srv.summary": "壁纸源（服务端）",
			"srv.loading": "读取中…",
			"srv.loadFail": "读取壁纸源配置失败",
			"card.degrade": "壁纸加载降级",
			"srv.degrade": "壁纸源连接降级",
			"srv.lanBase": "每日壁纸 · 内网源 lanBase",
			"srv.wanBase": "每日壁纸 · 外网源 wanBase",
			"srv.baseDir": "壁纸库目录 baseDir",
			"srv.dailyRefreshTime": "每日刷新时间（北京时间 HH:mm）",
			"srv.fetchTimeoutMs": "抓取超时（毫秒）",
			"srv.allowedExts": "允许扩展名（逗号分隔）",
			"srv.recursive": "包含子目录（遍历文件夹内所有图片）",
			"srv.emptyMeansDisabled": "留空 = 禁用",
			"srv.save": "保存壁纸源",
			"srv.saved": "✓ 已保存",
			"srv.saveFail": "保存失败",
			"srv.reset": "恢复默认",
			// 8.1.0: Tab 页 / 壁纸库目录选择器 / 路径校验
			"tab.look": "外观",
			"tab.source": "来源",
			"tab.lists": "图片列表",
			"tab.advanced": "高级",
			"tab.aria": "壁纸设置分区",
			"sec.look": "遮罩与磨砂",
			"sec.visual": "画面细节",
			"sec.server": "每日壁纸服务端",
			"look.footHint": "所有设置保存在服务端，所有浏览器与设备一致。",
			"mode.tip": "每日壁纸走 Bing/自建源；文件夹随机从壁纸库挑图；自定义用指定图片。",
			"mode.hint.daily": "每天自动换一张；右下角显示当天介绍（手机隐藏）。",
			"mode.hint.folder": "从壁纸库目录里随机挑一张；换图与目录在「来源」页设置。",
			"mode.hint.custom": "固定使用一张图片：填图片链接，或从本机选一张（会内嵌保存）。",
			"baseDir.label": "壁纸库目录",
			"baseDir.pick": "选择…",
			"baseDir.tip": "存放壁纸图片的根目录（dsh 所在机器上的绝对路径）；留空使用默认目录。",
			"baseDir.hint": "留空 = 使用默认目录（$DSH_HOME/plugin-data/bg-image/wallpapers）",
			"baseDir.saved": "当前已保存的值；改动后失焦自动保存并校验。",
			"baseDir.unchecked": "未校验：失焦后自动保存并校验（选目录可直接弹系统窗口）。",
			"baseDir.checking": "保存并校验中…",
			"baseDir.ok": "目录可读 · {n} 张图片",
			"baseDir.errFormat": "要填绝对路径（以 / 开头，或 Windows 的 C:\\ 开头）",
			"baseDir.errSave": "保存失败",
			"baseDir.errUnreadable": "目录不可读：{n}",
			"subdir.label": "子目录",
			"subdir.pick": "选择…",
			"subdir.tip": "相对壁纸库目录的子目录；选择时只允许壁纸库目录内的目录，越界会拒绝。",
			"subdir.optional": "可选，留空 = 根目录",
			"subdir.hint": "手填相对路径（如 风景/）；失焦后自动校验。",
			"subdir.outside": "所选目录不在壁纸库目录内，已拒绝",
			"subdir.checking": "校验中…",
			"subdir.ok": "子目录有效 · {n} 张图片",
			"subdir.err": "子目录不可读：{n}",
			"subdir.invalid": "子目录要填相对路径（不能以 / 开头、不能含 ..）",
			"folder.interval.label": "间隔",
			"picker.unavailable": "无法打开系统目录窗口：当前可能是远程浏览器或宿主不支持；请手动填写路径，失焦后自动校验。",
			"picker.note": "「选择…」在本机 dsh（桌面版/本机 GUI）会弹系统目录窗口；远程浏览器访问时改为手填，手填后同样校验。",
			"custom.localImage": "本机图片",
			"custom.filePick": "选择图片…",
			"custom.fileClear": "清除",
			"custom.fileHint": "建议 ≤ 3MB，会内嵌保存",
			"custom.embedded": "内嵌图片",
			"or": "或",
			"current.modePrefix": "当前模式：",
			"go.change": "去切换",
			"url.tip": "可填服务端同源路径（api/wallpaper/daily）、https 图片地址，或 data:image/",
			"advanced.basedirMoved": "壁纸库目录与子目录在「来源」页设置，这里不再重复。",
		};
		const en = {
			"title": "Background image",
			"cardTitle": "Wallpaper",
			"cardHint": "Background wallpaper & source settings · shared across browsers",
			"desc": "Customize the page wallpaper; the sidebar and chat area become translucent frosted glass. Three modes: daily (Bing, default) / random from folder / custom. The sidebar has its own frost and opacity (Basics). Settings are stored on the server and shared by all browsers.",
			"mode.label": "Mode",
			"mode.daily": "Daily wallpaper",
			"mode.folder": "Random from folder",
			"mode.custom": "Custom image",
			"folder.path": "Subfolder",
			"folder.path.placeholder": "Empty = library root, e.g. landscapes/",
			"folder.strategy": "Random strategy",
			"folder.strategy.every": "Random on each refresh",
			"folder.strategy.daily": "One per day (fixed for the day)",
			"folder.strategy.interval": "Random every N minutes",
			"folder.interval.unit": "min",
			"folder.lockSec": "Login page sync lock",
			"folder.lockSec.unit": "s",
			"folder.lockSec.desc": "When the login page opens, keep it locked for this duration so the login page and chat share the same wallpaper (chat follows the same image while locked).",
			"folder.refreshSec": "Refresh rotation interval",
			"folder.refreshSec.unit": "s",
			"folder.refreshSec.desc": "In random-on-refresh mode: refreshes closer than this interval keep the same image; only refreshes after it rotate to a new one.",
			"folder.hint": "Images come from the wallpaper library folder (persistent volume or a local folder); the subfolder is relative to it.",
			"page.title": "Wallpaper",
			"page.sub": "Source · image lists · opacity & blur — same data as this plugin's config section",
			"page.badge": "Local plugin",
			"source.label": "Random source",
			"source.all": "All images (blacklist applied)",
			"source.likes": "Liked only",
			"source.hint": "The blacklist only applies to “all images”; liked and custom lists are not affected by it.",
			"debug.label": "Debug mode (show the current wallpaper folder in the bottom-right corner)",
			"current.label": "Current wallpaper",
			"current.unknown": "(no folder wallpaper drawn on this page yet)",
			"current.add": "Add",
			"current.exists": "Already in this list (not added twice)",
			"current.added": "✓ Added",
			"current.refresh": "Reload current wallpaper",
			"lists.summary": "Image lists (blacklist / liked / custom)",
			"lists.filter": "Filter list",
			"lists.view": "View",
			"lists.loading": "Loading image list…",
			"lists.loadFail": "Failed to load the image list",
			"lists.saveFail": "Failed to save the lists",
			"lists.tabAll": "All images",
			"lists.tabBlack": "Blacklist",
			"lists.tabLikes": "Liked",
			"lists.namePlaceholder": "New list name",
			"lists.create": "Create list",
			"lists.deleteList": "Delete list",
			"lists.deleteConfirm": "Delete this custom list? (its images go back to “all images”; files are not deleted)",
			"lists.pickList": "Pick a list…",
			"lists.addBlack": "Add to blacklist",
			"lists.addLike": "Add to liked",
			"lists.addToList": "Add to list",
			"lists.remove": "Remove",
			"lists.clearSel": "Clear selection",
			"lists.total": "{n} images",
			"lists.selected": "{n} selected",
			"lists.more": "Load more",
			"lists.empty": "(this list is empty)",
			"lists.viewGrid": "Thumbnails",
			"lists.viewText": "Text",
			"lists.badgeBlack": "B",
			"lists.badgeLike": "♥",
			"lists.preview": "Preview",
			"lists.previewing": "Previewing ·",
			"lists.previewOff": "Stop preview",
			"lists.deleteFiles": "Delete files",
			"lists.deleteFilesConfirm": "Delete {n} selected image file(s) from disk (cannot be undone) and remove them from every list. Continue?",
			"lists.deleteFilesFail": "{n} file(s) could not be deleted (moved or permission denied); the rest were removed.",
			"lists.selectPage": "Select page",
			"lists.first": "First",
			"lists.prev": "‹ Prev",
			"lists.next": "Next ›",
			"lists.last": "Last",
			"lists.pageOf": "Page {p} / {n}",
			"lists.pageSize": "Per page",
			"lists.tip": "Click images to multi-select, then use the buttons above to add/remove in bulk; hover shows the file path (thumbnails are generated and cached on demand).",
			"url.label": "Image URL",
			"url.placeholder": "https://… or data:image/…",
			"url.apply": "Apply",
			"file.pick": "Choose local image",
			"file.hint": "Embedded into settings (≤ 3MB recommended)",
			"file.tooLarge": "Image exceeds 3MB — pick another or use a URL.",
			"opacity": "Mask opacity",
			"frost": "Wallpaper frost",
			"blur": "Frosted blur",
			"surfaceBlur": "Mask frost",
			"blur.off": "Off",
			"group.core": "Basics",
			"group.visual": "Look details",
			"group.source": "Wallpaper source",
			"source.dailyHint": "Daily Bing wallpaper needs no extra source settings; switch to folder or custom image to configure it here.",
			"tint.label": "Mask tint",
			"tint.auto": "Follow theme",
			"tint.dark": "Dark",
			"tint.light": "Light",
			"tint.custom": "Custom color",
			"tint.hint": "Follow theme = current theme base color (8.0.5 default); Dark/Light = black/white; Custom uses the color below.",
			"brightness": "Wallpaper brightness",
			"saturation": "Wallpaper saturation",
			"fill.label": "Wallpaper fit",
			"fill.cover": "Cover (crop)",
			"fill.contain": "Contain (whole image)",
			"fill.tile": "Tile",
			"fill.blurfill": "Blur fill (whole image + blurred backdrop)",
			"vignette": "Vignette",
			"sidebarOpacity": "Sidebar opacity",
			"sidebar.follow": "Follow mask",
			"panelBlur": "Sidebar frost",
			"sidebar.hint": "Frost = blur behind the panel; opacity = the panel's own tint (0 = follow the main mask)",
			"visual.hint": "Everything here is additive: defaults match the 8.0.5 look; 0 turns an effect off. Sidebar frost and opacity live in Basics.",
			"reset": "Restore defaults",
			"srv.summary": "Wallpaper source (server)",
			"srv.loading": "Loading…",
			"srv.loadFail": "Failed to load wallpaper source config",
			"card.degrade": "Wallpaper failed to load",
			"srv.degrade": "Wallpaper source connection degraded",
			"srv.lanBase": "Daily · LAN source lanBase",
			"srv.wanBase": "Daily · WAN source wanBase",
			"srv.baseDir": "Wallpaper library dir baseDir",
			"srv.dailyRefreshTime": "Daily refresh time (Beijing HH:mm)",
			"srv.fetchTimeoutMs": "Fetch timeout (ms)",
			"srv.allowedExts": "Allowed extensions (comma-separated)",
			"srv.recursive": "Include subfolders (all images in the folder)",
			"srv.emptyMeansDisabled": "Empty = disabled",
			"srv.save": "Save source",
			"srv.saved": "✓ Saved",
			"srv.saveFail": "Save failed",
			"srv.reset": "Restore defaults",
			// 8.1.0: tabs / library folder picker / path validation
			"tab.look": "Appearance",
			"tab.source": "Source",
			"tab.lists": "Images",
			"tab.advanced": "Advanced",
			"tab.aria": "Wallpaper settings sections",
			"sec.look": "Mask & blur",
			"sec.visual": "Image details",
			"sec.server": "Daily wallpaper service",
			"look.footHint": "Settings are stored on the server and shared by all browsers and devices.",
			"mode.tip": "Daily uses Bing or your own source; folder picks from the library; custom uses one image.",
			"mode.hint.daily": "A new image every day; the credit shows in the bottom-right (hidden on phones).",
			"mode.hint.folder": "Picks a random image from the library folder; rotation and folder live on the Source tab.",
			"mode.hint.custom": "Uses one image: paste an image URL or pick one from this machine (embedded and saved).",
			"baseDir.label": "Wallpaper library",
			"baseDir.pick": "Choose…",
			"baseDir.tip": "Root folder with wallpaper images (absolute path on the machine running dsh); empty uses the default.",
			"baseDir.hint": "Empty = default folder ($DSH_HOME/plugin-data/bg-image/wallpapers)",
			"baseDir.saved": "Currently saved value; edits save and validate on blur.",
			"baseDir.unchecked": "Not validated yet: blur to save and validate (or use Choose… for the system dialog).",
			"baseDir.checking": "Saving and validating…",
			"baseDir.ok": "Folder readable · {n} images",
			"baseDir.errFormat": "Use an absolute path (starting with / or a Windows drive like C:\\)",
			"baseDir.errSave": "Save failed",
			"baseDir.errUnreadable": "Folder unreadable: {n}",
			"subdir.label": "Subfolder",
			"subdir.pick": "Choose…",
			"subdir.tip": "Subfolder relative to the library; the picker only accepts folders inside it and rejects anything outside.",
			"subdir.optional": "Optional, empty = root",
			"subdir.hint": "Type a relative path (e.g. landscapes/); validated on blur.",
			"subdir.outside": "That folder is outside the wallpaper library; rejected",
			"subdir.checking": "Validating…",
			"subdir.ok": "Subfolder valid · {n} images",
			"subdir.err": "Subfolder unreadable: {n}",
			"subdir.invalid": "Use a relative subfolder path (no leading / and no ..)",
			"folder.interval.label": "Interval",
			"picker.unavailable": "Cannot open the system folder dialog: this looks like a remote browser or an unsupported host; type the path instead — it is validated on blur.",
			"picker.note": "Choose… opens the system folder dialog on a local dsh (desktop app or local GUI); remote browsers fall back to manual input, validated the same way.",
			"custom.localImage": "Local image",
			"custom.filePick": "Choose image…",
			"custom.fileClear": "Clear",
			"custom.fileHint": "≤ 3MB recommended; embedded and saved",
			"custom.embedded": "Embedded image",
			"or": "or",
			"current.modePrefix": "Current mode: ",
			"go.change": "Change",
			"url.tip": "Use a same-origin path (api/wallpaper/daily), an https image URL, or a data:image/",
			"advanced.basedirMoved": "The wallpaper library and subfolder moved to the Source tab; not duplicated here.",
		};

		// ═══════════════════════════════════════════════════════════════════
		//  插件主体
		// ═══════════════════════════════════════════════════════════════════
		/** 客户端 cordis 服务注入清单（bundle 必须导出，否则 ctx 里拿不到这些服务）。 */
		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var ppr = (typeof react !== "undefined" ? react : React);
		var pph = ppr.createElement;
		var PP_PANEL_ID = "bg-image";
		var PP_PANEL_ORDER = 35;
		var PANEL_NS = "ui-bg-image-panel";
		var PANEL_DICT = {
			zh: { "page.title": "壁纸", "page.sub": "来源 · 图片列表 · 不透明度/磨砂 —— 与插件页本插件配置段同一份数据", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "壁纸" },
			en: { "page.title": "Wallpaper", "page.sub": "Source, image lists, opacity & blur — same data as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Wallpaper" }
		};
		var PP_CSS = [
			"/* @ui-kernel:page:begin */",
			"body{--pp-text-primary:var(--dsw-alias-label-primary);--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 42%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 50%,var(--dsw-alias-label-primary))}",
			"body{--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 25%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-label-primary))}",
			"body{--pp-sf-page:65%;--pp-sf-field:52%;--pp-sf-panel:50%;--pp-sf-list:50%;--pp-sf-row:30%;--pp-sf-entry:48%;--pp-sf-solid:84%;--pp-sf-chip:45%}",
			"body{--pp-blur-page:10px;--pp-sat-page:1.7;--pp-blur-panel:10px;--pp-sat-panel:1.3;--pp-blur-field:8px;--pp-sat-field:1.2;--pp-blur-solid:2px;--pp-sat-solid:1.02;--pp-blur-row:6px;--pp-sat-row:1.15}",
			"body[data-ds-dark-theme]{--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 68%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 70%,var(--dsw-alias-label-primary));--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 15%,var(--dsw-alias-label-primary))}",
			"body[data-ds-dark-theme]{--pp-sf-page:72%;--pp-sf-field:55%;--pp-sf-panel:52%;--pp-sf-list:52%;--pp-sf-row:28%;--pp-sf-entry:50%;--pp-sf-solid:86%;--pp-sf-chip:48%}",
			"body[data-ds-dark-theme]{--pp-sat-page:1.6;--pp-sat-panel:1.35;--pp-sat-field:1.25;--pp-sat-solid:1.02;--pp-sat-row:1.15}",
			".dsh-pp-page{box-sizing:border-box;height:100%;overflow-y:auto;padding:28px clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb))}",
			".dsh-pp-page,.cfg-card{--pp-line-accent:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 60%,var(--dsw-alias-label-primary));--pp-line-accent-soft:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 18%,transparent);--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,var(--dsw-alias-label-primary))}",
			"body[data-ds-dark-theme] .dsh-pp-page,body[data-ds-dark-theme] .cfg-card{--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 10%,var(--dsw-alias-label-primary))}",
			".dsh-pp-inner{max-width:960px;margin:0 auto;min-width:0}",
			".dsh-pp-head{display:flex;align-items:center;gap:12px}",
			".dsh-pp-ico{width:22px;height:22px;flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb))}",
			".dsh-pp-headtext{min-width:0}",
			".dsh-pp-title{font-size:18px;font-weight:500;line-height:26px}",
			".dsh-pp-sub{color:var(--pp-text-secondary,var(--dsw-alias-label-secondary));font-size:12.5px;line-height:18px;margin-top:2px}",
			".dsh-pp-body{margin-top:16px;min-width:0}",
			".dsh-pp-entry{display:flex;align-items:center;gap:12px;border:1.5px solid var(--pp-line-accent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-entry,48%),transparent);padding:12px 14px;margin:0 0 14px;backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
			".dsh-pp-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
			".dsh-pp-entry-title{font-size:13px;font-weight:500;line-height:20px}",
			".dsh-pp-entry-desc{color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));font-size:12px;line-height:18px}",
			".dsh-pp-sw{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3,light-dark(#0000001f,#ffffff29));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,light-dark(#81858c,#adb2b8)) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
			".dsh-pp-sw:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
			".dsh-pp-sw[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-pp-sw[aria-checked=\"true\"]:after{left:19px;background:var(--dsw-alias-label-primary-foreground)}",
			".dsh-pp-sw:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
			".dsh-pp-sw:disabled{opacity:.55;cursor:default}",
			"@media (max-width:480px){.dsh-pp-page{padding:16px 14px 32px}}",
			".dsh-pp-entry{padding:6px 12px;border-radius:14px;margin:0 0 10px;border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 55%,transparent) !important;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),color-mix(in srgb,var(--dsw-alias-bg-layer-1) 26%,transparent)) !important}",
			".dsh-pp-entry-main{gap:0}",
			".dsh-pp-entry-title{font-size:12.5px;line-height:18px}",
			".dsh-pp-entry-desc{font-size:11px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			"@media (max-width:480px){.dsh-pp-entry{padding:5px 10px;margin-bottom:8px}.dsh-pp-entry-desc{display:none}}",
			".dsh-pp-page{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l0,0%),transparent)}",
			".cfg-card{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),transparent)}",
			".dsh-pp-page .cfg-card{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".cfg-card.nt-root,.cfg-card.nt-page{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".dsh-pp-entry{max-width:1100px;margin-left:auto !important;margin-right:auto !important;margin-top:10px !important;margin-bottom:10px !important}",
			"/* @ui-kernel:page:end */",
			"[data-pp-page=\"@ericality/dsh-bg-image\"],[data-pp-entry=\"@ericality/dsh-bg-image\"],.cfg-card[data-cfg-root=\"@ericality/dsh-bg-image\"]{--pp-accent:light-dark(#017f76,#02a69a)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-bg-image")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-bg-image";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		/** 入口状态 runtime：只走本插件自有 channel 的 ui.get/ui.set（不耦合各包 store）。 */
		function createEntryRuntime(ctx, tPage) {
			var state = { ui: { sidebarEntry: true } };
			var subs = new Set();
			function emit() { subs.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
			function setUi(ui) { state = { ui: ui }; emit(); }
			function call(method, payload) {
				var conn = null;
				try { conn = ctx.get("connection"); } catch (e) { conn = null; }
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, error: { code: "unavailable" } });
				var callApi = function () { return rpc.call("/api", "bg-image" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/bg-image", method, payload || {}); };
				return Promise.resolve().then(callApi).catch(function () { return callLegacy(); }).then(function (res) {
					return res && typeof res === "object" ? res : { ok: false, error: { code: "bad-response" } };
				}).catch(function (err) { return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } }; });
			}
			var runtime = {
				t: tPage,
				get: function () { return state; },
				subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
				save: function (patch) {
					return call("ui.set", { ui: patch || {} }).then(function (res) {
						if (res && res.ok && res.value && res.value.ui) setUi({ sidebarEntry: res.value.ui.sidebarEntry === true });
						return res;
					});
				},
				refresh: function () {
					return call("ui.get", {}).then(function (res) {
						if (res && res.ok && res.value && res.value.ui) setUi({ sidebarEntry: res.value.ui.sidebarEntry === true });
						return res;
					});
				}
			};
			runtime.refresh();
			return runtime;
		}
		function makeEntrySwitch(runtime) {
			return function EntrySwitch() {
				var uiS = ppr.useState(runtime.get().ui.sidebarEntry === true);
				var on = uiS[0], setOn = uiS[1];
				var busyS = ppr.useState(false);
				var busy = busyS[0], setBusy = busyS[1];
				ppr.useEffect(function () { return runtime.subscribe(function (state) { setOn(state.ui.sidebarEntry === true); }); }, []);
				var t = runtime.t;
				function toggle() {
					if (busy) return;
					setBusy(true);
					Promise.resolve(runtime.save({ sidebarEntry: !on })).then(function () { setBusy(false); }, function () { setBusy(false); });
				}
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": PKG, "data-on": on ? "1" : "0" }, [
					pph("div", { className: "dsh-pp-entry-main", key: "m" }, [
						pph("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
						pph("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
					]),
					pph("button", { key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry", disabled: busy, onClick: toggle })
				]);
			};
		}
		function makeSwitchWrap(Comp, SwitchComp) {
			return function SwitchWrapped(props) { return [pph(SwitchComp, { key: "entry" }), pph(Comp, Object.assign({}, props, { key: "body" }))]; };
		}
		function makeEntryCard(runtime, Card, SwitchComp) {
			return function EntryCard(props) { return [pph(SwitchComp, { key: "entry" }), pph(Card, Object.assign({}, props, { key: "card" }))]; };
		}
		function makePanelPage(runtime, EntryCard, Icon) {
			return function PanelPage(props) {
				var t = runtime.t;
				return pph("div", { className: "dsh-pp-page", "data-pp-page": PKG, "data-bgimg-page": "1" }, [
					pph("div", { className: "dsh-pp-inner", key: "in" }, [
						pph("div", { className: "dsh-pp-head", key: "hh" }, [
							pph("span", { className: "dsh-pp-ico", key: "i" }, pph(Icon, { size: 22 })),
							pph("div", { className: "dsh-pp-headtext", key: "tx" }, [
								pph("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
								pph("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
							])
						]),
						pph("div", { className: "dsh-pp-body", key: "b" }, pph(EntryCard, props))
					])
				]);
			};
		}
		/** 入口显隐同步：开 ⇒ panellist 行；关 ⇒ 注销侧栏行并在「更多」菜单注入一行（main 常驻）。 */
		function syncSidebarEntry(ctx, runtime, opts) {
			var offPanel = null, offMenu = null;
			function apply() {
				var on = runtime.get().ui.sidebarEntry === true;
				if (on && !offPanel) {
					offPanel = ctx.slots.inject("sidebar.panellist", function () {
						return ctx.slots.register({ name: "sidebar.panellist", id: opts.id, order: opts.order, locale: opts.ns, label: function () { return runtime.t("page.title"); } }, opts.icon);
					});
				} else if (!on && offPanel) { offPanel(); offPanel = null; }
				if (!on && !offMenu) {
					offMenu = ctx.slots.inject("sidebar.panellist.actions", function () {
						return ctx.slots.register({ name: "sidebar.panellist.actions", id: opts.id, order: (opts.order || 0) - 100, locale: opts.ns, inject: function () { return { panelId: opts.id }; } }, opts.menuRow);
					});
				} else if (on && offMenu) { offMenu(); offMenu = null; }
			}
			apply();
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-bg-image: sidebar entry sync");
		}
		/** 「更多」菜单行：点开 ⇒ onOpen(panelId)。 */
				/** 隐藏入口收起在「更多」菜单时，宿主的 sidebar.onOpen 只认已注册 panellist 的 id（未注册 ⇒ 静默无操作）⇒ 直接走 layout 服务切换 main 面板。 */
		function openPanelViaLayout(ctx, id) {
			if (!id) return false;
			try {
				var layout = ctx && ctx.layout;
				if (!layout && ctx && typeof ctx.get === "function") { try { layout = ctx.get("layout", false); } catch (e) { layout = null; } }
				if (layout && typeof layout.selectPanel === "function") { layout.selectPanel(id); return true; }
			} catch (e) { /* 回落宿主 onOpen */ }
			return false;
		}
		function makeEntryMenuRow(IconComp, ctx) {
			return function EntryMenuRow(props) {
				var t = props.t;
				var primitives = null;
				try { primitives = require("@deepseek-ai/dsh-client-ui-primitives"); } catch (e) { primitives = null; }
				if (primitives && primitives.MenuItemButton) {
					return pph(primitives.MenuItemButton, {
						icon: pph(IconComp, { size: 16 }),
						onSelect: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} }
					}, t("entry.menu"));
				}
				return pph("button", { type: "button", className: "dsh-pp-menu-row", onClick: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} } }, [
					pph("span", { key: "i", className: "dsh-pp-ico" }, pph(IconComp, { size: 16 })),
					pph("span", { key: "l" }, t("entry.menu"))
				]);
			};
		}
		// ── 左栏常驻入口与统一页壳结束 ──
		const inject = ["slots", "locale", "connection", "layout"];

		/* v8.1.24（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
		   没装宿主层时该函数静默降级，本页第一屏自己的开关照常工作。 */
		function registerSidebarEntryForHost(ctx, desc) {
			try {
				var g = typeof window !== "undefined" ? window : globalThis;
				var reg = g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES__;
				if (reg && typeof reg.register === "function") {
					var off = reg.register(desc);
					if (ctx && ctx.effect) ctx.effect(function () { return off; }, "sidebar-entry registry");
					return;
				}
				(g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES_PENDING__ = g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES_PENDING__ || []).push(desc);
			} catch (e) { /* 宿主适配层不可用 ⇒ 降级为页面内自己的开关 */ }
		}

		function apply(ctx) {
			// 8.1.1: client bundle 热更新 (HMR/插件升级) 会再次执行 apply; 先移除上一轮注入的
			// 背景层/遮罩/介绍与样式, 避免重复层叠加 (两层 50% 遮罩 = 75% 变暗, 壁纸发黑)。
			// 只清理本插件自有节点, 不碰宿主 DOM / 设置卡。
			try {
				document.querySelectorAll(".bgImg_layer, .bgImg_photo, .bgImg_mask, .bgImg_vignette, .bgImg_credit").forEach((el) => el.remove());
				document.querySelectorAll('style[data-plugin="@deepseek-ai/dsh-bg-image-bg"], style[data-plugin="@deepseek-ai/dsh-bg-image"]').forEach((el) => el.remove());
			} catch (e) { /* 清理失败不阻断重新注入 */ }
			// 两个 style: 背景层 (html/body, 仅 URL 变化重写 → 背景图只请求一次) +
			// 面板/磨砂/遮罩/右下角/设置UI 层 (皮肤/滑块变化重写, 不含 html/body 背景)
			const bgStyleEl = document.createElement("style");
			bgStyleEl.setAttribute("data-plugin", "@deepseek-ai/dsh-bg-image-bg");
			(document.head || document.documentElement).appendChild(bgStyleEl);
			const restStyleEl = document.createElement("style");
			restStyleEl.setAttribute("data-plugin", "@deepseek-ai/dsh-bg-image");
			(document.head || document.documentElement).appendChild(restStyleEl);

			/** 卡状态 store (镜像当前设置段, 供「壁纸」卡渲染; 服务端持久化 v3.0.0)。 */
			const cardStore = createSnapshotStore({ status: "loading", degradeReason: "", error: "", loaded: false, section: void 0 });
			function syncCardStore() {
				// 成功路径显式清空降级面 (合并语义下才不会被上一次失败的残留面留残影)
				cardStore.set({ status: "ready", degradeReason: "", error: "", loaded: true, section: currentSection });
				reportSeamState("OK"); // 适配状态面同步清空 (见下 reportSeamState)
			}
			/** /bg-image RPC 封装 (fire-and-forget; 失败上屏降级提示, 下次 set 重试)。 */
			const connection = ctx.get("connection");
			/**
			 * 适配状态自报 (2026-10-17, 路线 A): 把「设壁纸主通道」的取用结果经 host-compat 的 /api 新面（失败回落旧通道）
			 * 回传本插件**自有**端点 `bg-image/seam-state` ⇒ Node 侧写自有分片 ⇒「适配状态」卡如实降级/恢复。
			 * · **不新增"直连宿主"接触点** (ENV §一.7①): 连接 accessor 复用上一行这一处 `connection`, 本处不取第二处;
			 * · 纯旁路: 失败静默 (永不 throw / 不留未处理拒绝), 卡内既有降级面渲染仍走 cardStore, 两条路径互不影响;
			 * · 可见面零变化: 不新增 i18n 键、不新增 CSS 类名 (note 文本由 Node 侧拼); 载荷只带 `state`/`reason` 两键 (Node 侧 handler 只读这两键; `currentSection.image` 可能是 MB 级 data URL ⇒ 降级瞬间绝不塞大载荷, 否则最需要自报时反而丢报)。
			 */
			const SEAM_STATE_ENDPOINT = "bg-image/seam-state";
			/** 回传留痕 (本插件自有 localStorage 键; 只供取证, 不上屏/不进契约/不新增 i18n 与 CSS):
			 *  记录「最后一次适配状态回传」的结果 —— 成功与失败都写, 便于事后判断"回传到底发没发出、结果是什么"。
			 *  与自报主路径完全解耦: 写失败静默 (绝不影响回传, 也绝不上屏)。 */
			const SEAM_TRACE_KEY = "dsh.bg-image.seam.v1";
			function recordSeamTrace(state, reason, reply) {
				try {
					const rec = { at: Date.now(), state: state === "OK" ? "OK" : "DEGRADED" };
					if (rec.state !== "OK" && reason) rec.reason = reason;
					rec.reply = reply && reply.ok === true
						? { ok: true }
						: { code: String((reply && reply.error && reply.error.code) || "unknown") };
					localStorage.setItem(SEAM_TRACE_KEY, JSON.stringify(rec));
				} catch (e) { /* 留痕失败不影响回传主路径 */ }
			}
			function reportSeamState(state, reason) {
				try {
					const rpc = connection && connection.rpc;
					if (!rpc || typeof rpc.call !== "function") return null;
					const payload = state === "OK"
						? { state: "OK" }
						: { state: "DEGRADED", reason: reason || "unknown" };
					// 0.2.2 新面优先（与同文件 faceRpc 同口径：先 /api/<channel>/<ep>，失败回落旧通道）。
					return Promise.resolve(faceRpc(rpc, "host-compat", SEAM_STATE_ENDPOINT, payload))
						.then((r) => (r && typeof r === "object" ? r : { ok: false, error: { code: "bad-response" } }))
						.catch(() => ({ ok: false, error: { code: "transport" } }))
						.then((reply) => {
							recordSeamTrace(state, reason, reply); // 成功/失败都留痕 (见上)
							return reply;
						});
				} catch (e) {
					return null;
				}
			}
			function rpcCall(endpoint, payload) {
				const rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					// 显式降级写入 (状态面): degradeReason = 机器可读失败码; 卡内降级提示行直接渲染
					cardStore.set({ status: "DEGRADED", degradeReason: "unavailable", error: "connection 服务不可用", loaded: true, section: currentSection });
					reportSeamState("DEGRADED", "unavailable"); // 适配状态自报: 同码回传 (`missing[]` 不收运行期码, Node 侧进 note)
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "bg-image", endpoint, payload).then((result) => {
					if (result && typeof result === "object") return result;
					cardStore.set({ status: "DEGRADED", degradeReason: "bad-response", error: "响应格式异常", loaded: true, section: currentSection });
					reportSeamState("DEGRADED", "bad-response");
					return { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch((err) => {
					cardStore.set({ status: "DEGRADED", degradeReason: "transport", error: String((err && err.message) || err), loaded: true, section: currentSection });
					reportSeamState("DEGRADED", "transport");
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			/** 服务端拉取 (覆盖本地缓存); 服务端从未保存 (section=null) → 迁移 localStorage 旧设置。 */
			async function syncFromServer() {
				try {
					const res = await rpcCall("get", {});
					if (!res || !res.ok) return; // 失败: 保持本地缓存 (离线降级)
					const sv = res.value && res.value.section;
					if (sv && typeof sv === "object") {
						currentSection = sv;
						saveLocalCache(sv);
					} else {
						const local = loadLocalCache();
						if (local && Object.keys(local).length > 0) {
							// 服务端从未保存过 → 把本地旧设置一次性迁移过去 (所有浏览器统一)
							const r = await rpcCall("set", { section: local });
							currentSection = (r && r.ok && r.value && r.value.section) ? r.value.section : local;
							saveLocalCache(currentSection);
						} else {
							currentSection = {};
						}
					}
					publish();
				} catch { /* 保持本地缓存 */ }
			}
			/**
			 * 预览覆盖 (v7.6.0): 在图片列表里"选中后立刻看效果"。
			 * 只改内存里的背景 URL (publish 优先用它), **不动设置**; 刷新页面即回到原设置。
			 */
			let previewOverride = null;
			const previewStore = createSnapshotStore({ url: null });
			function setPreview(url) {
				previewOverride = url || null;
				previewStore.set({ url: previewOverride });
				publish();
			}
			function clearPreview() {
				if (!previewOverride) return;
				previewOverride = null;
				previewStore.set({ url: null });
				publish();
			}

			/** 用当前设置渲染样式 + 同步卡 store。背景层只在 URL 变化时重写 (不重复请求
			 *  背景图 → 一次刷新一张随机图); 面板层皮肤探测/滑块变化随时重写 (URL 不变
			 *  不触发新请求)。 */
			let layerEl = null;
			let photoEl = null;
			let maskEl = null;
			let vignetteEl = null;
			const publish = () => {
				const section = loadSection();
				const image = previewOverride || effectiveImage(section); // 预览优先 (v7.6.0)
				const bgCss = buildBgCss(image);
				if (bgStyleEl.textContent !== bgCss) bgStyleEl.textContent = bgCss;
				restStyleEl.textContent = buildRestCss(image, section);
				// 填充方式只切 .bgImg_photo 的显示 (不重写背景 URL, 不重复请求)
				if (photoEl) photoEl.setAttribute("data-on", fillOf(section) === "blurfill" ? "1" : "0");
				syncCardStore();
				// 背景图请求是"样式生效后"才发出的 ⇒ 立即读 /wallpaper-current 会拿到上一张;
				// 延迟 1.2s 再读 (服务端按页面 token 记账, 读到的一定是这页这张)
				window.setTimeout(() => { if (!document.hidden) refreshCurrent(); }, 1200);
			};
			/** 写一个/多个字段并生效 (本地立即生效 + 服务端持久化)。 */
			const write = (patch) => {
				// 8.0.6：首次动「壁纸磨砂」时同时落 frostSet，避免本地读侧仍按旧 blur/surfaceBlur 迁移式覆盖新值
				const p = patch && patch.frost !== void 0 ? Object.assign({}, patch, { frostSet: true }) : patch;
				saveSection(p);
				publish();
				rpcCall("set", { section: currentSection });
			};
			/** 恢复默认 (清本地 + 删服务端状态文件)。 */
			const resetAll = () => {
				clearSection();
				publish();
				rpcCall("reset", {});
			};
			/** 跨标签页同步 (另一标签页改过设置 → 重读本地缓存, 服务端值一致)。 */
			window.addEventListener("storage", (e) => {
				if (e.key !== STORE_KEY) return;
				currentSection = loadLocalCache();
				publish();
			});

			// ── 右下角壁纸介绍 (note.txt: 标题 + 正文) ──
			let creditEl = null;
			/** HTML 转义, 防止壁纸介绍文本注入 */
			function escapeHtml(s) {
				return String(s ?? "").replace(/[&<>"']/g, (c) => ({
					"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
				}[c]));
			}
			/**
			 * 当前壁纸 (v7.0.0): 读 /wallpaper-current (服务端最近一次随机结果)。
			 * 用途: ① 调试角标显示目录/文件名; ② 设置卡"当前壁纸 → 加入列表"快捷按钮。
			 * 只在 folder 模式拉取; 失败/无记录 ⇒ null (不报错, 不打扰)。
			 */
			const currentStore = createSnapshotStore({ path: null, dir: null, name: null, source: null });
			function refreshCurrent() {
				if (effectiveMode(loadSection()) !== "folder") {
					currentStore.set({ path: null, dir: null, name: null, source: null });
					return Promise.resolve(null);
				}
				return fetch("api/wallpaper/current?c=" + encodeURIComponent(PAGE_BUST), { cache: "no-store" })
					.then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
					.then((d) => {
						const v = d && d.ok ? d : null;
						currentStore.set({ path: v ? v.path : null, dir: v ? v.dir : null, name: v ? v.name : null, source: v ? v.source : null });
						return v;
					})
					.catch(() => null);
			}
			function refreshCredit() {
				if (!creditEl) return;
				const section = loadSection();
				const mode = effectiveMode(section);
				// 调试模式 (v7.0.0): folder 模式下右下角显示当前壁纸的目录 + 文件名
				// (定位"不喜欢的那张图"用); 每日壁纸仍显示壁纸介绍; 其余隐藏
				const debug = mode === "folder" && !!section.debugPath;
				creditEl.style.display = mode === "daily" || debug ? "" : "none";
				creditEl.setAttribute("data-debug", debug ? "1" : "");
				if (debug) {
					refreshCurrent().then((v) => {
						if (!creditEl) return;
						if (!v) { if (creditEl.innerHTML !== "") creditEl.innerHTML = ""; return; }
						// 调试角标: 目录 (红标) + 文件名 —— 用来定位"不喜欢的那张图"
						renderCredit(v.dir, v.name);
					});
					return;
				}
				if (mode !== "daily") return;
				// 本地缓存 (localStorage): 先立即渲染上次的文字, 不阻塞
				const cached = loadCreditCache();
				if (cached && cached.title) renderCredit(cached.title, cached.body || "");
				// 距上次成功拉取 < TTL → 直接用本地缓存, 不再请求 (服务端每天 00:10 已定时强刷)
				if (cached && Date.now() - cached.at < CREDIT_TTL) return;
				fetch("api/wallpaper/daily-meta?refresh=1", { cache: "no-store" })
					.then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
					.then((meta) => {
						if (!meta || meta.ok === false) return;
						if (!meta.title && !meta.body && !meta.note) return;
						// note.txt 结构: 首行 = 标题/版权行, 其余 = 正文段落
						const title = meta.title || meta.note?.split(/\n+/)[0] || "";
						const body = meta.body || (meta.note || "").split(/\n+/).slice(1).join("\n");
						saveCreditCache(title, body);
						renderCredit(title, body);
					})
					.catch(() => { /* 静默: 桥插件未装/暂不可用时右下角留空 */ });
			}
			/** 读本地介绍的缓存 (localStorage); 无/损坏返回 null。 */
			function loadCreditCache() {
				try {
					const raw = localStorage.getItem(CREDIT_STORE_KEY);
					if (!raw) return null;
					const p = JSON.parse(raw);
					return p && typeof p === "object" ? p : null;
				} catch {
					return null;
				}
			}
			/** 写本地介绍的缓存 (title/body + 时间戳)。 */
			function saveCreditCache(title, body) {
				try {
					localStorage.setItem(CREDIT_STORE_KEY, JSON.stringify({ title, body, at: Date.now() }));
				} catch { /* 存储不可用时静默 */ }
			}
			/** 渲染介绍 (title + body), escapeHtml 防注入。 */
			function renderCredit(title, body) {
				if (!creditEl) return;
				const titleHtml = title ? `<div class="bgImg_creditTitle">${escapeHtml(title)}</div>` : "";
				const bodyHtml = body ? `<div class="bgImg_creditBody">${escapeHtml(body)}</div>` : "";
				const html = titleHtml + bodyHtml;
				if (creditEl.innerHTML !== html) creditEl.innerHTML = html; // 5s 轮询下避免重复写 DOM
			}

			/**
			 * 8.0.5 宿主画布兜底: 应用画布容器 (整视口、自身不透明底) 的哈希类名若在升级后变化,
			 * 按几何找一次并打 data-bgimg-frame 标记 (CSS 里与 .pI_x6G_frame 同一条规则)。
			 * 只作用于 #root 下整视口的那一个容器 —— 不是按页补遮罩, 也不动内容容器;
			 * 找不到就不打标 (行为回到"宿主底色盖住壁纸", 不破坏任何交互)。
			 */
			function ensureHostCanvas() {
				try {
					if (typeof document === "undefined" || typeof getComputedStyle !== "function") return;
					if (document.querySelector(".pI_x6G_frame, [class$='_frame'], [data-bgimg-frame]")) return;
					const root = document.getElementById("root");
					if (!root) return;
					const vw = window.innerWidth || document.documentElement.clientWidth || 0;
					const vh = window.innerHeight || document.documentElement.clientHeight || 0;
					if (!vw || !vh) return;
					for (const el of root.querySelectorAll("div")) {
						const r = el.getBoundingClientRect();
						if (r.width < vw * 0.98 || r.height < vh * 0.98) continue;
						const cs = getComputedStyle(el);
						if (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent") continue;
						if (cs.backgroundImage && cs.backgroundImage !== "none") continue;
						el.setAttribute("data-bgimg-frame", "1");
						return;
					}
				} catch { /* 兜底失败不影响壁纸/遮罩 */ }
			}

			publish();

			// 背景层元素 (v7.3.0): 壁纸画在它身上, 磨砂 blur 作用在它身上 (只糊背景不糊内容)。
			// 必须是真实元素: html/body 背景上的伪元素会被 body 背景盖住 (旧 body::before 就是这么失效的)。
			try {
				// 图层栈 (同一帧插入, 不存在"壁纸先露、遮罩未上"的窗口):
				//   壁纸 .bgImg_layer (z=-3) → 清晰照片 .bgImg_photo (z=-2, 仅模糊填充) →
				//   遮罩 .bgImg_mask (z=-1) → 暗角 .bgImg_vignette (z=-1) → 内容
				//   (8.0.6-hotfix: 侧栏不再有独立 .bgImg_sideMask 层, 面板背景由侧栏元素自身画)
				const frag = document.createDocumentFragment();
				const mk = (cls, z) => {
					const el = document.createElement("div");
					el.className = cls;
					el.setAttribute("aria-hidden", "true");
					el.style.zIndex = String(z);
					frag.appendChild(el);
					return el;
				};
				layerEl = mk("bgImg_layer", -3);
				photoEl = mk("bgImg_photo", -2);
				maskEl = mk("bgImg_mask", -1);
				vignetteEl = mk("bgImg_vignette", -1);
				document.body.insertBefore(frag, document.body.firstChild);
				// 宿主画布类名换哈希时的兜底 (只针对 #root 下整视口的那一个容器, 不是按页补遮罩)
				try { ensureHostCanvas(); } catch (e) { /* 找不到就保持现状 */ }
				layerEl.classList.add("bgImg-reveal");
				photoEl.classList.add("bgImg-reveal");
				photoEl.setAttribute("data-on", fillOf(loadSection()) === "blurfill" ? "1" : "0");
			} catch { /* 插入失败只影响背景层, 不抛 */ }

			// 右下角介绍元素 (CSS 在 buildCss 里, 手机 max-width:768px 隐藏)
			creditEl = document.createElement("div");
			creditEl.className = "bgImg_credit";
			document.body.appendChild(creditEl);

			// ── 右下角介绍定位: 不遮挡输入框, 也不遮挡对话内容 ──
			// 三种模式:
			//   gutter 宽屏: 输入框固定在底部且其右侧有空位 → 介绍放进输入栏右侧,
			//               与输入框同一水平 (高度限制在输入栏内, 正文内部滚动)
			//   above  中窄屏: 输入框固定在底部但右侧没空位 → 介绍放输入框上方,
			//               同时给消息列表底部预留空间, 最后一条消息不会被盖住
			//   corner 其他 (输入框不在底部/无输入框): 右下角 bottom:10px
			/** 0.4 语义锚点优先：`data-composer-seat`（0.4 `ConversationContent.tsx` 稳定属性）；跨哈希回落 `_composerSeat` 类后缀/旧哈希 `.wSkVaW_composerSeat`。 */
			function findComposerSeat() {
				try {
					return document.querySelector("[data-composer-seat]")
						|| document.querySelector("[class$='_composerSeat'], [class*='_composerSeat ']")
						|| document.querySelector(".wSkVaW_composerSeat");
				} catch (e) { return null; }
			}
			/** 0.4 会话滚动/正文区锚点：`data-conversation-scroll` 优先；跨哈希回落 `_viewArea` 类后缀/旧哈希 `.wSkVaW_viewArea`。 */
			function findViewArea() {
				try {
					return document.querySelector("[data-conversation-scroll]")
						|| document.querySelector("[class$='_viewArea'], [class*='_viewArea ']")
						|| document.querySelector(".wSkVaW_viewArea");
				} catch (e) { return null; }
			}
			function layoutCredit() {
				if (!creditEl) return;
				const vh = window.innerHeight || document.documentElement.clientHeight;
				const vw = window.innerWidth || document.documentElement.clientWidth;
				let bottom = 10;
				let maxWidth = Math.min(46 * vw / 100, 460);
				let mode = "corner";
				let reserve = false;
				try {
					const seat = findComposerSeat();
					if (seat) {
						const r = seat.getBoundingClientRect();
						// sticky bottom:0 → 输入框底边贴住视口底
						const pinned = r.top < vh && r.bottom >= vh - 2;
						if (pinned) {
							const seatH = vh - r.top;
							const cs = getComputedStyle(seat);
							const cardMax = parseFloat(cs.getPropertyValue("--dsh-composer-card-max-width")) || 780;
							const clearance = parseFloat(cs.getPropertyValue("--dsh-composer-side-clearance")) || 16;
							const cardW = Math.min(cardMax, Math.max(0, r.width - 2 * clearance));
							const cardRight = r.left + (r.width - cardW) / 2 + cardW;
							const gutter = vw - cardRight; // 输入框右侧可用空位
							if (gutter >= 240) {
								// 宽屏: 放进输入框右侧空位 (消息列 748px 居中, 右侧留白无消息),
								// 与输入框同一水平; 正文完整显示 (不截断, CSS max-height 38vh 兜底)
								mode = "gutter";
								bottom = Math.max(10, vh - r.bottom + 10);
								maxWidth = Math.min(maxWidth, gutter - 40);
							} else {
								// 输入框上方 + 给消息列表底部预留介绍高度
								mode = "above";
								bottom = Math.max(10, seatH + 10);
								reserve = true;
							}
						}
					}
				} catch { /* 类名失效回退 corner, 不抛错 */ }
				creditEl.style.setProperty("--bgImgCreditBottom", bottom + "px");
				creditEl.style.maxWidth = mode === "gutter" ? maxWidth + "px" : "";
				creditEl.setAttribute("data-credit-mode", mode);
				// above 模式: 消息列表底部预留介绍高度, 避免遮挡最后一条消息
				const view = findViewArea();
				if (view) {
					const visible = creditEl.style.display !== "none"
						&& getComputedStyle(creditEl).display !== "none"; // 兼容手机 CSS 隐藏
					const h = visible ? creditEl.getBoundingClientRect().height : 0;
					view.style.paddingBottom = reserve && visible && h > 0 ? h + 12 + "px" : "";
				}
			}
			let creditObserver = null;
			function attachCreditObserver() {
				if (typeof ResizeObserver === "undefined") return;
				const seat = findComposerSeat();
				// 已绑定且节点仍在文档中 → 不用重绑
				if (!seat || (creditObserver && creditObserver._seat && creditObserver._seat.isConnected)) return;
				if (creditObserver) creditObserver.disconnect();
				creditObserver = new ResizeObserver(layoutCredit); // 输入框多行展开/收起时重算
				creditObserver.observe(seat);
				creditObserver._seat = seat;
				layoutCredit();
			}
			// 聊天视图切换 (React 重挂载) / 输入框高度变化时重算
			if (typeof MutationObserver !== "undefined") {
				new MutationObserver(() => attachCreditObserver())
					.observe(document.body, { childList: true, subtree: true });
			}
			// 介绍内容加载后 (标题/正文) 高度变化也要重算
			if (typeof ResizeObserver !== "undefined") {
				new ResizeObserver(layoutCredit).observe(creditEl);
			}
			window.addEventListener("resize", layoutCredit);
			layoutCredit();
			// 8.0.6-hotfix: 侧栏折叠/手机抽屉开合只改 transform/width (无 DOM 变更), 原 900ms 轮询会让遮罩洞明显滞后;
			// 改为 200ms 轮询 + 交互/过渡期间逐帧跟随 (过渡结束补一次终值)。


			refreshCredit();
			// 不再轮询 /wallpaper-current: 它返回的是"服务端最近一次随机"(别的标签页也会改),
			// 轮询会让调试角标/快捷按钮指向别人那张图。背景只在"本页重新发布"时才换
			// (publish → refreshCurrent, 见上), 所以按需刷新即可。
			// 跨标签页/窗口焦点时刷新 (每日换图) + 重新避让; 用本地缓存时间戳判断, 不每次请求
			window.addEventListener("focus", () => {
				const cached = loadCreditCache();
				if (!cached || Date.now() - cached.at > CREDIT_TTL) refreshCredit();
				refreshCurrent(); // 回到窗口时补一次"当前壁纸"(仍只在 folder 模式取)
				layoutCredit();
			});

			// 服务端拉取 (异步, 不阻塞首屏; 首屏先用 localStorage 缓存渲染)
			syncFromServer();

			// ── 壁纸源 (服务端) 配置控制器: dsh-bing-wallpaper /wallpaper-lists RPC ──
			const wpCfg = createWallpaperCfg(connection);
			// ── 图片列表控制器 (v7.0.0): 黑名单/收藏夹/自定义列表 ──
			const listsStore = createListsStore(connection);

			/** 8.1.0 宿主目录选择器: 桌面壳优先 preload (窗口绑定原生面板), 普通 Web 回落 uiWorkspace.pickDirectory。
			 *  返回 { path, error }: path=null 且 error="" = 用户取消; error 非空 = 当前环境不可用 (远程/无后端)。 */
			const pickDirectory = async () => {
				try {
					const desktop = typeof globalThis !== "undefined" ? globalThis.__DSH_DIRECTORY_PICKER__ : undefined;
					if (desktop && typeof desktop.pick === "function") {
						const picked = await desktop.pick();
						return { path: typeof picked === "string" ? picked : null, error: "" };
					}
				} catch (e) { /* preload 失败 ⇒ 回落 Host 选择器 */ }
				try {
					const ui = typeof ctx.get === "function" ? ctx.get("uiWorkspace") : null;
					if (ui && typeof ui.pickDirectory === "function") {
						const picked = await ui.pickDirectory();
						return { path: typeof picked === "string" ? picked : null, error: "" };
					}
					return { path: null, error: "missing" };
				} catch (e) {
					return { path: null, error: String((e && e.message) || e) };
				}
			};

			/** 注入给「壁纸」卡的操作。 */
			const actions = {
				setField: (field, value) => {
					// 面板磨砂复用旧键 surfaceBlur; 旧键同时是 frost 的迁移来源 (frostSet=false 时按 sqrt(blur²+surfaceBlur²) 算)
					// ⇒ 调面板磨砂时一并写当前 frost 冻结, 避免把「壁纸磨砂」也带变 (服务端收到 frost 即置 frostSet)。
					if (field === "surfaceBlur") write({ surfaceBlur: value, frost: frostOf(loadSection()) });
					else write({ [field]: value });
					// 模式/文件夹相关字段变更时, 背景图已换, 联动刷新右下角介绍 (文件名/标题)
					if (field === "mode" || field === "strategy" || field === "folderPath" || field === "intervalMin" || field === "source" || field === "debugPath") refreshCredit();
				},
				setImage: (value) => {
					write({ image: value });
				},
				reset: () => {
					resetAll();
				},
				preview: (patch) => {
					// 预览：只改样式，不持久化 (滑块只影响遮罩/侧栏/壁纸滤镜, 背景层 URL 不变不重写)
					const current = loadSection();
					const merged = Object.assign({}, current, patch);
					if (patch && patch.frost !== void 0) merged.frostSet = true;
					const image = previewOverride || effectiveImage(merged);
					const bgCss = buildBgCss(image);
					if (bgStyleEl.textContent !== bgCss) bgStyleEl.textContent = bgCss;
					restStyleEl.textContent = buildRestCss(image, merged);
					if (photoEl) photoEl.setAttribute("data-on", fillOf(merged) === "blurfill" ? "1" : "0");
				}
			};

			// 配置卡 (plugins.bundle.config, 插件详情页配置段) 与左栏页共用同一组件:
			// P3 路线 B 纵向表单卡; 设置经 /bg-image RPC 服务端持久化, 所有浏览器统一
			const cardInjected = () => Object.assign({
				pickDirectory,
				hooks: {
					bgImage: cardStore,
					wallpaperCfg: wpCfg.store,
					lists: listsStore.store,
					current: currentStore,
					preview: previewStore
				},
				setPreview,
				clearPreview,
				deleteImage: (p) => listsStore.remove(p),
				saveWallpaperCfg: wpCfg.save,
				resetWallpaperCfg: wpCfg.reset,
				saveLists: listsStore.save,
				refreshCurrent
			}, actions);
			injectSettingsKernelCss();
			injectPageCss();
			ctx.effect(() => ctx.locale.register(PANEL_NS, PANEL_DICT), "ui-bg-image: panel dictionaries");
			const entryRuntime = createEntryRuntime(ctx, (key) => { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } });
			const BgEntrySwitch = makeEntrySwitch(entryRuntime);
			const BgImageCardWrapped = makeEntryCard(entryRuntime, BgImageCard, BgEntrySwitch);
			const thisPage = makePanelPage(entryRuntime, BgImageCardWrapped, BgImageIcon);
			syncSidebarEntry(ctx, entryRuntime, { id: PP_PANEL_ID, order: PP_PANEL_ORDER, ns: PANEL_NS, icon: BgImageIcon, menuRow: makeEntryMenuRow(BgImageIcon, ctx) });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-bg-image", label: "壁纸", order: 35,
				get: function () { var st = entryRuntime.get(); return !!(st && st.ui && st.ui.sidebarEntry === true); },
				subscribe: function (cb) { return entryRuntime.subscribe(cb); },
				load: function () { return entryRuntime.refresh(); },
				set: function (on) { return entryRuntime.save({ sidebarEntry: on === true }); }
			});
			// 2026-12-28（8.1.28）详情页配置项下线：不再注册 plugins.bundle.config；左栏页与入口开关原分工不变。

			// ── 左侧栏入口 + 独立页面 (v7.4.0) ──
			// 图标进 sidebar.panellist, 页面进 main (key 与图标 id 一致, 宿主按此配对)。
			// 与设置卡共用 cardInjected ⇒ 同一份 store/操作, 两个入口天然同步。
			try {
				ctx.slots.inject("main", () => ctx.slots.register({
					name: "main",
					key: PANEL_ID,
					locale: NS,
					inject: cardInjected
				}, thisPage));
			} catch (e) { /* main 槽不可用: 只要设置卡 */ }
			// panellist 注册改由 syncSidebarEntry 按 ui.sidebarEntry 运行期注册/注销（2026-11-27 插件统一优化）
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "ui-bg-image: settings card dictionaries");
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
