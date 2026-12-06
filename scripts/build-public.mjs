import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['node_modules/@11ty/eleventy/cmd.cjs'], {
  stdio: 'inherit', env: { ...process.env, HYPNO_PUBLIC_BUILD: '1' }
});
process.exit(result.status ?? 1);
