# RU Agent in the TK storyboard

The second storyboard launcher uses RunningHub's official `canvas-main` Agent through its HTTP rich-stream transport. It does not embed the official website or use the existing Story Agent as a substitute. The original storyboard assistant remains intact.

## Authorization

Open a saved episode's storyboard and select **RU 官方 Agent → 连接设置**. Supply the official RunningHub CN login Token once. The server derives the user ID from the token, validates it against the official session-list API, and encrypts it in private R2 with AES-GCM. No token goes to localStorage, the model's message, or API responses. Reconnect if the authorization expires. An official website browser login alone does not authorize TK's backend; there is no verified OAuth exchange in the observed API.

Only the existing authenticated TK owner may use these routes. Write requests also require a same-origin Origin header.

## Read and write scope

- `read_canvas` maps the current saved episode's shots to `tk-shot:<id>` nodes.
- `update_canvas_node` accepts `params.prompt` (storyboard body) and integer `params.duration` (1–60 seconds).
- Body edits save the native rich-text `narrativeCache` and `narrativeDirty`, using the same endpoint as the native editor. Bound asset records are preserved.
- Every write displays a diff, checks episode membership and the previously read snapshot, saves through `/aivideo/shots/update`, and reads back the saved shot before reporting `applied`.
- Execution receipts block duplicate tool application. The receipt is saved before the official resume call, so a resume transport failure cannot repeat a write.
- Undo requires the current shot to match the last saved edit. An uncertain write can be checked by readback without replaying it.
- Save/undo emits `tk-ru-storyboard-changed`; the native storyboard reloads its detail store and emits its existing `regenerated` event. Full-page reload is not used.

Generation, deletion, uploads, arbitrary endpoints, arbitrary model parameters, and other episodes are not exposed as tools. Official Canvas skills requiring these capabilities cannot execute through this adapter.

## Observed protocol sources

- User-selected canvas: https://www.runninghub.cn/project/canvas/2112594276442865666
- Official served client: https://www.runninghub.cn/project/assets/index-DPoTeZiK.js
- Capability dispatcher: https://www.runninghub.cn/project/assets/canvasCapabilityDispatch-DKLMUZOz.js
- Agent configuration: `POST /canvas/config/query`, type `CANVAS_NEW_AGENT`
- Agent transport: `/canvas/agent/cac/api/v1/chat/stream`
- Tool continuation: `/canvas/agent/cac/api/v1/chat/client-tools/resume/stream`
- Tool records: RS byte + JSON + newline, `runninghub.client-tool-call.v1` and `runninghub.client-tool-result.v1`

## Verification

`node tests/official-canvas-agent.cjs` exercises the actual adapter against a simulated upstream and saved-shot API: chunked streams, official auth failure, encrypted storage, real read/update mapping, diff, stale snapshots, duplicate decisions, undo conflicts, ambiguous write recovery, and owner/origin boundaries. It does not create paid media or claim live official-agent success.

A real account authorization and an interactive RU read/modify exchange remain required for live end-to-end acceptance. Never describe an unconnected installation as a verified connected Agent.
