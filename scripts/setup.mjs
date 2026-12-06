import { copyFile, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { configNames } from './config.mjs';

async function copyConfiguration(name, directory) {
  const base = new URL(`../config/${name}.example.json`, import.meta.url);
  const target = new URL(`${name}.local.json`, directory);
  try {
    await copyFile(base, target, constants.COPYFILE_EXCL);
    return `Creado: config/${name}.local.json`;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return `Conservado: config/${name}.local.json`;
  }
}

export async function setup(directory = new URL('../config/', import.meta.url)) {
  await mkdir(directory, { recursive: true });
  const messages = await Promise.all(configNames.map(name => copyConfiguration(name, directory)));
  messages.forEach(message => console.log(message));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await setup();
