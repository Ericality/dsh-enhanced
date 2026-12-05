/**
 * dsh-host-compat · 旧内核弹层定位修复（anchor-fix）
 *
 * 目标：当浏览器不支持 CSS Anchor Positioning（如 macOS 15 / iOS 18 的 Safari）时，
 * 把 DSH rc.5 的 portal 弹层（模型/推理菜单、账号「更多」菜单、命令菜单、右键菜单等）
 * 按触发元素的位置摆回去，替代宿主 CSS 里失效的 anchor() 声明。
 *
 * 版本适配：只对 0.2.2-rc.5 生效（由 host-compat 宿主侧按版本门控决定是否下发本脚本）；
 * 后续版本若菜单结构变化，默认关闭并重新适配。
 *
 * 约束：
 * - 只在检测到内核不支持锚点定位时启动（支持的原生浏览器零影响）。
 * - 不改宿主 CSS/JS；只对识别出的弹层元素写内联 left/top/right/bottom（!important）。
 * - 永不 throw；识别不了就保持原样（与未修复时一致，不制造更坏的位置）。
 * - 子菜单与插件自定义浮层暂不接管（宿主 rc.5 的 portal 主菜单优先）。
 */
(function () {
  "use strict";
  var VERSION = "0.1.13";
  var GAP = 4;
  var MARGIN = 12;

  function log(msg) {
    try { if (window.__DSH_HC_ANCHOR_FIX_DEBUG__) console.info("[host-compat anchor-fix] " + msg); } catch (e) {}
  }

  function supported() {
    try {
      return Boolean(
        window.CSS && CSS.supports && CSS.supports("position-anchor", "--x") && CSS.supports("top", "anchor(bottom)")
      );
    } catch (e) {
      return true;
    }
  }
  if (supported() && !window.__DSH_HC_FORCE_ANCHOR_FIX__) return;
  if (window.__DSH_HC_ANCHOR_FIX__) return;
  window.__DSH_HC_ANCHOR_FIX__ = { version: VERSION, panels: 0, ticks: 0 };

  // ---------- 触发元素 ----------
  /** 当前打开的菜单触发元素：宿主 Menu 会给触发器 aria-haspopup=menu + aria-expanded=true */
  function findTrigger() {
    try {
      var list = document.querySelectorAll('[aria-haspopup="menu"][aria-expanded="true"]');
      if (list.length) return list[list.length - 1];
      var dlg = document.querySelectorAll('[aria-haspopup="dialog"][aria-expanded="true"]');
      if (dlg.length) return dlg[dlg.length - 1];
    } catch (e) {}
    return null;
  }

  // ---------- 弹层识别 ----------
  function isPanel(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.getAttribute("data-anchor-fix") === "skip") return false;
    // rc.5 的 portal 菜单：带 data-anchor-side（通用 Menu 的 portal 分支）
    if (el.hasAttribute && el.hasAttribute("data-anchor-side")) return true;
    // 模型/推理菜单：无 data-anchor-side，但 role=menu 且类名含 _menu
    if (el.getAttribute && el.getAttribute("role") === "menu") {
      var cls = String(el.className || "");
      if (/(^|\s)_?[A-Za-z0-9_-]*_menu(\s|$)/.test(cls) || /_menu\b/.test(cls)) return true;
    }
    return false;
  }

  function collectPanels(rootNode, out) {
    try {
      if (!rootNode || rootNode.nodeType !== 1) return;
      if (isPanel(rootNode)) out.push(rootNode);
      var nodes = rootNode.querySelectorAll ? rootNode.querySelectorAll("[data-anchor-side],[role=menu]") : [];
      for (var i = 0; i < nodes.length; i++) if (isPanel(nodes[i])) out.push(nodes[i]);
    } catch (e) {}
  }

  // ---------- 定位计算 ----------
  function rectOf(el) {
    try { return el.getBoundingClientRect(); } catch (e) { return null; }
  }

  function viewportSize() {
    var vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    return { w: vw || window.innerWidth || 0, h: vh || window.innerHeight || 0 };
  }

  function clamp(value, min, max) {
    if (max < min) return min;
    return Math.max(min, Math.min(max, value));
  }

  function setBox(el, box) {
    try {
      var s = el.style;
      s.setProperty("position", "fixed", "important");
      s.setProperty("left", Math.round(box.left) + "px", "important");
      s.setProperty("top", Math.round(box.top) + "px", "important");
      s.setProperty("right", "auto", "important");
      s.setProperty("bottom", "auto", "important");
      s.setProperty("align-self", "auto", "important");
      s.setProperty("justify-self", "auto", "important");
      s.setProperty("margin", "0", "important");
    } catch (e) {}
  }

  /** 判断面板的布局意图：侧向（bottom/top/right）+ 对齐（start/end）+ 间距 */
  function intentOf(panel) {
    var side = String(panel.getAttribute("data-anchor-side") || "").trim();
    var align = String(panel.getAttribute("data-anchor-align") || "").trim();
    var match = panel.hasAttribute("data-match-anchor-width");
    if (side) return { side: side, align: align || "start", gap: GAP, matchWidth: match };
    // 模型/推理菜单（rc.5）：贴在触发器上方、右对齐、间距 8（与其 CSS 一致）
    var cls = String(panel.className || "");
    if (/_7KE1Ra_menu\b/.test(cls) || /_menu\b/.test(cls)) {
      return { side: "top", align: "end", gap: 8, matchWidth: false };
    }
    return { side: "bottom", align: "start", gap: GAP, matchWidth: match };
  }

  function placePanel(panel) {
    var trigger = panel.__hcTrigger || null;
    if (!trigger || !trigger.isConnected) trigger = findTrigger();
    if (!trigger) return false;
    panel.__hcTrigger = trigger;
    var t = rectOf(trigger);
    if (!t || t.width === 0 && t.height === 0) return false;
    var pr = rectOf(panel);
    if (!pr) return false;
    var vp = viewportSize();
    var plan = intentOf(panel);
    var w = pr.width, h = pr.height;
    var flip = false;

    // 主方向：优先按意图，越界则翻转
    if (plan.side === "bottom") {
      var top = t.bottom + plan.gap;
      if (top + h > vp.h - MARGIN) {
        var above = t.top - plan.gap - h;
        if (above >= MARGIN) { top = above; flip = true; } else { top = Math.max(MARGIN, vp.h - MARGIN - h); }
      }
      var left = plan.align === "end" ? t.right - w : t.left;
      if (plan.matchWidth) panel.style.setProperty("min-width", Math.round(t.width) + "px", "important");
      setBox(panel, { left: clamp(left, MARGIN, vp.w - MARGIN - w), top: clamp(top, MARGIN, vp.h - MARGIN - h) });
    } else if (plan.side === "top") {
      var top2 = t.top - plan.gap - h;
      if (top2 < MARGIN) {
        var below = t.bottom + plan.gap;
        if (below + h <= vp.h - MARGIN) { top2 = below; flip = true; } else { top2 = MARGIN; }
      }
      var left2 = plan.align === "end" ? t.right - w : t.left;
      setBox(panel, { left: clamp(left2, MARGIN, vp.w - MARGIN - w), top: clamp(top2, MARGIN, vp.h - MARGIN - h) });
    } else if (plan.side === "right") {
      var left3 = t.right + plan.gap;
      if (left3 + w > vp.w - MARGIN) left3 = Math.max(MARGIN, t.left - plan.gap - w);
      setBox(panel, { left: clamp(left3, MARGIN, vp.w - MARGIN - w), top: clamp(t.top, MARGIN, vp.h - MARGIN - h) });
    } else {
      setBox(panel, { left: clamp(t.left, MARGIN, vp.w - MARGIN - w), top: clamp(t.bottom + plan.gap, MARGIN, vp.h - MARGIN - h) });
    }
    panel.setAttribute("data-hc-anchor-fix", flip ? "1" : "2");
    window.__DSH_HC_ANCHOR_FIX__.panels++;
    log("placed side=" + plan.side + " align=" + plan.align + " trigger=" + (trigger.getAttribute("aria-label") || trigger.className));
    return true;
  }

  // ---------- 扫描/维护 ----------
  var tracked = new Set();

  function scan() {
    try {
      var found = [];
      collectPanels(document.body, found);
      for (var i = 0; i < found.length; i++) {
        var panel = found[i];
        if (panel.getAttribute("data-anchor-fix") === "skip") continue;
        if (!tracked.has(panel)) tracked.add(panel);
        if (!placePanel(panel)) log("no-trigger for " + String(panel.className).slice(0, 40));
      }
    } catch (e) {}
  }

  function refresh() {
    try {
      var alive = false;
      tracked.forEach(function (panel) {
        if (!panel.isConnected) { tracked.delete(panel); return; }
        alive = true;
        placePanel(panel);
      });
      window.__DSH_HC_ANCHOR_FIX__.ticks++;
    } catch (e) {}
  }

  var scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    try {
      requestAnimationFrame(function () { scheduled = false; scan(); });
    } catch (e) { scheduled = false; scan(); }
  }

  try {
    var mo = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === "childList" && (r.addedNodes.length || r.removedNodes.length)) { scheduleScan(); break; }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}

  try {
    document.addEventListener("scroll", function () { refresh(); }, true);
    window.addEventListener("resize", function () { refresh(); });
    window.addEventListener("orientationchange", function () { refresh(); });
  } catch (e) {}

  // 初次与周期性兜底（弹层动画结束后尺寸才稳定）
  scheduleScan();
  setInterval(refresh, 250);

  log("installed v" + VERSION);
})();
