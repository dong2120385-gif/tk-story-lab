//#region lib/native-workflow-return-sync.ts
function e(e, t) {
	let n = new Map((Array.isArray(e) ? e : []).map((e) => [String(e.id), e]));
	for (let e of t || []) {
		let t = n.get(String(e.id));
		(!t || String(e.updatedAt || "") >= String(t.updatedAt || "")) && n.set(String(e.id), {
			...t,
			...e
		});
	}
	let r = new Set((t || []).filter((e) => e.selected).map((e) => String(e.shotId)));
	return [...n.values()].map((e) => r.has(String(e.shotId)) && !(t || []).some((t) => String(t.id) === String(e.id) && t.selected) ? {
		...e,
		selected: !1
	} : e);
}
function t(e, t, n = {}) {
	let r = n.host || window, i = n.document || document, a = n.fetch || fetch, o = !1, s = !1, c, l = null, u, d = 0, f = (e) => {
		r.clearTimeout(c), o || (c = r.setTimeout(p, e));
	};
	async function p() {
		if (o || s) return;
		if (i.hidden) {
			f(15e3);
			return;
		}
		s = !0, l = new AbortController();
		let n = r.setTimeout(() => l?.abort(), 25e3), c = 5e3;
		try {
			let n = await a("/api/runninghub/native-workflow?returns=" + encodeURIComponent(e), {
				credentials: "same-origin",
				cache: "no-store",
				signal: l.signal
			});
			if (!n.ok) throw Error("Return snapshot unavailable");
			let r = await n.json();
			if (o) return;
			if (typeof r.revision != "string" || !Number.isFinite(r.count)) throw Error("Invalid return snapshot");
			if ((u === void 0 ? r.count > 0 : u !== r.revision) && await t(r), o) return;
			u = r.revision, d = 0, c = r.pending ? 5e3 : 15e3;
		} catch {
			d++, c = Math.min(6e4, 5e3 * 2 ** Math.min(d, 4));
		} finally {
			r.clearTimeout(n), s = !1, l = null, o || f(c);
		}
	}
	let m = () => {
		i.hidden || (r.clearTimeout(c), p());
	};
	return i.addEventListener("visibilitychange", m), r.addEventListener("focus", m), p(), () => {
		o = !0, r.clearTimeout(c), l?.abort(), i.removeEventListener("visibilitychange", m), r.removeEventListener("focus", m);
	};
}
//#endregion
//#region lib/official-canvas-agent.ts
var n = "https://www.runninghub.cn/project/canvas/2112594276442865666";
function r(e, t) {
	let r = e.ownerDocument, i = r.defaultView, a = "", o = !1, s = !1, c = {}, l = {}, u = null, d = (e, t = "", n = "") => {
		let i = r.createElement(e);
		return i.textContent = t, n && (i.className = n), i;
	}, f = (e, ...t) => {
		for (let n of t) e.appendChild(n);
	}, p = d("div", "", "tk-ru-agent"), m = d("style");
	m.textContent = "\n .tk-ru-launcher{position:fixed;right:24px;bottom:104px;z-index:9990;border:1px solid #697c42;border-radius:22px;background:#233017;color:#e8ffae;padding:12px 18px;font:600 14px/1.3 system-ui;cursor:pointer}\n .tk-ru-mask{position:fixed;inset:0;z-index:20000;background:#0009;display:flex;justify-content:flex-end;padding:16px}.tk-ru-mask[hidden]{display:none}\n .tk-ru-panel{background:#151819;color:#eee;border:1px solid #4b5051;border-radius:14px;display:flex;flex-direction:column;width:min(780px,100%);height:100%;overflow:hidden;font:14px/1.6 system-ui}.tk-ru-panel *{box-sizing:border-box}\n .tk-ru-bar{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #34393b}.tk-ru-bar strong{margin-right:auto;font-size:17px}.tk-ru-panel button{padding:8px 12px;border:1px solid #51595a;border-radius:8px;background:#262c2e;color:#eee;cursor:pointer;font:inherit}.tk-ru-panel button:disabled{opacity:.45;cursor:wait}.tk-ru-panel button.tk-ru-primary{background:#d7ee9c;color:#18220f;border-color:#d7ee9c;font-weight:650}\n .tk-ru-note,.tk-ru-status{margin:0;padding:8px 18px;color:#b8c3ba;font-size:12px}.tk-ru-status{color:#d8efaa;white-space:pre-wrap}.tk-ru-connect{margin:8px 18px;padding:14px;background:#202728;border-radius:10px}.tk-ru-connect[hidden]{display:none}.tk-ru-connect summary{cursor:pointer}.tk-ru-connect p{color:#bac4c0;font-size:12px}.tk-ru-connect a{color:#d8efaa}.tk-ru-panel input,.tk-ru-panel textarea{width:100%;border:1px solid #536057;border-radius:8px;background:#101514;color:#eee;padding:10px;font:inherit}.tk-ru-connect button{margin:8px 8px 0 0}\n .tk-ru-log{flex:1;min-height:80px;overflow:auto;padding:12px 18px;overscroll-behavior:contain}.tk-ru-msg{white-space:pre-wrap;overflow-wrap:anywhere;background:#202727;padding:12px 14px;border-radius:10px;margin:0 0 12px}.tk-ru-msg[data-role=user]{background:#2c3824;margin-left:30px}.tk-ru-msg-label{display:block;color:#bdd289;font-size:11px;margin-bottom:5px}.tk-ru-diff{border:1px solid #64774a;border-radius:10px;padding:14px;margin-bottom:14px}.tk-ru-diff pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;font:13px/1.6 system-ui;background:#0e1512;padding:10px;border-radius:6px}.tk-ru-diff button{margin-right:8px}.tk-ru-compose{display:grid;gap:10px;padding:14px 18px;border-top:1px solid #34393b}.tk-ru-compose textarea{height:90px;resize:vertical}.tk-ru-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.tk-ru-actions small{color:#b8c3ba;margin-right:auto}.tk-ru-panel :focus-visible{outline:2px solid #d6ff75;outline-offset:2px}@media(max-width:700px){.tk-ru-mask{padding:0}.tk-ru-panel{border-radius:0;width:100%}.tk-ru-launcher{right:14px}.tk-ru-bar{padding:12px}.tk-ru-bar strong{font-size:15px}}\n ";
	let h = d("button", "✦ TK 分镜助手", "tk-ru-launcher");
	h.type = "button", h.setAttribute("aria-expanded", "false");
	let g = d("div", "", "tk-ru-mask");
	g.hidden = !0;
	let _ = d("section", "", "tk-ru-panel");
	_.setAttribute("role", "dialog"), _.setAttribute("aria-modal", "true"), _.setAttribute("aria-label", "TK 分镜助手");
	let v = d("header", "", "tk-ru-bar"), y = d("strong", "TK 分镜助手 · 当前分镜");
	f(v, y);
	let b = (e, t, n = !1) => {
		let r = d("button", e, n ? "tk-ru-primary" : "");
		return r.type = "button", r.onclick = t, r;
	}, x = d("p", "正在读取当前分集…", "tk-ru-status");
	x.setAttribute("role", "status");
	let S = d("details", "", "tk-ru-connect"), C = d("summary", "连接分镜助手"), w = d("p", "首次连接时需要登录授权。授权加密保存在服务器；不会放入浏览器存储或发给模型。失效后可重新连接。"), T = d("a", "打开登录授权");
	T.href = n, T.target = "_blank", T.rel = "noopener noreferrer";
	let E = d("input");
	E.type = "password", E.autocomplete = "off", E.placeholder = "登录授权（仅首次连接）", E.setAttribute("aria-label", "登录授权"), f(S, C, w, T, E, b("连接并验证", () => void z(async () => {
		await F({
			action: "connect",
			token: E.value
		}), E.value = "", await R(), S.open = !1;
	})), b("断开授权", () => void z(async () => {
		await F({ action: "disconnect" }), E.value = "", await R();
	})));
	let D = d("div", "", "tk-ru-log");
	D.setAttribute("aria-label", "分镜对话与修改方案");
	let O = d("form", "", "tk-ru-compose"), k = d("textarea");
	k.placeholder = "例如：读取当前分镜，检查 1-1 到 1-2 的动作衔接，并提出修改。", k.setAttribute("aria-label", "给 TK 分镜助手的要求");
	let A = d("div", "", "tk-ru-actions"), j = d("small", "只读写当前分集 · 分镜正文 / 时长"), M = d("button", "发送", "tk-ru-primary");
	M.type = "submit", f(A, j, b("读取当前分镜", () => {
		k.value = "请先读取当前分集的真实分镜，概述相邻镜头的动作、空间方向和声音衔接问题。", k.focus();
	}), M), f(O, k, A);
	let N = d("p", "TK 分镜助手可读取当前分镜。修改先显示对比，应用后保存并同步到分镜页。", "tk-ru-note");
	function P() {
		g.hidden = !0, h.setAttribute("aria-expanded", "false"), u?.focus();
	}
	f(v, b("连接设置", () => {
		S.open = !S.open;
	}), b("收起", P)), f(_, v, N, x, S, D, O), f(g, _), f(p, m, h, g), f(e, p);
	async function F(e) {
		let t = await fetch("/api/runninghub/official-agent" + (e ? "" : "?episodeId=" + encodeURIComponent(a)), {
			method: e ? "POST" : "GET",
			credentials: "same-origin",
			cache: "no-store",
			...e ? {
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					...e,
					episodeId: a
				})
			} : {},
			signal: AbortSignal.timeout(25e4)
		}), n = await t.json();
		if (!t.ok) throw Error(n.error || "分镜助手请求失败");
		return n;
	}
	function I() {
		if (s) return;
		D.replaceChildren();
		for (let e of c.messages || []) {
			let t = d("article", "", "tk-ru-msg");
			t.dataset.role = e.role, f(t, d("span", e.role === "user" ? "你" : e.role === "system" ? "TK 保存记录" : "TK 分镜助手", "tk-ru-msg-label"), d("span", String(e.text))), f(D, t);
		}
		(c.messages || []).length || f(D, d("p", "从这里直接读取和修改当前分集的分镜。原有分镜 Agent 仍保留在页面上。"));
		let e = c.pending;
		if (e) {
			let t = d("section", "", "tk-ru-diff");
			f(t, d("strong", "镜头 " + e.shotId + " · 修改对比"));
			for (let n of e.diff) f(t, d("p", n.field), d("small", "修改前"), d("pre", String(n.before ?? "")), d("small", "修改后"), d("pre", String(n.after ?? "")));
			e.status === "pending" ? f(t, b("应用到当前分镜", () => void B(e.id, !0), !0), b("拒绝修改", () => void B(e.id, !1))) : f(t, d("p", "保存状态：" + e.status + "。结果尚未确认，已停止重复写入。")), f(D, t);
		}
		let t = c.lastEdit;
		t?.status === "applied" && f(D, b("撤销上次修改", () => void z(async () => L(await F({
			action: "undo",
			proposalId: t.id
		}))))), c.blocked && f(D, b("核对上次保存结果", () => void z(async () => L(await F({ action: "reconcile" }))))), M.disabled = o || !c.connected || !!c.blocked || !!e, k.disabled = o, D.scrollTop = D.scrollHeight;
	}
	function L(e) {
		c = {
			...c,
			...e
		}, I(), e.changed && i.dispatchEvent(new CustomEvent("tk-ru-storyboard-changed", { detail: { episodeId: a } })), x.textContent = e.warning || "当前分集 " + a + " · " + (c.connected ? "助手已连接" : "助手未连接，请完成一次性授权");
	}
	async function R() {
		L(await F()), S.open = !c.connected, C.textContent = c.connected ? "已连接 · 账号尾号 " + c.accountSuffix : "连接分镜助手";
	}
	async function z(e) {
		if (!(o || s)) {
			o = !0, x.textContent = "正在处理，请勿重复提交…", I();
			try {
				await e();
			} catch (e) {
				if (!s) {
					try {
						a && (c = {
							...c,
							...await F()
						});
					} catch {}
					x.textContent = e instanceof Error ? e.message : "请求失败";
				}
			} finally {
				o = !1, s || I();
			}
		}
	}
	async function B(e, t) {
		await z(async () => L(await F({
			action: "decide",
			proposalId: e,
			approve: t
		})));
	}
	O.onsubmit = (e) => {
		if (e.preventDefault(), !k.value.trim() || o || !c.connected) return;
		let t = k.value;
		z(async () => {
			L(await F({
				action: "chat",
				message: t
			})), k.value = "";
		});
	}, h.onclick = () => {
		u = r.activeElement, g.hidden = !1, h.setAttribute("aria-expanded", "true"), z(async () => {
			if (l = await t.getContext(), a = String(l.episodeId || ""), !/^\d{1,24}$/.test(a)) throw Error("请从已保存的分镜页打开 TK 分镜助手");
			y.textContent = "TK 分镜助手 · " + (l.title || "当前分集"), await R();
		});
	};
	let V = (e) => {
		if (!g.hidden && (e.key === "Escape" && (e.preventDefault(), P()), e.key === "Tab")) {
			let t = [..._.querySelectorAll("button:not(:disabled),a,input,textarea,summary")].filter((e) => e.getClientRects().length), n = t[0], i = t.at(-1);
			e.shiftKey && r.activeElement === n ? (e.preventDefault(), i?.focus()) : !e.shiftKey && r.activeElement === i && (e.preventDefault(), n?.focus());
		}
	};
	return r.addEventListener("keydown", V), t.initialOpen && h.click(), () => {
		s = !0, E.value = "", r.removeEventListener("keydown", V), p.remove();
	};
}
//#endregion
//#region lib/native-official-agent.ts
function i() {
	let e, t = "", n = !1;
	function i() {
		n = !1;
		let i = location.pathname.match(/\/projects\/(\d+)\/episodes\/(\d+)\/studio\/?$/), a = new URLSearchParams(location.search).get("step"), o = i && a === "storyboard" ? i[2] : "";
		o !== t && (e?.(), e = void 0, t = o, o && (e = r(document.body, {
			storageKey: "tk-ru-agent-canvas:" + o,
			getContext: async () => {
				let e = await fetch("/api/runninghub/official-agent/context?episodeId=" + encodeURIComponent(o), {
					credentials: "same-origin",
					cache: "no-store",
					signal: AbortSignal.timeout(2e4)
				}), t = await e.json();
				if (!e.ok) throw Error(t.error || "分镜读取失败");
				return t;
			}
		})));
	}
	let a = () => {
		n || (n = !0, requestAnimationFrame(i));
	}, o = new MutationObserver(a);
	return o.observe(document.body, {
		subtree: !0,
		childList: !0
	}), window.addEventListener("popstate", a), i(), () => {
		o.disconnect(), window.removeEventListener("popstate", a), e?.();
	};
}
//#endregion
//#region lib/native-white-label.ts
var a = "tk-native-white-label";
function o() {
	if (document.getElementById(a)) return;
	let e = document.createElement("style");
	e.id = a, e.textContent = ".acb-user-logo{display:none!important}.acb-brand.tk-brand{display:inline-flex!important;align-items:center!important;gap:8px!important;text-decoration:none!important;color:#f5f5f5!important}.tk-brand__mark{display:inline-flex;align-items:center;justify-content:center;min-width:38px;height:30px;padding:0 7px;border:2px solid currentColor;border-radius:3px;font:800 17px/1 system-ui,sans-serif;letter-spacing:-.5px;box-sizing:border-box}.tk-brand__word{font:800 22px/1 system-ui,sans-serif;letter-spacing:-.8px}", document.head.append(e);
}
function s() {
	for (let e of document.querySelectorAll("a.acb-brand")) {
		if (e.dataset.tkWhiteLabel === "1") continue;
		e.dataset.tkWhiteLabel = "1", e.classList.add("tk-brand"), e.href = "/rh-native/zh-cn/ai-comic", e.setAttribute("aria-label", "TK STORY"), e.replaceChildren();
		let t = document.createElement("span"), n = document.createElement("span");
		t.className = "tk-brand__mark", t.textContent = "TK", n.className = "tk-brand__word", n.textContent = "STORY", e.append(t, n);
	}
}
function c() {
	document.querySelectorAll(".acb-user-logo").forEach((e) => e.remove());
}
var l = [
	[/RunningHub\s*RH剧场/gi, "TK STORY"],
	[/RH\s*STORY/gi, "TK STORY"],
	[/RHSTORY/gi, "TK STORY"],
	[/RU\s*官方\s*Agent/gi, "TK 分镜助手"],
	[/RU\s*Agent/gi, "TK 分镜助手"],
	[/RU\s*官方/gi, "TK"],
	[/RHTV/gi, "会员"],
	[/RH\s*Enhanced/gi, "H3 Enhanced"],
	[/RunningHub/gi, "TK"]
];
function u() {
	let e = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), t;
	for (; t = e.nextNode();) {
		let e = t.parentElement;
		if (!e || e.closest("script,style,textarea,input,[contenteditable=\"true\"]")) continue;
		let n = t.nodeValue || "", r = n;
		for (let [e, t] of l) r = r.replace(e, t);
		r !== n && (t.nodeValue = r);
	}
}
function d() {
	document.title = "TK STORY · 视频创作", o(), s(), c(), u();
}
function f() {
	let e = !1;
	d(), new MutationObserver(() => {
		e || (e = !0, requestAnimationFrame(() => {
			e = !1, d();
		}));
	}).observe(document.documentElement, {
		childList: !0,
		subtree: !0,
		characterData: !0
	});
}
//#endregion
//#region lib/native-auto-recognition.ts
var p = ".shot-mention-input__para[role=\"textbox\"][contenteditable=\"true\"]", m = ".shot-mention-input", h = ".shot-mention-input__reset-btn", g = 900, _ = /* @__PURE__ */ new WeakMap(), v = /* @__PURE__ */ new WeakMap(), y = /* @__PURE__ */ new WeakSet();
function b(e) {
	return (e.innerText || e.textContent || "").replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n").trim();
}
function x(e) {
	let t = e.closest(m)?.querySelector(h);
	return t?.textContent?.trim() === "智能识别" ? t : null;
}
function S(e) {
	return !e.disabled && e.getAttribute("aria-disabled") !== "true" && e.getClientRects().length > 0;
}
function C(e) {
	let t = _.get(e);
	t !== void 0 && window.clearTimeout(t), _.set(e, window.setTimeout(() => {
		if (_.delete(e), !e.isConnected || y.has(e)) return;
		let t = b(e), n = x(e);
		!t || t === v.get(e) || !n || !S(n) || (v.set(e, t), n.click(), window.dispatchEvent(new CustomEvent("tk-auto-recognition", { detail: { status: "triggered" } })));
	}, g));
}
function w(e) {
	let t = e.target;
	return t instanceof HTMLElement ? t.closest(p) : null;
}
function T() {
	document.addEventListener("compositionstart", (e) => {
		let t = w(e);
		t && y.add(t);
	}, !0), document.addEventListener("compositionend", (e) => {
		let t = w(e);
		t && (y.delete(t), C(t));
	}, !0), document.addEventListener("input", (e) => {
		let t = w(e);
		t && !y.has(t) && C(t);
	}, !0), document.addEventListener("change", (e) => {
		let t = w(e);
		t && C(t);
	}, !0);
}
//#endregion
//#region lib/agnes-session.ts
var E;
function D() {
	return E ||= fetch("/api/pavo", {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ action: "image-session" }),
		cache: "no-store"
	}).then(async (e) => {
		if (!e.ok) {
			let t = await e.json();
			throw Error(t.error || "请先到 Pavo 生图页连接账号");
		}
	}).catch((e) => {
		throw E = void 0, e;
	}), E;
}
//#endregion
//#region lib/video-tail-frame.ts
async function O(e) {
	let t = await crypto.subtle.digest("SHA-256", await e.arrayBuffer());
	return Array.from(new Uint8Array(t), (e) => e.toString(16).padStart(2, "0")).join("");
}
async function k(e, t) {
	let { Input: n, BlobSource: r, ALL_FORMATS: i, VideoSampleSink: a } = await import("./src-BCtGDDff.js"), o = new n({
		source: new r(e),
		formats: i
	}), s, c = 0;
	try {
		let n = await o.getPrimaryVideoTrack();
		if (!n || !await n.canDecode()) throw Error("当前浏览器不能解码这个视频，无法核对真实尾帧；未使用估算时间帧替代。");
		for await (let e of new a(n).samples()) s?.close(), s = e, c++;
		if (!s || !c) throw Error("视频没有可解码画面");
		let r = document.createElement("canvas");
		r.width = s.displayWidth, r.height = s.displayHeight;
		let i = r.getContext("2d", {
			alpha: !1,
			colorSpace: "srgb"
		});
		if (!i) throw Error("浏览器无法导出真实尾帧");
		s.draw(i, 0, 0, r.width, r.height);
		let l = await new Promise((e, t) => r.toBlob((n) => n ? e(n) : t(/* @__PURE__ */ Error("尾帧编码失败")), "image/png")), u = new File([l], t, { type: "image/png" }), [d, f] = await Promise.all([O(e), O(u)]);
		return {
			file: u,
			evidence: {
				sourceVideoSha256: d,
				firstFrameSha256: f,
				sourceVideoFrames: c,
				lastFrameIndexZeroBased: c - 1,
				timestamp: s.timestamp,
				width: r.width,
				height: r.height
			}
		};
	} finally {
		s?.close(), o.dispose();
	}
}
//#endregion
//#region lib/native-media-probe.ts
async function A(e, t) {
	let { Input: n, BlobSource: r, ALL_FORMATS: i, VideoSampleSink: a } = await import("./src-BCtGDDff.js"), o = new n({
		source: new r(e),
		formats: i
	}), s, c = 0, l = 0;
	try {
		let n = await o.getPrimaryVideoTrack();
		if (!n || !await n.canDecode()) throw Error("返回视频不能解码，未标记首帧核对通过。");
		for await (let e of new a(n).samples()) c++, l = e.timestamp + (e.duration || 0), s ? e.close() : s = e;
		if (!s || !c) throw Error("视频没有可解码帧。");
		let r = document.createElement("canvas");
		r.width = s.displayWidth, r.height = s.displayHeight;
		let i = r.getContext("2d", {
			alpha: !1,
			colorSpace: "srgb"
		});
		if (!i) throw Error("首帧核对画布不可用。");
		s.draw(i, 0, 0, r.width, r.height);
		let u = await new Promise((e, t) => r.toBlob((n) => n ? e(n) : t(/* @__PURE__ */ Error("首帧导出失败")), "image/png")), d = null;
		if (t) {
			let e = await createImageBitmap(t);
			try {
				if (e.width !== r.width || e.height !== r.height) d = {
					sameDimensions: !1,
					referenceWidth: e.width,
					referenceHeight: e.height
				};
				else {
					let t = i.getImageData(0, 0, r.width, r.height).data;
					i.drawImage(e, 0, 0);
					let n = i.getImageData(0, 0, r.width, r.height).data, a = 0, o = 0, s = 0;
					for (let e = 0; e < t.length; e += 4) {
						for (let r = 0; r < 3; r++) a += Math.abs(t[e + r] - n[e + r]);
						o += .2126 * t[e] + .7152 * t[e + 1] + .0722 * t[e + 2], s += .2126 * n[e] + .7152 * n[e + 1] + .0722 * n[e + 2];
					}
					let c = r.width * r.height;
					d = {
						sameDimensions: !0,
						pixelMeanAbsoluteDifference: a / (c * 3),
						firstFrameMeanLuma: o / c,
						sourceTailMeanLuma: s / c,
						lumaDifference: (o - s) / c,
						exactPixels: a === 0
					};
				}
			} finally {
				e.close();
			}
		}
		let f = async (e) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await e.arrayBuffer())), (e) => e.toString(16).padStart(2, "0")).join("");
		return {
			file: new File([u], "actual-first-frame.png", { type: "image/png" }),
			evidence: {
				videoSha256: await f(e),
				firstFrameSha256: await f(u),
				decodedFrames: c,
				width: r.width,
				height: r.height,
				durationActual: l - s.timestamp,
				audioPresent: !!await o.getPrimaryAudioTrack(),
				comparison: d,
				assessment: "observed-only; requires visual continuity review"
			}
		};
	} finally {
		s?.close(), o.dispose();
	}
}
//#endregion
//#region lib/legacy-native-migration.ts
function j(e, t = 0) {
	if (!(t > 12)) return typeof e == "string" ? /^data:(?:image|video|audio)\//i.test(e) ? void 0 : e.slice(0, 2e5) : Array.isArray(e) ? e.slice(0, 500).map((e) => j(e, t + 1)).filter((e) => e !== void 0) : e && typeof e == "object" ? Object.fromEntries(Object.entries(e).slice(0, 500).map(([e, n]) => [e, j(n, t + 1)]).filter(([, e]) => e !== void 0)) : e;
}
function M(e) {
	return j(e);
}
function N(e) {
	return {
		schemaVersion: 1,
		projects: j(Array.isArray(e) ? e.slice(0, 200) : []),
		migratedAt: (/* @__PURE__ */ new Date()).toISOString()
	};
}
//#endregion
//#region lib/legacy-migration-client.ts
var P = [
	"rh-story-projects-v2",
	"story-lab-project",
	"rh-story-asset-library-v1",
	"rh-story-team-projects-v1"
], F = "tk-native-migration-v2";
async function I() {
	if (typeof window > "u" || localStorage.getItem(F)) return;
	let e = localStorage.getItem(P[0]), t = [];
	try {
		t = e ? JSON.parse(e) : [];
	} catch {}
	if (!Array.isArray(t) || !t.length) {
		localStorage.setItem(F, JSON.stringify({
			empty: !0,
			at: (/* @__PURE__ */ new Date()).toISOString()
		}));
		return;
	}
	let n = Object.fromEntries(P.slice(1).flatMap((e) => {
		let t = localStorage.getItem(e);
		if (!t) return [];
		try {
			return [[e, M(JSON.parse(t))]];
		} catch {
			return [[e, L(t)]];
		}
	})), r = await fetch("/api/runninghub/legacy-migrate", {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			...N(t),
			extras: n
		})
	}), i = await r.json();
	if (!r.ok) throw Error(i.error || "旧版数据迁移失败");
	localStorage.setItem(F, JSON.stringify({
		...i,
		at: (/* @__PURE__ */ new Date()).toISOString()
	}));
}
function L(e) {
	return e.replace(/data:(?:image|video|audio)\/[^;]+;base64,[A-Za-z0-9+/=]+/gi, "[inline media preserved in browser]").slice(0, 2e5);
}
//#endregion
//#region lib/film-export.ts
function R(e) {
	if (!e) return "";
	let t = ArrayBuffer.isView(e) ? new Uint8Array(e.buffer, e.byteOffset, e.byteLength) : new Uint8Array(e);
	return Array.from(t).join(",");
}
function z(e) {
	let { description: t, ...n } = e;
	return JSON.stringify({
		...n,
		description: R(t)
	});
}
async function B(e, t = {}) {
	if (!e.length) throw Error("没有可合成的镜头");
	if (e.reduce((e, t) => e + t.blob.size, 0) > 600 * 1024 * 1024) throw Error("本次本地导出素材超过 600MB，请分段导出");
	let n = await import("./src-BCtGDDff.js"), r = [], i = [], a, o = 0, s = () => t.signal?.throwIfAborted(), c = (e, n) => {
		s(), t.onProgress?.({
			percent: e,
			message: n
		});
	}, l = () => {
		a?.cancel().catch(() => {});
	};
	t.signal?.addEventListener("abort", l, { once: !0 });
	try {
		for (let t of e) {
			s();
			let e = new n.Input({
				source: new n.BlobSource(t.blob),
				formats: n.ALL_FORMATS
			});
			r.push(e);
			let a = await e.getPrimaryVideoTrack();
			if (!a) throw Error(`${t.id} 没有视频轨道`);
			let c = await a.getDecoderConfig();
			if (!c) throw Error(`${t.id} 视频编码信息无效`);
			let l = await a.getFirstTimestamp(), u = await e.computeDuration([a]) - l, d = Math.max(0, t.inPoint || 0), f = Math.min(u, t.outPoint ?? u);
			if (!(f > d)) throw Error(`${t.id} 的裁切区间无效`);
			i.push({
				id: t.id,
				input: e,
				video: a,
				audio: await e.getPrimaryAudioTrack(),
				config: c,
				origin: l,
				duration: u,
				start: d,
				end: f,
				offset: o
			}), o += f - d;
		}
		if (o > 600) throw Error("本地单次导出最多 10 分钟，请分集或分段导出");
		let t = i[0], l = i.every((e) => e.start === 0 && Math.abs(e.end - e.duration) < 1e-5 && z(e.config) === z(t.config) && e.video.rotation === t.video.rotation), u = t.video.displayWidth, d = t.video.displayHeight;
		if (!l && !await n.canEncodeVideo("avc", {
			width: u,
			height: d
		})) throw Error("当前浏览器不能编码裁切后的 MP4，请使用新版 Chrome / Edge");
		if (!await n.canEncodeAudio("aac", {
			sampleRate: 48e3,
			numberOfChannels: 2
		})) throw Error("当前浏览器无法导出 AAC 原声音轨");
		let f = new n.BufferTarget();
		a = new n.Output({
			format: new n.Mp4OutputFormat({ fastStart: "in-memory" }),
			target: f
		});
		let p = l ? new n.EncodedVideoPacketSource(t.video.codec) : null, m = l ? null : new n.VideoSampleSource({
			codec: "avc",
			bitrate: 8e6
		}), h = new n.AudioBufferSource({
			codec: "aac",
			bitrate: 192e3
		});
		a.addVideoTrack(p || m, l ? { rotation: t.video.rotation } : void 0), a.addAudioTrack(h), await a.start();
		let g = !1, _ = document.createElement("canvas");
		_.width = u, _.height = d;
		let v = _.getContext("2d", { alpha: !1 });
		if (!v) throw Error("浏览器画布不可用");
		for (let e of i) s(), c(5 + e.offset / o * 88, `正在合成 ${e.id}（${l ? "保留原片画面编码" : "统一裁切画面"}）`), await Promise.all([(async () => {
			if (p) for await (let r of new n.EncodedPacketSink(e.video).packets()) s(), await p.add(r.clone({ timestamp: r.timestamp - e.origin + e.offset }), g ? void 0 : { decoderConfig: t.config }), g = !0;
			else {
				let t = e.origin + e.start, r = e.origin + e.end;
				for await (let i of new n.VideoSampleSink(e.video).samples()) try {
					s();
					let a = i.timestamp + (i.duration || 1 / 24);
					if (a <= t) continue;
					if (i.timestamp >= r) break;
					let o = Math.min(u / i.displayWidth, d / i.displayHeight), c = i.displayWidth * o, l = i.displayHeight * o;
					v.fillStyle = "#000", v.fillRect(0, 0, u, d), i.draw(v, (u - c) / 2, (d - l) / 2, c, l);
					let f = new n.VideoSample(_, {
						timestamp: e.offset + Math.max(0, i.timestamp - t),
						duration: Math.min(r, a) - Math.max(t, i.timestamp)
					});
					try {
						await m.add(f);
					} finally {
						f.close();
					}
				} finally {
					i.close();
				}
			}
		})(), (async () => {
			let t = 48e3, r = Math.round(e.offset * t), i = Math.round((e.offset + e.end - e.start) * t) - r, a = [new Float32Array(i), new Float32Array(i)];
			if (e.audio) {
				if (!await e.audio.canDecode()) throw Error(`${e.id} 原声音轨无法解码，未用静音替代`);
				for await (let o of new n.AudioBufferSink(e.audio).buffers()) {
					s();
					let n = o.timestamp - e.origin - e.start, c = n + o.buffer.duration, l = Math.max(0, Math.ceil((e.offset + n) * t) - r), u = Math.min(i, Math.ceil((e.offset + c) * t) - r);
					for (let i = 0; i < 2; i++) {
						let s = o.buffer.getChannelData(Math.min(i, o.buffer.numberOfChannels - 1));
						for (let c = l; c < u; c++) {
							let l = ((r + c) / t - e.offset - n) * o.buffer.sampleRate, u = Math.max(0, Math.min(s.length - 1, Math.floor(l))), d = Math.min(s.length - 1, u + 1), f = Math.max(0, Math.min(1, l - u));
							a[i][c] = s[u] * (1 - f) + s[d] * f;
						}
					}
				}
			}
			s();
			let o = new AudioBuffer({
				numberOfChannels: 2,
				length: i,
				sampleRate: t
			});
			a.forEach((e, t) => o.copyToChannel(e, t)), await h.add(o);
		})()]);
		if (p?.close(), m?.close(), h.close(), c(96, "正在封装 MP4"), await a.finalize(), s(), !f.buffer?.byteLength) throw Error("合成未返回有效文件");
		return c(100, "短片导出完成"), {
			blob: new Blob([f.buffer], { type: "video/mp4" }),
			duration: o,
			videoCopied: l,
			width: u,
			height: d
		};
	} catch (e) {
		throw await a?.cancel().catch(() => {}), e;
	} finally {
		t.signal?.removeEventListener("abort", l), r.forEach((e) => e.dispose());
	}
}
//#endregion
//#region lib/native-film-bridge.ts
async function V(e) {
	let t = await e.json();
	if (!e.ok || t?.code !== 0) throw Error(t?.msg || "成片保存失败。");
	return t.data;
}
async function H(e, t, n) {
	if (!/^\d{1,24}$/.test(e) || !t.length) throw Error("真实分集或选用镜头清单无效。");
	let r = [...t].sort((e, t) => e.shotIndex - t.shotIndex), i = [];
	for (let e of r) {
		if (!e.videoUrl) continue;
		let t = e.shotVideoId.startsWith("tk-workflow:") ? "/api/runninghub/native-workflow?video=" + encodeURIComponent(e.shotVideoId) : "/api/runninghub/native-media?url=" + encodeURIComponent(e.videoUrl), n = await fetch(t, { credentials: "same-origin" });
		if (!n.ok) throw Error("镜头 " + (e.shotIndex + 1) + " 原片读取失败。");
		let r = await n.blob(), a = e.editConfig;
		if (a?.speed != null && Number(a.speed) !== 1) throw Error("当前合成不能忽略变速设置，请使用时间线编辑器导出。");
		let o = Array.isArray(a?.segments) && a.segments.length ? a.segments : [a || {}];
		for (let [t, n] of o.entries()) {
			if (n.speed != null && Number(n.speed) !== 1) throw Error("当前合成不能忽略片段变速设置。");
			i.push({
				id: e.shotId + ":" + t,
				blob: r,
				inPoint: Number(n.trimStart ?? n.start ?? 0),
				outPoint: n.trimEnd ?? n.end ?? void 0
			});
		}
	}
	let a = await B(i, { onProgress: n });
	n?.({
		percent: 100,
		message: "正在保存真实合成文件"
	});
	let o = crypto.randomUUID();
	return U(e, o, new File([a.blob], "TK-film-" + o + ".mp4", { type: "video/mp4" }));
}
async function U(e, t, n) {
	if (!/^\d{1,24}$/.test(e) || !/^[-\w]{16,64}$/.test(t) || !n.size || !n.type.startsWith("video/")) throw Error("成片登记参数无效。");
	let r = new URLSearchParams({
		episodeId: e,
		exportRequestId: t,
		filename: n.name
	}), i = await V(await fetch("/api/runninghub/native/aivideo/episodes/edited-video-upload?" + r, {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/octet-stream" },
		body: n
	}));
	if (typeof i?.objectKey != "string" || !i.objectKey) throw Error("官方未返回本次上传文件编号，未伪造保存结果。");
	let a = await V(await fetch("/api/runninghub/native/aivideo/episodes/save-edited-film", {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			episodeId: e,
			exportRequestId: t,
			objectKey: i.objectKey
		})
	}));
	if (!a?.id || !a.videoUrl) throw Error("官方未返回可回看的真实成片。");
	return a;
}
//#endregion
//#region lib/native-workflow-bridge.ts
async function W(e) {
	let t = await e.json();
	if (!e.ok) throw Error(t?.error || t?.msg || "TK 工作流请求失败。");
	return t;
}
async function G(e) {
	let t = await W(await fetch("/api/runninghub/native-workflow", {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			action: "prepare",
			request: e
		})
	})), n = new FormData();
	if (n.set("preparationId", t.id), t.source) {
		let e = await fetch(t.source.videoUrl, {
			credentials: "same-origin",
			cache: "no-store"
		});
		if (!e.ok) throw Error("上一镜所选原片读取失败，未换用其它参考图。");
		let { file: r, evidence: i } = await k(await e.blob(), "previous-selected-last-frame.png");
		n.set("frame", r), n.set("evidence", JSON.stringify(i));
	}
	return W(await fetch("/api/runninghub/native-workflow", {
		method: "POST",
		credentials: "same-origin",
		body: n
	}));
}
var K = /* @__PURE__ */ new Map();
async function q(e) {
	return e?.origin !== "tk-saved-workflow" || e.status !== "SUCCESS" || !e.recordId || e.mediaProbe ? e : (K.has(e.recordId) || K.set(e.recordId, (async () => {
		let t = await fetch("/api/runninghub/native-workflow?video=" + encodeURIComponent(e.recordId), { credentials: "same-origin" });
		if (!t.ok) throw Error("返回视频不能读取。");
		let n = e.continuitySource?.firstFrameImageUrl, r;
		if (n) {
			let e = await fetch(n, { credentials: "same-origin" });
			if (!e.ok) throw Error("实际输入尾帧无法读取，未省略比较。");
			r = await e.blob();
		}
		let { file: i, evidence: a } = await A(await t.blob(), r), o = new FormData();
		return o.set("action", "probe"), o.set("recordId", e.recordId), o.set("frame", i), o.set("evidence", JSON.stringify(a)), await W(await fetch("/api/runninghub/native-workflow", {
			method: "POST",
			credentials: "same-origin",
			body: o
		})), a;
	})()), K.get(e.recordId).then((t) => {
		e.mediaProbe = t;
	}).catch((t) => {
		K.delete(e.recordId), e.continuityAuditError = t instanceof Error ? t.message : "首帧观察失败", console.warn("TK actual output observation failed", e.continuityAuditError);
	}), e);
}
async function J(e, t, n) {
	let { file: r, evidence: i } = await A(n), a = new URLSearchParams({
		source: e,
		exportRequestId: t,
		sha256: i.videoSha256,
		duration: String(i.durationActual)
	}), o = await W(await fetch("/api/runninghub/native-shot-edit?" + a, {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": n.type },
		body: n
	})), s = new FormData();
	return s.set("action", "probe"), s.set("recordId", o.id), s.set("frame", r), s.set("evidence", JSON.stringify(i)), W(await fetch("/api/runninghub/native-workflow", {
		method: "POST",
		credentials: "same-origin",
		body: s
	}));
}
function Y() {
	let e, n = "", r, i = () => {
		let r = location.pathname.match(/\/episodes\/([^/]+)\/studio\/?$/), i = new URLSearchParams(location.search).get("step") || "", a = r ? decodeURIComponent(r[1]) : "", o = a && i !== "video" ? a + ":" + i : "";
		if (o === n || (e?.(), e = void 0, n = o, !a || i === "video")) return;
		let s = !0, c = /* @__PURE__ */ new Map(), l = !1;
		e = t(a, (e) => {
			let t = Array.isArray(e?.records) ? e.records : [], n = new Map(t.map((e) => [String(e.id), String(e.status || "").toUpperCase()]));
			if (s) {
				s = !1, c = n;
				return;
			}
			let r = t.some((e) => {
				let t = String(e.id), n = String(e.status || "").toUpperCase(), r = c.get(t);
				return ["DONE", "FAILED"].includes(n) && r !== void 0 && !["DONE", "FAILED"].includes(r);
			});
			if (c = n, !r || l) return;
			let i = "tk-workflow-return-refresh:" + a + ":" + String(e.revision || "");
			sessionStorage.getItem(i) || (sessionStorage.setItem(i, "1"), l = !0, window.dispatchEvent(new CustomEvent("tk-workflow-returns", { detail: e })), window.setTimeout(() => location.reload(), 1200));
		});
	};
	i(), r = window.setInterval(i, 1e3), window.addEventListener("beforeunload", () => {
		e?.(), r !== void 0 && window.clearInterval(r);
	}, { once: !0 });
}
window.__TKWorkflowGenerate = G, window.__TKWorkflowObserve = q, window.__TKComposeFilm = H, window.__TKSaveEditedShot = J, window.__TKRegisterFilm = U, await I().catch((e) => console.warn("TK legacy migration deferred", e)), document.cookie.split(";").some((e) => e.trim() === "tk_pavo_connected=1") && D().catch(() => {}), window.__TKWatchWorkflowReturns = t, window.__TKMergeWorkflowReturns = e, Y();
function X() {
	i(), f(), T();
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", X, { once: !0 }) : X();
//#endregion
