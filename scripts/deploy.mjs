import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { assetManifest, configNames, loadConfig, validAsset } from './config.mjs';
import { signR2Get } from './r2.mjs';

const sourceRoot = fileURLToPath(new URL('../', import.meta.url));
const api = 'https://neocities.org/api';
const maxBytes = 95 * 1024 * 1024;
class DeploymentError extends Error {}
const fail = message => { throw new DeploymentError(message); };
const digest = bytes => createHash('sha1').update(bytes).digest('hex');

function required(env, name) {
  if (typeof env[name] !== 'string' || !env[name].trim()) fail(`Missing ${name}. See docs/deployment.md.`);
  return env[name];
}

export async function prepareWorkspace(source, root, env) {
  // Copy public sources only. Never read or relocate the owner's local overrides/assets.
  await mkdir(path.join(root, 'config'));
  await mkdir(path.join(root, 'scripts'));
  for (const file of ['package.json', 'eleventy.config.js', 'scripts/config.mjs']) await copyFile(path.join(source, file), path.join(root, file));
  for (const name of configNames) {
    await copyFile(path.join(source, `config/${name}.example.json`), path.join(root, `config/${name}.example.json`));
    const secretName = `HYPNO_${name.toUpperCase()}_JSON`;
    const raw = required(env, secretName);
    let value;
    try { value = JSON.parse(raw); } catch { fail(`Invalid JSON in ${secretName}.`); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${secretName} must contain a JSON object.`);
    await writeFile(path.join(root, `config/${name}.local.json`), JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  }
  const local = path.join(source, 'src/assets/local');
  await cp(path.join(source, 'src'), path.join(root, 'src'), {
    recursive: true,
    filter: async entry => {
      if (entry === local || entry.startsWith(local + path.sep)) return false;
      if ((await lstat(entry)).isSymbolicLink()) fail('Symbolic links are not allowed in deployment sources.');
      return true;
    }
  });
  let config;
  try { config = await loadConfig(root, false); }
  catch (error) { fail(error.message); } // The configuration validator omits input values.
  if (config.effects.soundAvailable) fail('Neocities free deploy requires effects.soundAvailable=false in HYPNO_EFFECTS_JSON.');
  return config;
}

export function deploymentAssets(config) {
  const files = new Map();
  for (const side of ['left', 'right']) {
    for (const [kind, file] of Object.entries(config.assets[side])) {
      if (file.startsWith('assets/local/')) files.set(file, (files.get(file) ?? false) || ['default', 'active'].includes(kind));
    }
  }
  if (config.profile.avatarEnabled && config.assets.avatar.startsWith('assets/local/')) files.set(config.assets.avatar, true);
  return files;
}

async function responseBytes(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) fail('Deployment download exceeds the size limit.');
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body ?? []) {
    length += chunk.byteLength;
    if (length > limit) fail('Deployment download exceeds the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function downloadAssets(config, root, env, fetchImpl = fetch) {
  const settings = {
    endpoint: required(env, 'R2_ENDPOINT'), bucket: required(env, 'R2_BUCKET'),
    accessKeyId: required(env, 'R2_ACCESS_KEY_ID'), secretAccessKey: required(env, 'R2_SECRET_ACCESS_KEY')
  };
  const prefix = env.R2_PREFIX || '';
  if (prefix && !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?$/.test(prefix)) fail('Invalid R2_PREFIX.');
  let downloaded = 0;
  let optionalMissing = 0;
  let size = 0;
  for (const [file, requiredAsset] of deploymentAssets(config)) {
    const key = [prefix.replace(/\/$/, ''), file.slice('assets/local/'.length)].filter(Boolean).join('/');
    let signed;
    try { signed = signR2Get({ ...settings, key }); } catch (error) { fail(error.message); }
    let response;
    try { response = await fetchImpl(signed.url, { headers: signed.headers, redirect: 'error', signal: AbortSignal.timeout(60000) }); }
    catch { fail('R2 download failed. Check endpoint, credentials and connectivity.'); }
    if (response.status === 404 && !requiredAsset) { await response.body?.cancel(); optionalMissing++; continue; }
    if (!response.ok) { await response.body?.cancel(); fail(`R2 download failed (HTTP ${response.status}). Check configured object paths and read permissions.`); }
    const bytes = await responseBytes(response, maxBytes - size);
    if (!bytes.length) fail('R2 returned an empty asset.');
    size += bytes.length;
    const destination = path.join(root, 'src', file);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, bytes, { flag: 'wx' });
    downloaded++;
  }
  const manifest = await assetManifest(config, root, false);
  for (const [file, requiredAsset] of deploymentAssets(config)) {
    if (requiredAsset && !manifest.files.includes(file)) fail('A required downloaded asset was rejected by the build validator.');
  }
  return { downloaded, optionalMissing };
}

export async function collectOutput(root) {
  if ((await lstat(root)).isSymbolicLink()) fail('Deployment output cannot be a symbolic link.');
  const files = [];
  let total = 0;
  const visit = async directory => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) fail('Symbolic links are not allowed in deployment output.');
      if (entry.isDirectory()) { await visit(absolute); continue; }
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      const allowed = relative === 'index.html'
        || /^assets\/(css|js)\/[A-Za-z0-9_/-]+\.(css|js)$/.test(relative)
        || validAsset(relative, 'image');
      if (!entry.isFile() || !allowed) fail('Deployment output contains a file outside the site allowlist.');
      const bytes = await readFile(absolute);
      total += bytes.length;
      if (total > maxBytes) fail('Deployment output exceeds 95 MiB.');
      files.push({ path: relative, bytes, hash: digest(bytes) });
    }
  };
  await visit(root);
  if (!files.some(file => file.path === 'index.html')) fail('Deployment output is missing index.html.');
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export async function publish(files, token, { fetchImpl = fetch, sleep = delay, now = Date.now, log = console.log } = {}) {
  if (!token || /[\r\n]/.test(token)) fail('Missing or invalid NEOCITIES_API_KEY.');
  const request = async (route, options = {}) => {
    let response;
    try {
      response = await fetchImpl(`${api}/${route}`, {
        ...options, headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(120000)
      });
    } catch { fail('Neocities request failed. Check connectivity and retry the workflow.'); }
    let data;
    try { data = await response.json(); } catch { fail('Neocities returned an invalid response.'); }
    if (!response.ok || data.result !== 'success') fail(`Neocities request failed (HTTP ${response.status}). Check API key, quota and allowed file types.`);
    return data;
  };
  const listed = await request('list');
  if (!Array.isArray(listed.files)) fail('Neocities returned an invalid file list.');
  const remote = new Map(listed.files.filter(file => !file.is_directory).map(file => [file.path, file.sha1_hash]));
  const changed = files.filter(file => remote.get(file.path) !== file.hash);
  if (!changed.length) { log('Neocities is already up to date.'); return 0; }
  // Respect Neocities' ten-minute interval, including manual uploads outside this workflow.
  const lastUpdate = Math.max(0, ...listed.files.map(file => Date.parse(file.updated_at) || 0));
  const waitMs = Math.min(600000, Math.max(0, lastUpdate + 600000 - now()));
  if (waitMs) { log('Waiting for the Neocities ten-minute update interval.'); await sleep(waitMs); }
  const body = new FormData();
  for (const file of changed) body.append(file.path, new Blob([file.bytes]), path.posix.basename(file.path));
  await request('upload', { method: 'POST', body });
  const verified = await request('list');
  if (!Array.isArray(verified.files)) fail('Neocities verification returned an invalid file list.');
  const hashes = new Map(verified.files.filter(file => !file.is_directory).map(file => [file.path, file.sha1_hash]));
  if (files.some(file => hashes.get(file.path) !== file.hash)) fail('Neocities verification failed. Retry the workflow to upload remaining changes.');
  log(`Published and verified ${changed.length} changed files. Existing unrelated files were retained.`);
  return changed.length;
}

function buildSite(source, root) {
  const childEnv = { HYPNO_PUBLIC_BUILD: '0', NODE_ENV: 'production' };
  for (const key of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP']) if (process.env[key]) childEnv[key] = process.env[key];
  const result = spawnSync(process.execPath, [path.join(source, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: root, env: childEnv, encoding: 'utf8', windowsHide: true, timeout: 120000
  });
  if (result.status !== 0) fail('Personalized build failed. Validate the same configuration locally with npm run build.');
}

export async function runDeploy({ source = sourceRoot, env = process.env, dryRun = true, fetchImpl = fetch, log = console.log } = {}) {
  // Only this newly-created temporary directory is removed, including on failure.
  const temporaryParent = await realpath(tmpdir());
  const root = await mkdtemp(path.join(temporaryParent, 'hypno-deploy-'));
  try {
    if (!dryRun) required(env, 'NEOCITIES_API_KEY');
    const config = await prepareWorkspace(source, root, env);
    const { downloaded, optionalMissing } = await downloadAssets(config, root, env, fetchImpl);
    log(`R2: downloaded ${downloaded} assets; ${optionalMissing} optional static alternatives missing.`);
    buildSite(source, root);
    const files = await collectOutput(path.join(root, '_site'));
    // Configured profile text is public; operational credentials must never be compiled.
    const sensitive = Object.entries(env).filter(([key, value]) => /^(R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY|NEOCITIES_API_KEY)$/.test(key) && value?.length >= 8).map(([, value]) => value);
    for (const file of files.filter(file => /\.(html|css|js|json|svg)$/.test(file.path))) {
      if (sensitive.some(value => file.bytes.includes(Buffer.from(value)))) fail('An operational credential was found in compiled output.');
    }
    if (dryRun) { log(`Dry run passed: ${files.length} output files validated. Nothing uploaded to Neocities.`); return { files: files.length, uploaded: 0 }; }
    return { files: files.length, uploaded: await publish(files, env.NEOCITIES_API_KEY, { fetchImpl, log }) };
  } finally {
    const actual = await realpath(root);
    if (actual !== root || path.dirname(actual) !== temporaryParent || !path.basename(actual).startsWith('hypno-deploy-')) fail('Refusing to clean an unexpected temporary path.');
    await rm(actual, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--dry-run')) fail('Only --dry-run is supported.');
    await runDeploy({ dryRun: args.includes('--dry-run') });
  } catch (error) {
    console.error(error instanceof DeploymentError ? error.message : 'Deployment failed. Check configuration and service availability; no private response details were logged.');
    process.exitCode = 1;
  }
}
