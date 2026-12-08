import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const configNames = ['profile', 'site', 'theme', 'effects', 'assets'];
const sections = new Set(['about', 'looking', 'tags', 'boundaries', 'beyond', 'contact', 'credits']);
const hobbyIcons = new Set(['', 'interest', 'code', 'rhythm', 'gaming', 'anime', 'music', 'sleep']);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function fail(location, reason) { throw new Error(`Configuración inválida en ${location}: ${reason}.`); }

export function merge(base, override) {
  if (!plain(base) || !plain(override)) return override;
  const result = { ...base };
  for (const key of Object.keys(override)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) fail('JSON', 'clave no permitida');
    result[key] = key in base ? merge(base[key], override[key]) : override[key];
  }
  return result;
}

function shapeArray(value, model, location) {
  if (!Array.isArray(value) || value.length > 200) fail(location, 'se esperaba una lista de hasta 200 entradas');
  if (model.length) value.forEach((item, index) => shape(item, model[0], `${location}[${index}]`));
}

function shapeHobbies(value, location) {
  shapeArray(value, [], location);
  value.forEach((item, index) => {
    const itemLocation = `${location}[${index}]`;
    if (typeof item === 'string') { shape(item, '', itemLocation); return; }
    shape(item, { label: '', icon: '' }, itemLocation);
    if (!hobbyIcons.has(item.icon)) fail(`${itemLocation}.icon`, 'icono no permitido');
  });
}

function shapeObject(value, model, location) {
  if (!plain(value)) fail(location, 'se esperaba un objeto');
  for (const key of Object.keys(value)) if (!Object.hasOwn(model, key)) fail(location, 'hay una clave desconocida');
  for (const key of Object.keys(model)) shape(value[key], model[key], `${location}.${key}`);
}

function shape(value, model, location) {
  // Los intereses admiten texto tradicional y entradas con un icono opcional.
  if (location === 'profile.hobbies') { shapeHobbies(value, location); return; }
  if (Array.isArray(model)) { shapeArray(value, model, location); return; }
  if (plain(model)) { shapeObject(value, model, location); return; }
  const invalidString = typeof value === 'string' && (value.length > 12000 || value.includes('\0'));
  if (typeof value !== typeof model || invalidString) {
    fail(location, `se esperaba ${typeof model}`);
  }
}

