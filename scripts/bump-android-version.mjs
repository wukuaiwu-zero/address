import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildGradlePath = resolve(rootDir, 'android/app/build.gradle');
const source = readFileSync(buildGradlePath, 'utf8');

const versionCodeMatch = source.match(/versionCode\s+(\d+)/);
const versionNameMatch = source.match(/versionName\s+"([^"]+)"/);

if (!versionCodeMatch || !versionNameMatch) {
  throw new Error('Could not find Android versionCode/versionName in android/app/build.gradle');
}

const nextVersionCode = Number(versionCodeMatch[1]) + 1;
const versionParts = versionNameMatch[1].split('.').map((part) => Number(part));

if (versionParts.some((part) => Number.isNaN(part))) {
  throw new Error(`versionName must be numeric dot-separated, got "${versionNameMatch[1]}"`);
}

while (versionParts.length < 3) {
  versionParts.push(0);
}
versionParts[2] += 1;

const nextVersionName = versionParts.join('.');
const nextSource = source
  .replace(/versionCode\s+\d+/, `versionCode ${nextVersionCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersionName}"`);

writeFileSync(buildGradlePath, nextSource);
console.log(`Android version bumped to versionCode ${nextVersionCode}, versionName ${nextVersionName}`);
