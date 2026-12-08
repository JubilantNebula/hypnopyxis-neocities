import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { access, copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('build aplica overrides, escapa textos y elimina recursos locales al recompilar público', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'hypno-build-'));
  const source = fileURLToPath(new URL('../', import.meta.url));
  try {
    for (const directory of ['config', 'scripts']) await mkdir(path.join(root, directory), { recursive: true });
    for (const name of ['profile', 'site', 'theme', 'effects', 'assets']) await copyFile(path.join(source, `config/${name}.example.json`), path.join(root, `config/${name}.example.json`));
    for (const file of ['package.json', 'eleventy.config.js', 'scripts/config.mjs']) await copyFile(path.join(source, file), path.join(root, file));
    const privateAssets = path.join(source, 'src/assets/local');
    await cp(path.join(source, 'src'), path.join(root, 'src'), { recursive: true, filter: entry => entry !== privateAssets && !entry.startsWith(privateAssets + path.sep) });
    const local = async (name, value) => writeFile(path.join(root, `config/${name}.local.json`), JSON.stringify(value));
    await local('profile', {
      displayName: '[TEST_OVERRIDE]', bio: '<script>alert("test")</script>', tags: [{ label: '[TEST_CATEGORY]', items: ['[TEST_TAG]'] }],
      hobbies: [
        '[LEGACY_HOBBY]',
        { label: '[TEST_HOBBY_CODE]<img src=x onerror=alert(1)>', icon: 'code' },
        ...['rhythm', 'gaming', 'anime', 'music', 'sleep'].map(icon => ({ label: `[TEST_HOBBY_${icon}]`, icon }))
      ],
      credits: [
        { resource: '[TEST_RESOURCE]<script>', source: '[TEST_SOURCE]<b>', url: 'https://example.com/resource', note: '[TEST_CREDIT_NOTE]' },
        { resource: '', source: '[EMPTY_CREDIT]', url: '', note: '' },
        { resource: '[PLAIN_CREDIT]', source: '[PLAIN_SOURCE]', url: '', note: '' }
      ]
    });
    await local('site', { warning: { title: '[TEST_WARNING]' }, sections: [
      { id: 'tags', label: '[TEST_TAGS]', navLabel: 'Tags', kicker: '', visible: true },
      { id: 'about', label: '[TEST_ABOUT]', navLabel: 'Perfil', kicker: '', visible: true },
      { id: 'beyond', label: '[TEST_HOBBIES]', navLabel: 'Extras', kicker: '', visible: true },
      { id: 'credits', label: '[TEST_CREDITS]', navLabel: 'Credits', kicker: '', visible: true },
      { id: 'looking', label: '[TEST_HIDDEN]', navLabel: 'Roleplay', kicker: '', visible: false }
    ] });
    await local('theme', { palettes: { transitioning: { accent: '#abc123' }, hypnotized: { accent: '#abcdef' } } });
    await local('effects', { durationMs: 1200 });
    await local('assets', { left: { defaultStill: 'assets/local/characters/left-static.png' } });
    const image = 'assets/local/characters/left-static.png';
    await mkdir(path.join(root, 'src/assets/local/characters'), { recursive: true });
    await writeFile(path.join(root, 'src', image), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'));
    await mkdir(path.join(root, 'src/assets/local/audio'), { recursive: true });
    const audioPath = path.join(root, 'src/assets/local/audio/pendulum.mp3');
    await writeFile(audioPath, 'GENERIC_AUDIO_FIXTURE');
    const build = publicOnly => {
      const result = spawnSync(process.execPath, [path.join(source, 'node_modules/@11ty/eleventy/cmd.cjs')], {
        cwd: root, encoding: 'utf8', env: { ...process.env, HYPNO_PUBLIC_BUILD: publicOnly ? '1' : '0' }
      });
      assert.equal(result.status, 0, result.stderr || result.error?.message);
    };
    build(false);
    let html = await readFile(path.join(root, '_site/index.html'), 'utf8');
    for (const id of ['entry-sound', 'profile-sound', 'volume', 'intro-sound', 'sound-missing']) assert.equal(html.includes(`id="${id}"`), false);
    assert.equal(html.includes('assets/local/audio/pendulum.mp3'), false);
    await assert.rejects(access(path.join(root, '_site/assets/local/audio/pendulum.mp3')), { code: 'ENOENT' });
    assert.ok(html.includes('[TEST_OVERRIDE]'));
    assert.ok(html.includes('[TEST_WARNING]'));
    assert.ok(html.includes('[TEST_TAG]'));
    const hobbyList = html.split('class="hobby-list"')[1].split('</ul>')[0];
    assert.equal((hobbyList.match(/class="ui-icon"/g) ?? []).length, 7);
    assert.ok(hobbyList.includes('<span>[LEGACY_HOBBY]</span>'));
    assert.ok(hobbyList.includes('[TEST_HOBBY_CODE]&lt;img'));
    assert.equal(hobbyList.includes('<img'), false);
    assert.equal(/<svg[^>]*>\s*<\/svg>/.test(hobbyList), false);
    assert.ok(html.includes('[TEST_RESOURCE]&lt;script&gt;'));
    assert.ok(html.includes('[TEST_SOURCE]&lt;b&gt;'));
    assert.ok(html.includes('href="https://example.com/resource"'));
    assert.ok(html.includes('[TEST_CREDIT_NOTE]'));
    assert.ok(html.includes('<span>[PLAIN_SOURCE]</span>'));
    assert.equal(html.includes('[EMPTY_CREDIT]'), false);
    assert.ok(html.includes('data-section="credits"'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.equal(html.includes('<script>alert('), false);
    assert.ok(html.indexOf('<section id="tags"') < html.indexOf('<section id="about"'));
    assert.equal(html.includes('<section id="looking"'), false);
    const metricsPosition = html.indexOf('<section id="community-metrics"');
    const commentsPosition = html.indexOf('<section id="community"');
    assert.ok(metricsPosition > html.indexOf('<section id="about"'));
    assert.ok(metricsPosition < html.indexOf('<section id="beyond"'));
    assert.ok(commentsPosition < html.indexOf('<section id="credits"'));
    assert.ok(html.indexOf('data-section="community-metrics"') > html.indexOf('data-section="about"'));
    assert.ok(html.indexOf('data-section="community"') < html.indexOf('data-section="credits"'));
    assert.equal((html.match(/data-section=/g) ?? []).length, 6);
    const metricsMarkup = html.slice(metricsPosition, html.indexOf('</section>', metricsPosition));
    for (const name of ['people', 'ongoing', 'completed']) assert.ok(metricsMarkup.includes(`data-metric="${name}"`));
    assert.equal(metricsMarkup.includes('data-metric="roleplays"'), false);
    assert.ok(html.includes('data-section="tags"'));
    assert.equal(html.includes('data-section="looking"'), false);
    assert.ok(html.includes('class="nav-icon"'));
    assert.ok(html.includes(`src="${image}"`));
    let css = await readFile(path.join(root, '_site/assets/css/theme.css'), 'utf8');
    assert.ok(css.includes('--accent:#abcdef;'));
    assert.match(css, /body\[data-state="transitioning"\]\{[^}]*--accent:#abc123;/);
    assert.match(css, /body\[data-state="hypnotized"\]\{[^}]*--accent:#abcdef;/);
    assert.ok(css.includes('--mobileCharacterZoom:1;'));
    assert.ok(css.includes('--dock-duration:600ms;'));
    assert.ok(css.includes('--intro-duration:1200ms;'));
    await access(path.join(root, '_site', image));
    await local('effects', { durationMs: 1200, soundAvailable: true });
    build(false);
    html = await readFile(path.join(root, '_site/index.html'), 'utf8');
    for (const id of ['entry-sound', 'profile-sound', 'volume', 'intro-sound']) assert.ok(html.includes(`id="${id}"`));
    assert.ok(html.includes('assets/local/audio/pendulum.mp3'));
    await access(path.join(root, '_site/assets/local/audio/pendulum.mp3'));
    await local('effects', { durationMs: 1200, soundAvailable: false, soundEnabledByDefault: true });
    build(false);
    html = await readFile(path.join(root, '_site/index.html'), 'utf8');
    assert.equal(html.includes('id="entry-sound"'), false);
    assert.equal(html.includes('assets/local/audio/pendulum.mp3'), false);
    await assert.rejects(access(path.join(root, '_site/assets/local/audio/pendulum.mp3')), { code: 'ENOENT' });
    build(true);
    html = await readFile(path.join(root, '_site/index.html'), 'utf8');
    assert.equal(html.includes('[TEST_OVERRIDE]'), false);
    assert.ok(html.includes('section-nav-expanded'));
    assert.equal((html.match(/data-section=/g) ?? []).length, 9);
    assert.equal(html.includes('[LEGACY_HOBBY]'), false);
    assert.equal(html.includes('[TEST_SOURCE]'), false);
    assert.equal(html.includes('[TEST_CREDIT_NOTE]'), false);
    assert.equal(html.includes('assets/local/'), false);
    assert.equal(html.includes('1200'), false);
    css = await readFile(path.join(root, '_site/assets/css/theme.css'), 'utf8');
    assert.ok(css.includes('--intro-duration:4000ms;'));
    await assert.rejects(access(path.join(root, '_site/assets/local')), { code: 'ENOENT' });
    await assert.rejects(access(path.join(root, '_site/config')), { code: 'ENOENT' });
    // Una edición del generador debe regenerar CSS sin conservar el módulo importado.
    const watcherProgram = `
      import Eleventy from ${JSON.stringify(new URL('../node_modules/@11ty/eleventy/src/Eleventy.js', import.meta.url).href)};
      const site = new Eleventy('src', '_site', { runMode: 'watch' });
      await site.init();
      await site.watch();
      console.log('[WATCH_READY]');
    `;
    const watcher = spawn(process.execPath, ['--input-type=module', '--eval', watcherProgram], {
      cwd: root, windowsHide: true, env: { ...process.env, HYPNO_PUBLIC_BUILD: '1' }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let logs = '';
    watcher.stdout.on('data', chunk => { logs += chunk.toString(); });
    watcher.stderr.on('data', chunk => { logs += chunk.toString(); });
    const waitFor = async condition => {
      const deadline = Date.now() + 12000;
      while (Date.now() < deadline) {
        if (await condition()) return;
        if (watcher.exitCode !== null) break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.fail(`El servidor no recargó el generador de estilos. ${logs}`);
    };
    try {
      // El mensaje "Watching" precede a la inicialización completa de Chokidar.
      await waitFor(() => logs.includes('[WATCH_READY]'));
      const modulePath = path.join(root, 'scripts/config.mjs');
      const generator = await readFile(modulePath, 'utf8');
      await writeFile(modulePath, generator.replace('--font-body:', '--watch-probe:1;--font-body:'));
      await waitFor(async () => {
        try { return (await readFile(path.join(root, '_site/assets/css/theme.css'), 'utf8')).includes('--watch-probe:1;'); }
        catch (error) { if (error.code === 'ENOENT') return false; throw error; }
      });
    } finally {
      if (watcher.exitCode === null) {
        const exited = new Promise(resolve => watcher.once('exit', resolve));
        watcher.kill();
        await exited;
      }
    }
  } finally {
    assert.equal(path.dirname(root), tmpdir());
    await rm(root, { recursive: true, force: true });
  }
});
