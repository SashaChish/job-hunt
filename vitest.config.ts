import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { DASHBOARD_DIR: JSON.stringify(fileURLToPath(new URL('.', import.meta.url))) },
  // The worktrees of Claude Code's agents are copies of the project under .claude/worktrees.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
});
