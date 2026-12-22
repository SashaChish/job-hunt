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
  // The addresses the sections had before they moved under General, and before the rules stopped naming one role,
  // so that a bookmark still arrives: Search terms became Titles, and Titles became Role.
  redirects: {
    '/settings/search-terms': '/settings/general/role',
    '/settings/location': '/settings/general/location',
    '/settings/salary': '/settings/general/pay',
    '/settings/seniority': '/settings/general/level',
    '/settings/language': '/settings/general/languages',
    '/settings/cv-match': '/settings/general/cv',
    '/settings/freshness': '/settings/general/freshness',
    '/settings/general/titles': '/settings/general/role',
    '/settings/general/salary': '/settings/general/pay',
    '/settings/general/seniority': '/settings/general/level',
    '/settings/general/language': '/settings/general/languages',
    '/settings/general/cv-match': '/settings/general/cv',
  },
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