export function validLink(value) {
  if (typeof value !== 'string' || /[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

export function validAsset(value, kind = 'image') {
  const extensions = { sound: 'mp3|ogg|wav', still: 'png|webp|jpg|jpeg|svg', image: 'gif|png|webp|jpg|jpeg|svg' };
  const extension = Object.hasOwn(extensions, kind) ? extensions[kind] : extensions.image;
  return typeof value === 'string' && new RegExp(String.raw`^assets/(?:local|placeholders)/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:${extension})$`).test(value)
    && (!value.endsWith('.svg') || value.startsWith('assets/placeholders/'));
}

function validateProfile(profile) {
  if (!profile.displayName.trim()) fail('profile.displayName', 'no puede estar vacío');
  profile.links.forEach((link, index) => {
    shape(link, { label: '', url: '' }, `profile.links[${index}]`);
    if (link.url && !validLink(link.url)) fail(`profile.links[${index}].url`, 'protocolo o URL no permitidos');
  });
  profile.credits.forEach((credit, index) => {
    shape(credit, { resource: '', source: '', url: '', note: '' }, `profile.credits[${index}]`);
    if (credit.url && !validLink(credit.url)) fail(`profile.credits[${index}].url`, 'protocolo o URL no permitidos');
  });
}

function validateSite(site) {
  for (const key of ['baseUrl', 'localBaseUrl']) {
    try {
      const url = new URL(site.community[key]);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid community API origin');
    } catch { fail(`site.community.${key}`, 'usa un origen HTTPS o HTTP local sin ruta ni credenciales'); }
  }
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(site.lang)) fail('site.lang', 'idioma no válido');
  if (site.exitUrl && !validLink(site.exitUrl)) fail('site.exitUrl', 'usa una URL http, https o mailto válida');
  const ids = site.sections.map(section => section.id);
  if (ids.some(id => !sections.has(id)) || new Set(ids).size !== ids.length) fail('site.sections', 'identificadores desconocidos o repetidos');
}

function validateTheme(theme) {
  for (const [state, palette] of Object.entries(theme.palettes)) {
    for (const [key, value] of Object.entries(palette)) if (!/^#[\da-fA-F]{6}$/.test(value)) fail(`theme.palettes.${state}.${key}`, 'usa un color hexadecimal de seis dígitos');
  }
  for (const key of Object.keys(theme.fonts)) if (!['system', 'serif', 'mono'].includes(theme.fonts[key])) fail(`theme.fonts.${key}`, 'usa system, serif o mono');
}

function validateRanges(theme, effects) {
  const ranges = { maxWidthPx: [600, 3200], contentWidthPx: [320, 1000], characterWidthPx: [80, 1200], characterHeightPx: [120, 2000], characterViewportInsetPx: [8, 120], panelRadiusPx: [0, 20], mobileCharacterZoom: [0.5, 1], mobileCharacterIntroZoom: [0.5, 1], mobileCharacterIntroWidthPercent: [50, 70], mobileCharacterIntroLiftPx: [0, 64], mobileCharacterMaxHeightVh: [20, 70], mobileNameWidthPercent: [22, 45], durationMs: [1000, 12000], dockDurationMs: [200, 2000], pendulumCycles: [2, 3], swingDegrees: [0, 30], mobileSwingDegrees: [0, 20], volume: [0, 1] };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const value = key in effects ? effects[key] : theme.layout[key];
    if (!Number.isFinite(value) || value < min || value > max || (!['volume', 'mobileCharacterZoom', 'mobileCharacterIntroZoom'].includes(key) && !Number.isInteger(value))) fail(key, `valor esperado entre ${min} y ${max}`);
  }
}

function validateCharacterAssetPaths(character, side) {
  for (const [key, value] of Object.entries(character)) {
    if (!validAsset(value, ['fallback', 'defaultStill', 'activeStill'].includes(key) ? 'still' : 'image')) fail(`assets.${side}.${key}`, 'ruta o formato no permitido');
  }
}

function validateAssets(assets) {
  for (const side of ['left', 'right']) validateCharacterAssetPaths(assets[side], side);
  for (const key of ['avatar', 'avatarFallback', 'sound']) if (!validAsset(assets[key], key === 'sound' ? 'sound' : 'still')) fail(`assets.${key}`, 'ruta o formato no permitido');
  for (const fallback of [assets.left.fallback, assets.right.fallback, assets.avatarFallback]) {
    if (!fallback.startsWith('assets/placeholders/')) fail('assets.fallback', 'el fallback debe ser un recurso público propio');
  }
}

export function validate(config, examples) {
  for (const name of configNames) shape(config[name], examples[name], name);
  const { profile, site, theme, effects, assets } = config;
  validateProfile(profile);
  validateSite(site);
  validateTheme(theme);
  validateRanges(theme, effects);
  if (!effects.allowSkip) fail('effects.allowSkip', 'la introducción siempre debe poder omitirse');
  validateAssets(assets);
}

async function readJson(file, label, optional = false) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return {};
    // No incluir contenido ni valores del archivo en el error.
    fail(label, error instanceof SyntaxError ? 'JSON mal formado' : 'no se pudo leer el archivo');
  }
}

async function loadConfigEntry(name, root, publicOnly) {
  const [example, override] = await Promise.all([
    readJson(path.join(root, 'config', `${name}.example.json`), `${name}.example.json`),
    publicOnly ? {} : readJson(path.join(root, 'config', `${name}.local.json`), `${name}.local.json`, true)
  ]);
  if (!plain(override)) fail(`${name}.local.json`, 'se esperaba un objeto');
  return { name, example, merged: merge(example, override) };
}

export async function loadConfig(root = process.cwd(), publicOnly = process.env.HYPNO_PUBLIC_BUILD === '1') {
  const entries = await Promise.all(configNames.map(name => loadConfigEntry(name, root, publicOnly)));
  const examples = Object.fromEntries(entries.map(entry => [entry.name, entry.example]));
  const config = Object.fromEntries(entries.map(entry => [entry.name, entry.merged]));
  validate(config, examples);
  config.effects.dockDurationMs = Math.min(config.effects.dockDurationMs, config.effects.durationMs / 2);
  return config;
}

