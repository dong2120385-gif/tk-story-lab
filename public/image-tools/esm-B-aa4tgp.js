import { n as e, r as t, t as n } from "./dist-BSEl28Le.js";
//#region node_modules/.pnpm/@upscalerjs+default-model@1_4b919a845fe35e48954d6a35a3a6a85c/node_modules/@upscalerjs/default-model/dist/esm/packages/shared/src/esrgan/esrgan.js
var r = (e) => Array.isArray(e), i = (e) => r(e) ? e[0] : e, a = (({ scale: e, name: t, version: n, meta: { architecture: r, ...a }, path: o }) => {
	let s = o || `models/x${e}/model.json`;
	return r === "rdn" ? {
		scale: e,
		modelType: "layers",
		_internals: {
			path: s,
			name: t,
			version: n
		},
		meta: {
			architecture: r,
			...a
		},
		inputRange: [0, 255],
		outputRange: [0, 255]
	} : {
		setup: (t) => {
			let n = t.layers.Layer;
			class r extends n {
				beta;
				constructor() {
					super({}), this.beta = .2;
				}
				call(e) {
					return t.mul(i(e), this.beta);
				}
				static className = "MultiplyBeta";
			}
			[r, ((r) => {
				class a extends n {
					scale = r;
					constructor() {
						super({});
					}
					computeOutputShape(e) {
						return [
							e[0],
							e[1],
							e[2],
							3
						];
					}
					call(e) {
						return t.depthToSpace(i(e), this.scale, "NHWC");
					}
					static className = `PixelShuffle${e}x`;
				}
				return a;
			})(e)].forEach((e) => {
				t.serialization.registerClass(e);
			});
		},
		scale: e,
		modelType: "layers",
		_internals: {
			path: s,
			name: t,
			version: n
		},
		meta: {
			architecture: r,
			...a
		},
		inputRange: [0, 1],
		outputRange: [0, 1]
	};
})({
	scale: 2,
	name: "@upscalerjs/default-model",
	version: "1.0.0",
	path: "models/model.json",
	meta: {
		C: 1,
		D: 2,
		G: 4,
		G0: 64,
		T: 10,
		architecture: "rdn",
		patchSize: 128,
		size: "slim",
		artifactReducing: !1,
		sharpening: !1,
		dataset: "div2k",
		modelFileName: "rdn-C1-D2-G4-G064-T10-x2-patchsize128-compress100-sharpen0-datadiv2k-vary_cFalse_best-val_loss_epoch494"
	}
}), o = [
	"Passing a model definition as a function is deprecated and will be removed in a future version.",
	"To leverage model lifecycle methods, use the setup and teardown methods.",
	"For more information, see https://upscalerjs.com/documentation/troubleshooting#deprecated-model-definition-function."
].join(" "), s = [
	"\"padding\" is undefined, but \"patchSize\" is explicitly defined.",
	"Without padding, patches of images often have visible artifacting at the seams. Defining an explicit padding will resolve the artifacting.",
	"For more information, see https://upscalerjs.com/documentation/troubleshooting#padding-is-undefined.",
	"To hide this warning, pass an explicit padding of \"0\"."
].join(" "), c = [
	"The \"progress\" callback was provided but \"patchSize\" was not defined.",
	"Without a \"patchSize\", the \"progress\" callback will never be called.",
	"For more information, see https://upscalerjs.com/documentation/troubleshooting#progress-specified-without-patch-size."
].join(" "), l = "https://upscalerjs.com/documentation/troubleshooting#invalid-predicted-tensor", u = (e) => [
	`The tensor returned by the model was not a valid rank-4 tensor. It's shape is ${JSON.stringify(e)}.}`,
	"UpscalerJS only supports models returning valid image-like data in four dimensional form.",
	`For more information, see ${l}.`
].join(" "), d = [
	"The model output was not a valid tensor. UpscalerJS only supports models returning valid tensors.",
	"This is likely an error with the model itself, not UpscalerJS.",
	"For more information, see https://upscalerjs.com/documentation/troubleshooting#invalid-model-prediction."
].join(" "), f = /* @__PURE__ */ Error("No defined tensors were passed to concatTensors"), p = class extends Error {
	message = "The upscale request received an abort signal";
}, m = "https://upscalerjs.com/documentation/troubleshooting#invalid-model-type", h = "https://upscalerjs.com/documentation/troubleshooting#input-size-and-patch-size", g = "https://upscalerjs.com/documentation/troubleshooting#error-with-model-input-shape", _ = /* @__PURE__ */ Error("An undefined model was provided to UpscalerJS"), v = (e) => [`You've provided an invalid model type: ${JSON.stringify(e)}. Accepted types are "layers" and "graph".`, `For more information, see ${m}.`].join(" "), y = (e) => Error(`There is a bug with the upscaler code. Please report this. ${e ? `Error: ${e}` : ""}`.trim()), b = [
	"You have provided a patchSize, but the model definition already includes an input size.",
	"Your patchSize will be ignored.",
	`For more information, see ${h}.`
].join(" "), x = (e) => [`Expected model to have a rank-4 compatible input shape. Instead got: ${JSON.stringify(e)}.`, `For more information, see ${g}.`].join(" "), S = (e) => Error([`Invalid patch size: ${e}. Patch size must be greater than 0.`].join(" ")), C = (e, t) => Error([`Invalid patch size and padding: ${e} and ${t}. Patch size must be greater than padding * 2.`].join(" ")), ee = "https://upscalerjs.com/documentation/troubleshooting#patch-size-indivisible-by-divisibility-factor", te = (e, t, n) => [
	`Invalid patch size: ${e}. The model has a defined divibility factor of ${t} and patch size must be a multiple of this number.`,
	`Patch size has been scaled up to ${n}.`,
	`\nFor more information, see ${ee}.`
].join(" "), ne = Error(["Model input sizes must be square. If you are using a model with a non-square input size and would like to request support,", "please file a feature request at https://github.com/thekevinscott/upscalerjs"].join(" ")), re = "https://upscalerjs.com/documentation/troubleshooting#missing-path-and-internals", ie = (e) => [
	"Provided model configuration is missing both a \"path\" and \"_internals\". A valid path to a model JSON file must be provided.",
	`For more information, see ${re}.`,
	`The model configuration provided was: ${JSON.stringify(e)}`
].join(" "), w = (e) => !e || !Array.isArray(e) || e.length !== 4 ? !1 : e.every((e) => e === null || typeof e == "number"), T = (e) => w(e) && e[1] !== null && e[2] !== null && e[1] > 0 && e[2] > 0;
function E(e) {
	function t(t) {
		try {
			return t.shape.length === e;
		} catch {}
		return !1;
	}
	return t;
}
var D = E(4), ae = E(3), O = (e) => e instanceof t, oe = (e) => typeof e == "string", se = (e) => typeof e == "string" && ["layers", "graph"].includes(e), ce = (e) => typeof e == "number", k = (e) => Array.isArray(e) && e.length === 2 && e.every(ce), A = (e) => {
	console.warn(Array.isArray(e) ? e.join("\n") : e);
};
function j(e) {
	return e !== void 0 && typeof e == "function";
}
function le(e) {
	return j(e) && e.length <= 1;
}
var ue = (e, t, n) => !j(e) || e.length <= 1 ? !1 : n === void 0 && t === "tensor" ? !0 : n === "tensor", de = (e) => e ? e.aborted : !1;
async function M(e, t) {
	let n;
	for (n = await e.next(); !n.done; n = await e.next()) t && await t(n.value);
	return n.value;
}
function N(e) {
	return e != null;
}
function P(e, t, ...n) {
	let r = n.filter(N);
	if (r.length) {
		let n = e.tidy(() => r.reduce((e, t) => t(e), t));
		return !t.isDisposed && t !== n && t.dispose(), n;
	}
	return t;
}
var fe = (e) => {
	if (e === void 0) throw _;
	if (!se(e.modelType ?? "layers")) throw v(e);
	if (!e.path && !e._internals?.path) throw ie(e);
}, F = (e, t, n) => async (r) => {
	if (n && await e.nextFrame(), de(t)) throw Array.isArray(r) ? r.forEach((e) => e?.dispose()) : O(r) && r.dispose(), new p();
}, I = (e) => !e || typeof e != "object" ? !1 : "patchSize" in e && typeof e.patchSize == "number", L = (e) => !!e && typeof e == "number" && e > 0, pe = "https://upscalerjs.com/documentation/troubleshooting#invalid-warmup-value", me = (e) => [
	"Invalid value passed to warmup in warmupSizes:",
	JSON.stringify(e),
	`For more information, see ${pe}.`
].join("\n"), R = (e) => Error(me(e)), z = (e) => {
	if (I(e)) {
		let { patchSize: t } = e;
		return t;
	}
	return e;
};
async function* he(e, t, n) {
	let { model: r, modelDefinition: i } = await t;
	for (let t of n) {
		if (!I(t) && !L(t)) throw R(t);
		let n = z(t), a = e.zeros([
			1,
			n,
			n,
			3
		]);
		yield [a];
		let o = [
			i.preprocess,
			(e) => r.predict(e),
			i.postprocess
		].filter(Boolean);
		for (let t of o) a = P(e, a, t), yield [a];
		a.dispose(), yield;
	}
}
var ge = (e) => {
	if (Array.isArray(e)) {
		for (let t of e) if (!I(t) && !L(t)) throw R(e);
		return e;
	} else if (I(e) || L(e)) return [e];
	throw R(e);
}, B = async (e, t, n, { signal: r = void 0, awaitNextFrame: i = !1 } = {}, a) => {
	let o = F(e, r || a.signal, i);
	await o(), await M(he(e, t, ge(n)), o);
}, _e = (e, t) => t instanceof e.LayersModel, ve = (e) => ({ ...e });
function ye(e) {
	return typeof e == "function";
}
function be(e, t) {
	return ye(t) ? (A(o), t(e)) : t;
}
async function xe(e, t) {
	let n = be(e, t);
	return n.setup && await n.setup(e), n;
}
function V(e, t, n) {
	return n === "graph" ? e.loadGraphModel(t) : e.loadLayersModel(t);
}
var Se = (e, t) => _e(e, t) ? t.layers[0].batchInputShape : t.inputs[0].shape, Ce = (e, { model: t }) => {
	let n = Se(e, t);
	if (!w(n)) throw Error(x(n));
	return n;
}, H = (e, t) => Math.ceil(t / e) * e, we = (e, t, { patchSize: n, padding: r }, i) => {
	let a = Ce(e, t);
	if (n !== void 0) {
		if (n <= 0) throw S(n);
		if (r !== void 0 && r * 2 >= n) throw C(n, r);
	}
	if (T(a)) {
		if (n !== void 0 && A(b), a[1] !== a[2]) throw ne;
		return {
			patchSize: a[1],
			padding: r,
			modelInputShape: a
		};
	}
	n !== void 0 && r === void 0 && A(s);
	let { divisibilityFactor: o } = t.modelDefinition;
	if (o !== void 0) {
		if (n !== void 0) {
			let e = H(o, n);
			return e !== n && A(te(n, o, e)), {
				patchSize: e,
				padding: r,
				modelInputShape: [
					null,
					e,
					e,
					3
				]
			};
		}
		return {
			patchSize: void 0,
			padding: void 0,
			modelInputShape: [
				null,
				H(o, i[1]),
				H(o, i[2]),
				3
			]
		};
	}
	return {
		patchSize: n,
		padding: r,
		modelInputShape: void 0
	};
}, Te = (e, t) => (n) => {
	let r = n.shape[1], i = n.shape[2];
	return T(t) && (t[1] > r || t[2] > i) ? e.tidy(() => {
		let a = Math.max(r, t[1]), o = Math.max(i, t[2]), s = e.zeros([
			1,
			r,
			o - i,
			3
		]), c = e.zeros([
			1,
			a - r,
			o,
			3
		]), l = e.concat([n, s], 2);
		return e.concat([l, c], 1);
	}) : n;
}, U = (e, t, n) => (r) => {
	let i = t[1] * n, a = t[2] * n;
	return i < r.shape[1] || a < r.shape[2] ? e.tidy(() => e.slice(r, [
		0,
		0,
		0
	], [
		1,
		i,
		a,
		3
	])) : r;
}, W = (e) => (t) => {
	let n = k(e) ? e[1] : 255;
	return t.clipByValue(0, n).mul(n === 1 ? 255 : 1);
}, Ee = (e, t) => (n) => k(t) && t[1] === 1 ? e.mul(n, 1 / 255) : n, De = (e, t) => e.tidy(() => {
	let [n, r] = t.shape, i = e.fill([n, r], 255).expandDims(2);
	return t.clipByValue(0, 255).concat([i], 2).dataSync();
});
function Oe(e) {
	return O(e) ? e.clone() : e;
}
function G(e, t, n = 0) {
	let r = t.filter(N);
	if (r.length === 0) throw f;
	let i = e.concat(r, n);
	return t.forEach((e) => e?.dispose()), i;
}
//#endregion
//#region node_modules/.pnpm/upscaler@1.0.0_@tensorflow+tfjs@4.22.0_seedrandom@3.0.5_/node_modules/upscaler/dist/browser/esm/upscalerjs/src/shared/image-utils.js
var K = (e, t, n, r) => {
	let i = t, a = t === 0 || n === e ? 0 : r, o = i + n > e, s = o ? n - (e - i) : 0, c = o || n === e ? 0 : r, l = o ? 0 : a, u = n - (o ? s : 0);
	o && (i = e - n), i -= l, s += l, u -= l + c;
	let d = n > e ? e : n - a - c;
	return {
		pre: {
			origin: i,
			size: n
		},
		post: {
			origin: s,
			size: u
		},
		increment: d
	};
}, q = ([e, t], n, r) => {
	let i = [], a = 0, o = 0;
	for (; o < t;) {
		let { pre: { origin: s, size: c }, post: { origin: l, size: u }, increment: d } = K(t, o, Math.min(n, t), r), f = [];
		for (; a < e;) {
			let { pre: { origin: t, size: i }, post: { origin: o, size: d }, increment: p } = K(e, a, Math.min(n, e), r);
			f.push({
				pre: {
					origin: [s, t],
					size: [c, i]
				},
				post: {
					origin: [l, o],
					size: [u, d]
				}
			}), a += p;
		}
		i.push(f), a = 0, o += d;
	}
	return i;
}, ke = (e, t, n, r) => (e * n + t + 1) / r, J = (e, t) => {
	let n = e.predict(t);
	if (!O(n)) throw Error(d);
	if (D(n)) return n;
	throw Error(u(n.shape));
};
async function* Ae(e, t, { output: n, progress: r, progressOutput: i }, a, { originalImageSize: o, patchSize: s, padding: l = 0 }, { tensorAsBase64: u }) {
	let { model: d, modelDefinition: f } = a, p = f.scale ?? 1;
	if (s) {
		let [a, c] = t.shape.slice(1), m = q([c, a], s, l);
		yield;
		let h, g = m.length * m[0].length;
		for (let a = 0; a < m.length; a++) {
			let o = m[a], s = o.length, c;
			yield [c, h];
			for (let l = 0; l < s; l++) {
				let { pre: m, post: _ } = o[l];
				yield [h, c];
				let v = t.slice([0, ...m.origin], [-1, ...m.size]);
				yield [
					h,
					c,
					v
				];
				let y = J(d, v);
				v.dispose(), yield [
					h,
					c,
					y
				];
				let b = [
					0,
					_.origin[0] * p,
					_.origin[1] * p
				], x = [
					-1,
					_.size[0] * p,
					_.size[1] * p
				], S = y.slice(b, x);
				y.dispose(), yield [
					h,
					c,
					S
				];
				let C = P(e, S, f.postprocess, W(f.outputRange));
				if (yield [
					h,
					c,
					C
				], r !== void 0 && j(r)) {
					let t = ke(a, l, s, g);
					if (le(r)) r(t);
					else {
						let o = C.squeeze(), s = {
							row: a,
							col: l,
							patchCoordinates: {
								pre: m,
								post: _
							}
						};
						if (ue(r, n, i)) r(t, o, s);
						else {
							let n = u(e, o);
							o.dispose(), r(t, n, s);
						}
					}
				}
				yield [
					h,
					c,
					C
				], c = G(e, [c, C], 2), C.dispose(), yield [h, c];
			}
			h = G(e, [h, c], 1), c.dispose(), yield [h];
		}
		let _ = P(e, h.clone(), U(e, o, p));
		h?.dispose(), yield [_];
		let v = _.squeeze();
		return _.dispose(), v;
	}
	r && A(c);
	let m = J(d, t);
	yield [m];
	let h = P(e, m.clone(), f.postprocess, W(f.outputRange), U(e, o, p));
	m.dispose(), yield [h];
	let g = h.squeeze();
	return h.dispose(), g;
}
async function* je(e, t, n, r, { getImageAsTensor: i, tensorAsBase64: a }) {
	let o = await i(e, Oe(t));
	yield o;
	let s = o.shape, { patchSize: c, padding: l, modelInputShape: u } = we(e, r, n, s), d = P(e, o, r.modelDefinition.preprocess, Ee(e, r.modelDefinition.inputRange), u ? Te(e, u) : void 0);
	yield d;
	let f = Ae(e, d, {
		output: n.output,
		progressOutput: n.progressOutput,
		progress: n.progress
	}, r, {
		originalImageSize: s,
		patchSize: c,
		padding: l
	}, { tensorAsBase64: a }), p = await f.next();
	for (yield p.value; !p.done;) p = await f.next(), Array.isArray(p.value) ? yield [...p.value, d] : O(p.value) ? yield [p.value, d] : yield d;
	d.dispose();
	let m = p.value;
	if (n.output === "tensor") return m;
	let h = a(e, m);
	return m.dispose(), h;
}
async function Me(e, t, { signal: n, awaitNextFrame: r, ...i }, a, { checkValidEnvironment: o, ...s }) {
	o(t, {
		output: i.output,
		progressOutput: i.progressOutput
	});
	let c = F(e, n || a.signal, r);
	await c();
	let l = await M(je(e, t, i, a, s), c);
	return await c(), l;
}
//#endregion
//#region node_modules/.pnpm/upscaler@1.0.0_@tensorflow+tfjs@4.22.0_seedrandom@3.0.5_/node_modules/upscaler/dist/browser/esm/upscalerjs/src/shared/upscaler.js
var Ne = a;
function Y({ tf: e, getUpscaleOptions: t, checkValidEnvironment: n, getImageAsTensor: r, tensorAsBase64: i, loadModel: a }) {
	class o {
		_opts;
		_model;
		ready;
		_abortController = new AbortController();
		constructor(t = {}) {
			this._opts = { ...t }, this._model = a(e, xe(e, this._opts.model || Ne)), this.ready = new Promise((t, n) => {
				this._model.then(() => B(e, this._model, this._opts.warmupSizes || [], void 0, { signal: this._abortController.signal })).then(t).catch(n);
			});
		}
		async execute(a, o) {
			let s = {
				checkValidEnvironment: n,
				getImageAsTensor: r,
				tensorAsBase64: i
			};
			await this.ready;
			let c = await this._model;
			return Me(e, a, t(o), {
				...c,
				signal: this._abortController.signal
			}, s);
		}
		upscale = this.execute.bind(this);
		warmup = async (t = [], n) => (await this.ready, B(e, this._model, t, n, { signal: this._abortController.signal }));
		abort = () => {
			this._abortController.abort(), this._abortController = new AbortController();
		};
		dispose = async () => {
			await this.ready;
			let { model: t, modelDefinition: n } = await this._model;
			n.teardown && await n.teardown(e), t.dispose();
		};
		getModel = () => this._model;
	}
	return o;
}
//#endregion
//#region node_modules/.pnpm/upscaler@1.0.0_@tensorflow+tfjs@4.22.0_seedrandom@3.0.5_/node_modules/upscaler/dist/browser/esm/upscalerjs/src/browser/args.browser.js
var X = (e) => e === "tensor" ? "tensor" : "base64", Pe = ({ output: e, progressOutput: t, ...n } = {}) => ({
	...n,
	output: X(e),
	progressOutput: X(t || e)
}), Fe = {
	jsdelivr: (e, t, n) => `https://cdn.jsdelivr.net/npm/${e}@${t}/${n}`,
	unpkg: (e, t, n) => `https://unpkg.com/${e}@${t}/${n}`
}, Ie = ["jsdelivr", "unpkg"], Le = (e, t, n) => Error([
	`Could not resolve URL ${t} for package ${n?.name}@${n?.version}`,
	"Errors include:",
	...e.map(([e, t]) => `- ${e}: ${t.message}`)
].join("\n"));
async function Re(e, t) {
	let { modelType: n, _internals: r, path: i } = t;
	if (i) return await V(e, i, n);
	if (!r) throw y("Missing internals");
	let a = [];
	for (let t of Ie) {
		let i = Fe[t];
		try {
			return await V(e, i(r.name, r.version, r.path), n);
		} catch (e) {
			a.push([t, e instanceof Error ? e : /* @__PURE__ */ Error(`There was an unknown error: ${JSON.stringify(e)}`)]);
		}
	}
	throw Le(a, i || r.path, r);
}
var ze = async (e, t) => {
	let n = await t;
	fe(n);
	let r = ve(n);
	return {
		model: await Re(e, r),
		modelDefinition: r
	};
}, Be = "https://upscalerjs.com/documentation/troubleshooting#environment-disallows-base64", Ve = "https://upscalerjs.com/documentation/troubleshooting#environment-disallows-string-input", He = () => Error(["Environment does not support a string URL as an input format.", `For more information, see ${Ve}.`].join("\n")), Ue = () => Error(["Environment does not support base64 as an output format.", `For more information, see ${Be}.`].join("\n")), Z = (e) => Error([`Unsupported dimensions for incoming pixels: ${e.shape.length}.`, "Only 3 or 4 rank tensors are supported."].join("\n")), We = () => Error(["Failed to load image"].join(" ")), Ge = (e) => new Promise((t, n) => {
	let r = new Image();
	r.src = e, r.crossOrigin = "anonymous", r.onload = () => t(r), r.onerror = () => n(We());
}), Q = (t) => e(t), Ke = async (e, t) => O(e) ? e : oe(e) ? Q(await Ge(e)) : Q(e), qe = async (e, t) => {
	let n = await Ke(t, e);
	if (ae(n)) {
		let e = n.expandDims(0);
		return n.dispose(), e;
	}
	if (D(n)) return n;
	throw Z(n);
}, Je = (e, t) => {
	let n = De(e, t), [r, i] = t.shape, a = new ImageData(i, r);
	a.data.set(n);
	let o = document.createElement("canvas");
	o.width = i, o.height = r;
	let s = o.getContext("2d");
	if (!s) throw Error("No context found");
	return s.putImageData(a, 0, 0), o.toDataURL();
}, $ = (e) => {
	try {
		if (new Image(), !("createElement" in document)) throw e();
	} catch {
		throw e();
	}
}, Ye = Y({
	tf: n,
	getUpscaleOptions: Pe,
	loadModel: ze,
	getImageAsTensor: qe,
	tensorAsBase64: Je,
	checkValidEnvironment: (e, { output: t = "base64", progressOutput: n }) => {
		typeof e == "string" && $(He), (n === "base64" || t === "base64") && $(Ue);
	}
});
//#endregion
export { p as AbortError, Ye as default, q as getPatchesFromImage, Y as getUpscaler };
