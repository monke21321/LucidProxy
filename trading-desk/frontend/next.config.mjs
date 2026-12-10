/** API calls are proxied server-side to the Python backend, so the browser never needs backend secrets. */
const backend = process.env.BACKEND_URL || "http://localhost:8000";

import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  reactStrictMode: true,
  // this app lives in a subfolder of a repo with its own unrelated build config
  turbopack: { root: here },
  outputFileTracingRoot: here,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};
