# MiniMax H3 RH Enhanced — 国内生成通道

TK preserves H3W1 (the original international saved workflow) and adds a distinct `tk-minimax-h3-rh-enhanced-cn` selection named `MiniMax H3 RH Enhanced · 国内`.

Generation, polling and tail-frame uploads are pinned to `https://www.runninghub.cn`, independent of `RUNNINGHUB_API_BASE` or `RUNNINGHUB_SEEDANCE_API_BASE`. Credentials use `RUNNINGHUB_CN_API_KEY`, then the existing domestic `RUNNINGHUB_SEEDANCE_API_KEY` / `RUNNINGHUB_MODEL_API_KEY`. They never fall back to the international workflow key.

The source Story model 64 is used only to compile saved-shot prompts and reference mentions; no Story video-generation request is proxied. The Enhanced submit uses `/openapi/v2/rhart-video/minimax-h3-rh-enhanced/ref2va`; results use `/openapi/v2/query`. All accepted controls are validated, including 4–15 seconds and 480p / 768p / 1080p. Excess references or invalid controls fail instead of silently truncating or changing them.

The payload uses the official CN API field-key mapping, observed in the actively served public request template:

- `84##value`: prompt
- `73##aspect_ratio`: aspect ratio
- `73##megapixels`: resolution
- `74##value`: duration
- `225##value`: audio mode
- nine image slots: `204`, `210`, `209`, `208`, `207`, `206`, `205`, `211`, `212` (`##image`)
- three video slots: `178`, `155`, `214` (`##video`)
- drive audio and three reference audio slots: `200`, `218`, `219`, `220` (`##audio`)

Sources (observed 2026-10-21):

- https://www.runninghub.cn/call-api/api-detail/2102407820434608129
- https://s.apifox.cn/apidoc/docs-site/5493651/api-520877434

A current-shot submission stores episode/shot/project context before creating a task, uses the existing atomic shot gate, and keeps unknown submissions locked against duplicate billing. For later shots, the selected previous original video and the actual decoded last frame are hash-checked; the exact frame is uploaded to the CN service and occupies reference slot 1. Identity references follow it, with prompt image numbers shifted.

A dedicated authenticated callback re-queries the CN API rather than trusting a callback-supplied media URL. Enhanced jobs are excluded from the international WebSocket receiver. Completed MP4 bytes and hashes are saved to the same current-shot ledger. Existing return polling, selection, history, composition and cancellation state synchronization are reused.

Verification: `tests/rh-enhanced-video.cjs` and `tests/rh-enhanced-callback.cjs` cover the provider, payload, regional routing, current-shot submission, actual-tail evidence, callback boundaries, persistence and cancellation using simulated upstream responses. No paid generation is performed by these tests. A live generation is still required to validate the account's current model entitlement and output.
