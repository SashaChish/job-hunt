// @ts-check
import node from '@astrojs/node';
import react from '@astrojs/react';
import { defineConfig, envField } from 'astro/config';
import { fileURLToPath } from 'node:url';

const dashboardDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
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
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret' }),
      CRAWL_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  server: { open: true },
  devToolbar: { enabled: false },
  vite: { define: { DASHBOARD_DIR: JSON.stringify(dashboardDir) } },
});
