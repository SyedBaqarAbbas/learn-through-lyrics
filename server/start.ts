import { createServer } from 'node:http';
import { serveMusicApi } from './musicApi.ts';

// Optional standalone service for static deployments behind an HTTPS reverse proxy.
const origin = process.env.LTL_APP_ORIGIN;
const port = Number(process.env.PORT ?? 8787);
createServer((req, res) => {
  if (origin) {
    if (req.headers.origin !== origin) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  return serveMusicApi(req, res);
}).listen(port, '127.0.0.1', () => {
  console.log(`LTL music API listening at http://127.0.0.1:${port}/api/music`);
});
