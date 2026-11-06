// Local projects stay local; cloud project entry uses the same hosted TK session.
process.env.TK_LOCAL_HOSTED_ORIGIN='https://rh-story-lab.dong2120385.chatgpt.site';
process.argv=[process.execPath,new URL('./run-framework.mjs',import.meta.url).pathname,'dev','--host','127.0.0.1'];
await import('./run-framework.mjs');
