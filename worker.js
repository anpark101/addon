// worker.js — Cloudflare Workers adapter (free tier, no credit card).
// Deploy: connect this repo in the Cloudflare dashboard (Workers & Pages
// → Create → Import a repository) or run `npx wrangler deploy`.
// The shared handler in src/addon.js uses only the Fetch API.
import { handleRequest } from './src/addon.js';

export default {
  fetch(request) {
    return handleRequest(request);
  },
};
