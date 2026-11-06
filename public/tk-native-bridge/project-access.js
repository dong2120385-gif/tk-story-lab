//#region lib/native-project-access.ts
function e(e) {
	let t = e;
	return t?.name === "AbortError" || t?.code === "ERR_CANCELED" || [401, 403].includes(Number(t?.response?.status)) || [
		401,
		403,
		412
	].includes(Number(t?.code));
}
async function t(t) {
	if (!t.hasToken) return { kind: "login" };
	if (!/^\d+$/.test(t.projectId)) return { kind: "unavailable" };
	if (t.fetchAccess) try {
		let e = await t.fetchAccess(t.projectId);
		if (e?.mode === "WORKBENCH") return { kind: "allow" };
		if (e?.mode === "PREVIEW") return {
			kind: "redirect",
			path: t.previewPath
		};
	} catch (t) {
		if (e(t)) throw t;
	}
	try {
		let e = await t.fetchOwnedProject(t.projectId);
		if (e && String(e.id) === t.projectId) return { kind: "allow" };
	} catch (t) {
		if (e(t)) throw t;
	}
	try {
		let e = await t.fetchProcessPreview(t.projectId, t.episodeId);
		if (e && typeof e == "object") return {
			kind: "redirect",
			path: t.previewPath
		};
	} catch (t) {
		if (e(t)) throw t;
	}
	return { kind: "unavailable" };
}
//#endregion
export { t as resolveNativeProjectAccess };
