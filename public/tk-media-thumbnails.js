// Local MP4 storage does not implement the upstream CDN snapshot query.
// Decode a preview in the browser; never modify stored media or project data.
(() => {
 const attempts = new WeakMap(), cache = new Map();
 let queue = Promise.resolve(), scheduled = false;
 function capture(url) {
  return new Promise((resolve, reject) => {
   const video = document.createElement('video');
   video.muted = true; video.playsInline = true; video.preload = 'auto';
   const timeout = setTimeout(() => finish(new Error('Preview timeout')), 20000);
   let done = false;
   function finish(error, image) {
    if (done) return; done = true; clearTimeout(timeout);
    video.onloadeddata = video.onseeked = video.onerror = null;
    video.removeAttribute('src'); video.load();
    error ? reject(error) : resolve(image);
   }
   function draw() {
    try {
     if (!video.videoWidth) throw Error('No video frame');
     const canvas = document.createElement('canvas');
     canvas.width = Math.min(320, video.videoWidth);
     canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
     canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
     finish(null, canvas.toDataURL('image/jpeg', 0.8));
    } catch (error) { finish(error); }
   }
   video.onerror = () => finish(Error('Preview unavailable'));
   video.onloadeddata = () => {
    video.onloadeddata = null;
    const target = Math.min(1, Math.max(0, video.duration / 2));
    if (!target) draw(); else { video.onseeked = draw; video.currentTime = target; }
   };
   video.src = url;
  });
 }
 function scan() {
  scheduled = false;
  for (const image of document.querySelectorAll('img[src*="ci-process=snapshot"]')) {
   const original = image.getAttribute('src');
   if (attempts.get(image) === original) continue;
   let url; try { url = new URL(original, location.origin); } catch { continue; }
   if (url.origin !== location.origin || !url.pathname.startsWith('/api/runninghub/workflow-video/') || !url.pathname.endsWith('.mp4')) continue;
   attempts.set(image, original); url.search = ''; url.hash = '';
   if (!cache.has(url.href)) {
    const job = queue.then(() => capture(url.href));
    cache.set(url.href, job); queue = job.catch(() => {});
   }
   cache.get(url.href).then(data => {
    if (image.isConnected && image.getAttribute('src') === original) image.src = data;
   }).catch(() => {});
  }
 }
 function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(scan); } }
 function start() { schedule(); new MutationObserver(schedule).observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['src']}); }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true}); else start();
})();
