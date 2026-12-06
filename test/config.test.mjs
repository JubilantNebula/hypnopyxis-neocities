import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assetManifest, isStaticRaster, jsonForHtml, loadConfig, merge, validAsset, validLink } from '../scripts/config.mjs';
import { setup } from '../scripts/setup.mjs';

test('objetos se fusionan; listas y escalares se reemplazan', () => {
  assert.deepEqual(merge({ a: { b: 1, c: 2 }, d: ['a'], e: 'old' }, { a: { b: 3 }, d: [], e: 'new' }), { a: { b: 3, c: 2 }, d: [], e: 'new' });
  assert.throws(() => merge({}, JSON.parse('{"__proto__":{"polluted":true}}')), /clave no permitida/);
  assert.equal({}.polluted, undefined);
});

test('enlaces, rutas y JSON para HTML rechazan inyección y traversal', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,test', '//example.com', 'https://user:pass@example.com', 'https://example.com/\n']) assert.equal(validLink(url), false);
  for (const url of ['https://example.com/', 'mailto:example@example.com']) assert.equal(validLink(url), true);
  for (const file of ['../secret.png', 'assets/local/../secret.png', '/assets/local/test.gif', 'assets/local/test.svg', 'assets/local/a.gif?token=x', 'https://example.com/a.gif']) assert.equal(validAsset(file), false);
  assert.equal(validAsset('assets/local/characters/left-active.gif'), true);
  assert.equal(validAsset('assets/local/a.gif', 'still'), false);
  const hostile = { text: '</script><script>alert(1)</script>&\u2028\u2029' };
  const serialized = jsonForHtml(hostile);
  assert.equal(serialized.includes('<'), false);
  assert.equal(serialized.includes('\u2028'), false);
  assert.equal(serialized.includes('\u2029'), false);
  assert.deepEqual(JSON.parse(serialized), hostile);
});

test('ejemplos compilan un manifiesto solo con fallbacks propios', async () => {
  const config = await loadConfig(process.cwd(), true);
  const { assets, files } = await assetManifest(config, process.cwd(), true);
  assert.equal(assets.left.active, null);
  assert.equal(assets.right.default, null);
  assert.equal(assets.sound, null);
  assert.ok(files.length >= 3);
  assert.ok(files.every(file => file.startsWith('assets/placeholders/')));
});

test('alternativas estáticas rechazan GIF renombrado, APNG y WebP animado', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  assert.equal(isStaticRaster(png), true);
  assert.equal(isStaticRaster(Buffer.from('GIF89a')), false);
  const apng = Buffer.concat([png.subarray(0, 33), Buffer.from([0, 0, 0, 0, 97, 99, 84, 76, 0, 0, 0, 0]), png.subarray(33)]);
  assert.equal(isStaticRaster(apng), false);
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0); webp.write('WEBP', 8); webp.write('VP8X', 12); webp.writeUInt32LE(10, 16); webp[20] = 2;
  assert.equal(isStaticRaster(webp), false);
});

