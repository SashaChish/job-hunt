// @ts-check
import node from '@astrojs/node';
import react from '@astrojs/react';
import { defineConfig, envField } from 'astro/config';
import { fileURLToPath } from 'node:url';

const dashboardDir = fileURLToPath(new URL('.', import.meta.url));

// Pages are rendered on request so a new run shows up without a build.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  // A secret is read at run time from the environment or from .env, and never built into the server.
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret' }),
      CRAWL_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  server: { open: true },
  devToolbar: { enabled: false },
  // The built server runs from dist/, so source-relative URLs would not reach the data; this folder is fixed at build time.
  vite: { define: { DASHBOARD_DIR: JSON.stringify(dashboardDir) } },
});
