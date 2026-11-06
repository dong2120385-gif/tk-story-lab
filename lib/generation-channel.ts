// Video submission is deliberately separate from the official Story services.
// Reading catalogs, scripts, assets and storyboards must not enable model billing.
export const TK_VIDEO_CHANNEL = {
  model: "minimax-h3",
  label: "MiniMax H3G1 · 国内保存工作流",
  outputNodeId: "91",
  submit: "/api/runninghub/start",
  status: "/api/runninghub/status",
} as const;

export function acceptsWorkflowVideo(model: unknown): boolean {
  return model === undefined || model === TK_VIDEO_CHANNEL.model;
}

export const WORKFLOW_ONLY_ERROR = {
  code: "WORKFLOW_ONLY",
  error: "视频只能通过已保存的 MiniMax H3G1 国内 r2v 工作流生成。",
};
