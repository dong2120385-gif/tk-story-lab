// Only relocate this site's stored media endpoints, never upstream/provider URLs.
const historicalHosts = new Set(['rh-story-lab.dong2120385.chatgpt.site', 'tk-story-lab.dong2120385.chatgpt.site', 'rh-story-lab.finemacaw128.chatgpt.site', 'tkh3.dong2120385.chatgpt.site']);
export function relocateSiteMedia(value: unknown, origin: string): unknown {
 if (typeof value === 'string') {
  try {
   const url = new URL(value);
   if (historicalHosts.has(url.hostname) && url.protocol === 'https:' && !url.username && !url.password &&
    (url.pathname.startsWith('/api/runninghub/workflow-video/') || url.pathname === '/api/runninghub/native-media' ||
     (url.pathname === '/api/runninghub/native-workflow' && ['frame','video','media'].some(key => url.searchParams.has(key)))))
    return new URL(url.pathname + url.search + url.hash, origin).href;
  } catch {}
  return value;
 }
 if (Array.isArray(value)) return value.map(item => relocateSiteMedia(item, origin));
 if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,relocateSiteMedia(item,origin)]));
 return value;
}
export async function relocateMediaResponse(response: Response, request: Request): Promise<Response> {
 if (!response.headers.get('content-type')?.includes('application/json')) return response;
 const data = await response.json();
 const headers = new Headers(response.headers);
 headers.delete('content-length');
 return Response.json(relocateSiteMedia(data,new URL(request.url).origin),{status:response.status,headers});
}
