import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetManifest, configNames, loadConfig } from '../scripts/config.mjs';
import { collectOutput, deploymentAssets, downloadAssets, prepareWorkspace, publish, runDeploy } from '../scripts/deploy.mjs';
import { signR2Get } from '../scripts/r2.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const env = {
  ...Object.fromEntries(configNames.map(name => [`HYPNO_${name.toUpperCase()}_JSON`, '{}'])),
  HYPNO_PROFILE_JSON: '{"displayName":"[Deployment fixture]"}',
  R2_ENDPOINT: `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`,
  R2_BUCKET: 'generic-assets', R2_PREFIX: 'site',
  R2_ACCESS_KEY_ID: 'example-access-key', R2_SECRET_ACCESS_KEY: 'example-secret-key'
};
const temporary = async callback => {
  const parent = await mkdtemp(path.join(tmpdir(), 'hypno-deploy-test-'));
  try { return await callback(parent); }
  finally { assert.equal(path.dirname(parent), tmpdir()); await rm(parent, { recursive: true, force: true }); }
};
const response = (value, status = 200) => Response.json(value, { status });

test('R2 signs private GET requests and rejects credentials sent to other hosts or unsafe paths', () => {
  const signed = signR2Get({ endpoint: env.R2_ENDPOINT, bucket: env.R2_BUCKET, key: 'characters/left-active.gif', accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, now: new Date('2026-01-02T03:04:05Z') });
  assert.equal(signed.url, `${env.R2_ENDPOINT}/generic-assets/characters/left-active.gif`);
  assert.equal(signed.headers['x-amz-date'], '20260102T030405Z');
  assert.match(signed.headers.Authorization, /Signature=21965b0de8ca73ab73a27d0ef141452ee1b4f53cc7c67e32f9b86be3927265d0$/);
  assert.equal(signed.url.includes(env.R2_ACCESS_KEY_ID), false);
  const options = { endpoint: env.R2_ENDPOINT, bucket: env.R2_BUCKET, key: 'image.png', accessKeyId: 'key', secretAccessKey: 'secret' };
  for (const endpoint of ['http://example.com', 'https://example.com', `${env.R2_ENDPOINT}/other`, `${env.R2_ENDPOINT}?token=x`]) assert.throws(() => signR2Get({ ...options, endpoint }), /R2_ENDPOINT/);
  for (const key of ['../secret', 'a/../secret', '/image.png', 'a//b', 'a?b']) assert.throws(() => signR2Get({ ...options, key }), /object path/);
});

test('deployment preparation ignores original local files and validates JSON without printing values', () => temporary(async parent => {
  const original = path.join(parent, 'source');
  await mkdir(path.join(original, 'scripts'), { recursive: true });
  await cp(path.join(source, 'config'), path.join(original, 'config'), { recursive: true, filter: file => !file.endsWith('.local.json') });
  for (const file of ['package.json', 'eleventy.config.js', 'scripts/config.mjs']) await copyFile(path.join(source, file), path.join(original, file));
  await mkdir(path.join(original, 'src/assets/local'), { recursive: true });
  await writeFile(path.join(original, 'src/assets/local/unconfigured.png'), 'LOCAL_FIXTURE');
  await writeFile(path.join(original, 'config/profile.local.json'), 'ORIGINAL_FIXTURE');
  const root = path.join(parent, 'work');
  await mkdir(root);
  const config = await prepareWorkspace(original, root, env);
  assert.equal(config.profile.displayName, '[Deployment fixture]');
  assert.equal(await readFile(path.join(original, 'config/profile.local.json'), 'utf8'), 'ORIGINAL_FIXTURE');
  assert.equal(await readFile(path.join(original, 'src/assets/local/unconfigured.png'), 'utf8'), 'LOCAL_FIXTURE');
  await assert.rejects(access(path.join(root, 'src/assets/local')), { code: 'ENOENT' });
  for (const [name, value, expected] of [['HYPNO_PROFILE_JSON', '', /Missing HYPNO_PROFILE_JSON/], ['HYPNO_PROFILE_JSON', 'DO_NOT_PRINT', /Invalid JSON/], ['HYPNO_EFFECTS_JSON', '{"soundAvailable":true}', /soundAvailable=false/], ['HYPNO_EFFECTS_JSON', '{"durationMs":"DO_NOT_PRINT"}', /durationMs/]]) {
    const work = await mkdtemp(path.join(parent, 'invalid-'));
    await assert.rejects(prepareWorkspace(source, work, { ...env, [name]: value }), error => expected.test(error.message) && !error.message.includes('DO_NOT_PRINT'));
  }
}));