async function resolveAsset(relative, { root, publicOnly, required = false, still = false }) {
  if (publicOnly && relative.startsWith('assets/local/')) return null;
  const absolute = path.join(root, 'src', relative);
  try {
    const [actual, allowed] = await Promise.all([realpath(absolute), realpath(path.join(root, 'src', relative.startsWith('assets/local/') ? 'assets/local' : 'assets/placeholders'))]);
    if (!actual.startsWith(allowed + path.sep) || !(await stat(actual)).isFile()) throw new Error('Invalid asset');
    if (still && !relative.endsWith('.svg') && !isStaticRaster(await readFile(actual))) {
      if (required) throw new Error('Invalid static fallback');
      return null;
    }
    return relative;
  } catch {
    if (required) fail('assets.fallback', 'falta un placeholder público requerido');
    return null;
  }
}

async function resolveCharacterAssets(character, options) {
  const entries = await Promise.all(Object.entries(character).map(async ([key, value]) => {
    const asset = await resolveAsset(value, {
      ...options,
      required: key === 'fallback',
      still: ['defaultStill', 'activeStill', 'fallback'].includes(key)
    });
    return [key, asset];
  }));
  return Object.fromEntries(entries);
}

export async function assetManifest(config, root = process.cwd(), publicOnly = process.env.HYPNO_PUBLIC_BUILD === '1') {
  const options = { root, publicOnly };
  const [left, right, sound, avatar, avatarFallback] = await Promise.all([
    resolveCharacterAssets(config.assets.left, options),
    resolveCharacterAssets(config.assets.right, options),
    config.effects.soundAvailable ? resolveAsset(config.assets.sound, options) : null,
    config.profile.avatarEnabled ? resolveAsset(config.assets.avatar, { ...options, still: true }) : null,
    resolveAsset(config.assets.avatarFallback, { ...options, required: true, still: true })
  ]);
  const assets = { left, right, sound, avatar, avatarFallback };
  const files = new Set([...Object.values(left), ...Object.values(right), sound, avatar, avatarFallback].filter(Boolean));
  return { assets, files: [...files] };
}

function isStaticPng(bytes) {
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (type === 'acTL' || offset + length + 12 > bytes.length) return false;
    if (type === 'IEND') return true;
    offset += length + 12;
  }
  return false;
}

function isStaticWebp(bytes) {
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    if (['ANIM', 'ANMF'].includes(type) || (type === 'VP8X' && (bytes[offset + 8] & 2))) return false;
    if (offset + 8 + length > bytes.length) return false;
    offset += 8 + length + (length % 2);
  }
  return bytes.length > 20;
}

// Detectar imágenes animadas aunque estén renombradas como una alternativa estática.
export function isStaticRaster(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return isStaticPng(bytes);
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return isStaticWebp(bytes);
  return bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217;
}

function layoutUnit(key) {
  if (key.endsWith('Px')) return 'px';
  if (key.endsWith('Vh')) return 'svh';
  return '';
}

export function themeCss(theme, effects) {
  const fonts = { system: 'system-ui, -apple-system, "Segoe UI", sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: '"Courier New", monospace' };
  const declarations = palette => Object.entries(palette).map(([key, value]) => `--${key}:${value};`).join('');
  const layout = Object.entries(theme.layout).map(([key, value]) => `--${key}:${value}${layoutUnit(key)};`).join('');
  return `:root{${declarations(theme.palettes.default)}--font-body:${fonts[theme.fonts.body]};--font-heading:${fonts[theme.fonts.heading]};--font-detail:${fonts[theme.fonts.detail]};${layout}--intro-duration:${effects.durationMs}ms;--palette-duration:${effects.durationMs * 0.7}ms;--dock-duration:${effects.dockDurationMs}ms;--cycle-duration:${effects.durationMs / effects.pendulumCycles}ms;--swing:${effects.swingDegrees}deg;--mobile-swing:${effects.mobileSwingDegrees}deg;}body[data-state="transitioning"]{${declarations(theme.palettes.transitioning)}}body[data-state="hypnotized"]{${declarations(theme.palettes.hypnotized)}}`;
}

export function jsonForHtml(value) {
  return JSON.stringify(value)
    .replaceAll('<', String.raw`\u003c`)
    .replaceAll('>', String.raw`\u003e`)
    .replaceAll('&', String.raw`\u0026`)
    .replaceAll('\u2028', String.raw`\u2028`)
    .replaceAll('\u2029', String.raw`\u2029`);
}
