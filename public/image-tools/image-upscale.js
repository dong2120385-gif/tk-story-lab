//#region lib/image-upscale-client.ts
function e() {
	for (let e of document.querySelectorAll(".asset-preview-actions")) {
		if (e.querySelector("[data-tk-upscale]")) continue;
		let t = document.createElement("a");
		t.dataset.tkUpscale = "1", t.textContent = "AI 放大", t.className = "asset-preview-actions__button", t.style.cssText = "color:#dcff00;font-size:13px;text-decoration:none;padding:6px 10px;white-space:nowrap", t.target = "_blank", t.rel = "noopener", t.href = "/image-upscale", t.addEventListener("click", (n) => {
			let r = e.parentElement, i = null;
			for (; r && !i;) i = r.querySelector("img[class*=\"preview-img\"]"), r = r.parentElement;
			let a = i?.currentSrc || i?.src;
			if (!a) {
				n.preventDefault();
				return;
			}
			let o = new URL(a, location.origin);
			o.search.startsWith("?imageMogr2") && (o.search = ""), t.href = "/image-upscale?image=" + encodeURIComponent(o.href);
		}), e.append(t);
	}
}
location.pathname.startsWith("/rh-native/") && (new MutationObserver(e).observe(document.documentElement, {
	childList: !0,
	subtree: !0
}), e()), location.pathname === "/image-upscale" && t();
async function t() {
	let e = (e) => document.getElementById(e), t = e("image-file"), n = e("scale"), r = e("run"), i = e("cancel"), a = e("status"), o = e("dimensions"), s = e("original"), c = e("result"), l = e("download"), u = e("progress"), d = "", f = 0, p = 0, m, h = !1, g = (e) => {
		a.textContent = e;
	};
	function _() {
		let e = Number(n.value);
		o.textContent = f ? `${f} × ${p} → ${f * e} × ${p * e}` : "";
	}
	async function v(e) {
		if (!/^image\/(png|jpeg|webp)$/.test(e.type)) throw Error("请选择 PNG、JPEG 或 WebP 图片。");
		if (e.size > 20 * 1024 * 1024) throw Error("图片超过 20 MB，请先压缩文件。");
		d && URL.revokeObjectURL(d), d = URL.createObjectURL(e), s.src = d, await s.decode(), f = s.naturalWidth, p = s.naturalHeight, _(), r.disabled = !1, l.hidden = !0, c.removeAttribute("src"), g("图片已就绪。点击开始放大。");
	}
	t.onchange = () => {
		let e = t.files?.[0];
		e && v(e).catch((e) => g(e.message));
	}, n.onchange = _, i.onclick = () => m?.abort(), r.onclick = async () => {
		if (h || !d) return;
		let e = Number(n.value);
		if (f * p * e * e > 24e6) {
			g("输出超过 2400 万像素，浏览器可能耗尽显存。请改选 2 倍或缩小输入图。");
			return;
		}
		h = !0, r.disabled = !0, t.disabled = !0, n.disabled = !0, i.hidden = !1, u.hidden = !1, u.value = 0, l.hidden = !0, c.removeAttribute("src");
		let a = performance.now();
		try {
			g("加载独立放大模型…首次使用需下载约 3 MB 模型。");
			let [{ default: t }, n] = await Promise.all([import("./esm-B-aa4tgp.js"), import("./dist-BSEl28Le.js").then((e) => e.t)]);
			if (!n.getBackend()) try {
				await n.setBackend("webgl");
			} catch {
				await n.setBackend("cpu");
			}
			await n.ready(), m = new t({ model: {
				scale: e,
				path: `/image-tools/models/x${e}/model.json`,
				modelType: "layers",
				inputRange: [0, 255],
				outputRange: [0, 255]
			} }), await m.ready, g("正在放大：0%");
			let r = await m.upscale(d, {
				patchSize: 64,
				padding: 6,
				awaitNextFrame: !0,
				progress: (e) => {
					u.value = e, g(`正在放大：${Math.round(e * 100)}%`);
				}
			});
			if (c.src = r, await c.decode(), c.naturalWidth !== f * e || c.naturalHeight !== p * e) throw Error("输出尺寸校验失败，请保留原图。");
			l.href = r, l.download = `TK_ESRGAN_${c.naturalWidth}x${c.naturalHeight}.png`, l.hidden = !1, u.value = 1, g(`放大完成 · ${c.naturalWidth} × ${c.naturalHeight} · ${((performance.now() - a) / 1e3).toFixed(1)} 秒`);
		} catch (e) {
			g(e instanceof Error ? e.message : "放大失败。原图未修改。");
		} finally {
			await m?.dispose(), m = void 0, h = !1, r.disabled = !1, t.disabled = !1, n.disabled = !1, i.hidden = !0;
		}
	};
	let y = new URL(location.href).searchParams.get("image");
	if (y) try {
		g("读取资产原图…");
		let e = await fetch("/api/runninghub/native-media?url=" + encodeURIComponent(y), { credentials: "same-origin" });
		if (!e.ok) throw Error("无法读取原图，请从本机选择图片。");
		await v(await e.blob());
	} catch (e) {
		g(e instanceof Error ? e.message : "无法读取原图。");
	}
}
//#endregion
