export async function GET(){const key=process.env.OPENAI_API_KEY||"";return Response.json({ai:Boolean(key),model:key?(process.env.OPENAI_MODEL||"gpt-4.1-mini"):"fallback"})}
