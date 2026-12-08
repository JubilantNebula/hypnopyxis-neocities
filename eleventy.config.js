import { cp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assetManifest, jsonForHtml, loadConfig, themeCss } from './scripts/config.mjs';
import { visibleSections } from './src/assets/js/community-sections.js';

async function copyLocalAsset(file, root, output) {
  const destination = path.join(output, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(path.join(root, 'src', file), destination);
}

export default function configureEleventy(eleventyConfig) {
  let app;
  eleventyConfig.setNunjucksEnvironmentOptions({ autoescape: true });
  eleventyConfig.addWatchTarget('./config/');
  eleventyConfig.addWatchTarget('./scripts/config.mjs', { resetConfig: true });
  eleventyConfig.addWatchTarget('./src/assets/local/');
  eleventyConfig.addPassthroughCopy('src/assets/css');
  eleventyConfig.addPassthroughCopy('src/assets/js');
  eleventyConfig.addPassthroughCopy('src/assets/placeholders');
  eleventyConfig.addFilter('jsonForHtml', jsonForHtml);
  eleventyConfig.addGlobalData('app', () => app);
  eleventyConfig.on('eleventy.before', async () => {
    const root = await realpath(process.cwd());
    const config = await loadConfig(root);
    const manifest = await assetManifest(config, root);
    const output = path.resolve(root, '_site');
    // Limpiar solamente la salida generada; rechazar un destino redirigido.
    try { if (await realpath(output) !== output) throw new Error('_site no debe ser un enlace simbólico.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (path.dirname(output) !== root || path.basename(output) !== '_site') throw new Error('Directorio de salida inesperado.');
    await rm(output, { recursive: true, force: true });
    await mkdir(path.join(output, 'assets/css'), { recursive: true });
    await writeFile(path.join(output, 'assets/css/theme.css'), themeCss(config.theme, config.effects));
    const localFiles = manifest.files.filter(file => file.startsWith('assets/local/'));
    await Promise.all(localFiles.map(file => copyLocalAsset(file, root, output)));
    app = {
      ...config,
      profile: {
        ...config.profile,
        hobbies: config.profile.hobbies.map(item => typeof item === 'string' ? { label: item, icon: 'interest' } : { ...item, icon: item.icon || 'interest' }),
        links: config.profile.links.filter(link => link.label.trim() && link.url.trim()),
        credits: config.profile.credits.filter(credit => credit.resource.trim() && credit.source.trim())
      },
      site: { ...config.site, sections: visibleSections(config.site) },
      media: manifest.assets,
      client: { effects: config.effects, assets: manifest.assets }
    };
  });
  return { dir: { input: 'src', output: '_site', includes: '_includes' }, templateFormats: ['njk'], htmlTemplateEngine: 'njk' };
}