test('R2 downloads only configured images, permits absent optional stills and fails before publication on errors', () => temporary(async root => {
  await cp(path.join(source, 'src/assets/placeholders'), path.join(root, 'src/assets/placeholders'), { recursive: true });
  const config = await loadConfig(source, true);
  const calls = [];
  const mock = async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'error');
    assert.match(options.headers.Authorization, /^AWS4-HMAC-SHA256 /);
    return url.includes('/characters/') && url.endsWith('.png') ? new Response('', { status: 404 }) : new Response(url.endsWith('.gif') ? 'GIF89a' : png);
  };
  assert.equal(deploymentAssets(config).has(config.assets.sound), false);
  const result = await downloadAssets(config, root, env, mock);
  assert.deepEqual(result, { downloaded: 5, optionalMissing: 4 });
  assert.equal(calls.length, 9);
  assert.ok(calls.every(url => url.startsWith(`${env.R2_ENDPOINT}/generic-assets/site/`)));
  assert.ok(calls.every(url => !url.includes('audio') && !url.endsWith('.json')));
  await assert.rejects(downloadAssets(config, root, { ...env, R2_PREFIX: '../invalid' }, mock), /R2_PREFIX/);
  for (const status of [403, 404, 500]) await assert.rejects(downloadAssets(config, root, env, async () => new Response('PRIVATE_RESPONSE', { status })), error => error.message.includes(`HTTP ${status}`) && !error.message.includes('PRIVATE_RESPONSE'));
}));

test('output validation rejects private configuration, audio and missing entry point', () => temporary(async root => {
  await assert.rejects(collectOutput(root), /index.html/);
  await writeFile(path.join(root, 'index.html'), '<!doctype html>');
  assert.equal((await collectOutput(root)).length, 1);
  for (const filename of ['.env', 'profile.local.json', 'pendulum.mp3']) {
    await writeFile(path.join(root, filename), 'GENERIC_FIXTURE');
    await assert.rejects(collectOutput(root), /allowlist/);
    await rm(path.join(root, filename));
  }
}));

test('Neocities uploads only changed files, waits for rate limit, verifies hashes and never deletes', async () => {
  const bytes = Buffer.from('GENERIC_PAGE');
  const file = { path: 'index.html', bytes, hash: createHash('sha1').update(bytes).digest('hex') };
  const calls = [];
  const waits = [];
  const now = Date.parse('2026-01-02T00:00:00Z');
  const mock = async (url, options) => {
    calls.push(url);
    assert.equal(options.headers.Authorization, 'Bearer example-token');
    if (url.endsWith('/upload')) {
      assert.equal(options.method, 'POST');
      assert.deepEqual([...options.body.keys()], ['index.html']);
      assert.equal(await options.body.get('index.html').text(), 'GENERIC_PAGE');
      return response({ result: 'success' });
    }
    return response({ result: 'success', files: [{ path: 'index.html', sha1_hash: calls.length === 1 ? 'old-hash' : file.hash, updated_at: '2026-01-01T23:59:00Z' }, { path: 'existing.png', sha1_hash: 'unchanged' }] });
  };
  assert.equal(await publish([file], 'example-token', { fetchImpl: mock, sleep: async ms => waits.push(ms), now: () => now, log() {} }), 1);
  assert.deepEqual(waits, [540000]);
  assert.deepEqual(calls.map(url => url.split('/').at(-1)), ['list', 'upload', 'list']);
  let requests = 0;
  assert.equal(await publish([file], 'example-token', { fetchImpl: async () => { requests++; return response({ result: 'success', files: [{ path: file.path, sha1_hash: file.hash }] }); }, log() {} }), 0);
  assert.equal(requests, 1);
  await assert.rejects(publish([file], 'example-token', { fetchImpl: async () => response({ result: 'error', message: 'PRIVATE_RESPONSE' }, 403) }), error => error.message.includes('HTTP 403') && !error.message.includes('PRIVATE_RESPONSE'));
  let count = 0;
  await assert.rejects(publish([file], 'example-token', { fetchImpl: async () => ++count === 2 ? response({ result: 'success' }) : response({ result: 'success', files: [] }), log() {} }), /verification failed/);
});

test('dry run builds the real site in isolation without requesting Neocities or a deployment key', async () => {
  const calls = [];
  const logs = [];
  const result = await runDeploy({ env, log: message => logs.push(message), fetchImpl: async url => {
    calls.push(url);
    assert.ok(url.startsWith(env.R2_ENDPOINT));
    return new Response(url.endsWith('.gif') ? 'GIF89a' : png);
  } });
  assert.equal(result.uploaded, 0);
  assert.ok(result.files > 10);
  assert.equal(calls.length, 9);
  assert.ok(logs.some(message => message.includes('Nothing uploaded')));
  const config = await loadConfig(source, true);
  const manifest = await assetManifest(config, source, true);
  assert.equal(manifest.assets.sound, null);
});

test('a credential accidentally placed in profile text blocks even a dry run', async () => {
  await assert.rejects(runDeploy({ env: { ...env, HYPNO_PROFILE_JSON: JSON.stringify({ bio: env.R2_SECRET_ACCESS_KEY }) }, log() {}, fetchImpl: async url => new Response(url.endsWith('.gif') ? 'GIF89a' : png) }), /credential/);
});
