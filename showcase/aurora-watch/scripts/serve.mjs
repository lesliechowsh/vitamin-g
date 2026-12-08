/**
 * Minimal production preview: serves the single-file build on port 3000.
 *   bun run start   →   http://127.0.0.1:3000/
 */
import path from 'node:path';

const file = path.resolve('dist/index.html');
const server = Bun.serve({
  port: Number(process.env.PORT || 3000),
  fetch() {
    return new Response(Bun.file(file), { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
});
console.log(`AURORA WATCH · ${file}\nhttp://127.0.0.1:${server.port}/`);
