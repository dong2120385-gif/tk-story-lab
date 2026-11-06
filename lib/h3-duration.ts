import type { Shot } from "./story-store";

export function h3GenerationSeconds(shot: Pick<Shot,"duration"|"h3Duration">) {
 const seconds=Number(shot.h3Duration??shot.duration);
 return Math.max(1,Math.min(30,Math.round(Number.isFinite(seconds)?seconds:15)));
}