test('setup es idempotente; overrides se validan y build público los ignora', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'hypno-config-'));
  try {
    const configDir = path.join(root, 'config');
    await cp(new URL('../config/', import.meta.url), configDir, { recursive: true, filter: source => !source.endsWith('.local.json') });
    const directoryUrl = pathToFileURL(configDir + path.sep);
    await Promise.all([setup(directoryUrl), setup(directoryUrl)]);
    const profilePath = path.join(configDir, 'profile.local.json');
    const marker = '{"displayName":"[Prueba local]","tags":[]}';
    await writeFile(profilePath, marker);
    await setup(directoryUrl);
    assert.equal(await readFile(profilePath, 'utf8'), marker);
    let config = await loadConfig(root, false);
    assert.equal(config.profile.displayName, '[Prueba local]');
    assert.deepEqual(config.profile.tags, []);
    assert.equal((await loadConfig(root, true)).profile.displayName, 'Hypno');
    await writeFile(path.join(configDir, 'effects.local.json'), '{"durationMs":-1}');
    await assert.rejects(loadConfig(root, false), /durationMs/);
    await writeFile(path.join(configDir, 'effects.local.json'), '{"durationMs":"[NO IMPRIMIR]"}');
    await assert.rejects(loadConfig(root, false), error => !error.message.includes('[NO IMPRIMIR]') && error.message.includes('durationMs'));
    await writeFile(path.join(configDir, 'effects.local.json'), '{}');
    await writeFile(path.join(configDir, 'site.local.json'), '{"sections":[{"id":"unknown","label":"x","navLabel":"x","kicker":"x","visible":true}]}');
    await assert.rejects(loadConfig(root, false), /site.sections/);
    await writeFile(path.join(configDir, 'site.local.json'), '{}');
    await writeFile(path.join(configDir, 'assets.local.json'), '{"left":{"defaultStill":"assets/local/secret.gif"}}');
    await assert.rejects(loadConfig(root, false), /defaultStill/);
    await writeFile(path.join(configDir, 'assets.local.json'), '{}');
    await writeFile(profilePath, JSON.stringify({ credits: [{ resource: '[Recurso]', source: '[Fuente]', url: 'javascript:alert(1)', note: '' }] }));
    await assert.rejects(loadConfig(root, false), /profile\.credits\[0\]\.url/);
    await writeFile(profilePath, JSON.stringify({ credits: [{ resource: '[Recurso]', source: 123, url: '', note: '' }] }));
    await assert.rejects(loadConfig(root, false), /profile\.credits\[0\]\.source/);
    await writeFile(profilePath, JSON.stringify({ hobbies: ['[Texto tradicional]', { label: '[Interes con icono]', icon: 'music' }] }));
    const mixedHobbies = (await loadConfig(root, false)).profile.hobbies;
    assert.equal(mixedHobbies[0], '[Texto tradicional]');
    assert.equal(mixedHobbies[1].icon, 'music');
    await writeFile(profilePath, JSON.stringify({ hobbies: [{ label: '[Interes]', icon: '<svg onload="alert(1)">' }] }));
    await assert.rejects(loadConfig(root, false), /profile\.hobbies\[0\]\.icon/);
    await writeFile(profilePath, JSON.stringify({ hobbies: [{ label: 123, icon: 'code' }] }));
    await assert.rejects(loadConfig(root, false), /profile\.hobbies\[0\]\.label/);
    await writeFile(profilePath, marker);
    const themePath = path.join(configDir, 'theme.local.json');
    await writeFile(themePath, JSON.stringify({ layout: { mobileCharacterIntroZoom: 1 } }));
    const inheritedTheme = await loadConfig(root, false);
    assert.equal(inheritedTheme.theme.layout.mobileCharacterIntroWidthPercent, 66);
    assert.equal(inheritedTheme.theme.layout.mobileCharacterIntroLiftPx, 24);
    for (const [key, value] of [['mobileCharacterIntroWidthPercent', 71], ['mobileCharacterIntroWidthPercent', 66.5], ['mobileCharacterIntroLiftPx', -1]]) {
      await writeFile(themePath, JSON.stringify({ layout: { [key]: value } }));
      await assert.rejects(loadConfig(root, false), error => error.message.includes(key));
    }
    await writeFile(themePath, '{}');
    await mkdir(path.join(root, 'src/assets/local/characters'), { recursive: true });
    await cp(new URL('../src/assets/placeholders/', import.meta.url), path.join(root, 'src/assets/placeholders'), { recursive: true });
    await writeFile(path.join(root, 'src/assets/local/characters/left-active.gif'), 'GIF89a');
    config = await loadConfig(root, false);
    const local = await assetManifest(config, root, false);
    assert.equal(local.assets.left.active, 'assets/local/characters/left-active.gif');
    assert.equal(local.assets.left.default, null);
    const publicManifest = await assetManifest(config, root, true);
    assert.equal(publicManifest.assets.left.active, null);
    assert.ok(publicManifest.files.every(file => !file.startsWith('assets/local/')));
  } finally { assert.equal(path.dirname(root), tmpdir()); await rm(root, { recursive: true, force: true }); }
});
