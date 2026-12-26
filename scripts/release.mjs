#!/usr/bin/env node
/**
 * ADR-053 — Build, firma, genera `update.json` e pubblica una GitHub Release.
 *
 * Uso:
 *   node scripts/release.mjs --notes "Testo note di rilascio"
 *   node scripts/release.mjs --notes "Fix vari" --dry-run
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const GRADLE_FILE = path.join(ROOT, 'android', 'app', 'build.gradle');
const APK_OUT = path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const APK_DIR = path.join(ROOT, 'apk');
const REPO = 't0rmaid/Sentinel-Wealth';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const notesIdx = args.indexOf('--notes');
const notes = notesIdx >= 0 && args[notesIdx + 1] ? args[notesIdx + 1] : '';

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: ROOT });
}

const gradleText = fs.readFileSync(GRADLE_FILE, 'utf8');
const codeMatch = gradleText.match(/versionCode\s+(\d+)/);
const nameMatch = gradleText.match(/versionName\s+"([^"]+)"/);
if (!codeMatch || !nameMatch) {
  throw new Error('Impossibile leggere versionCode/versionName da android/app/build.gradle');
}
const versionCode = Number(codeMatch[1]);
const versionName = nameMatch[1];
const tag = `v${versionName}`;

console.log(`Preparazione release ${tag} (versionCode ${versionCode})${dryRun ? ' [DRY RUN]' : ''}`);

run('npx tsc --noEmit -p tsconfig.json');
run('npm test');
run('npm run build');
run('npx cap copy android');
run('.\\android\\gradlew.bat -p android :app:assembleRelease');

if (!fs.existsSync(APK_OUT)) {
  throw new Error(`APK release non trovato in ${APK_OUT}`);
}

fs.mkdirSync(APK_DIR, { recursive: true });
const stableApk = path.join(APK_DIR, 'SentinelWealth-release.apk');
const versionedApk = path.join(APK_DIR, `SentinelWealth-${versionName}-release.apk`);
fs.copyFileSync(APK_OUT, stableApk);
fs.copyFileSync(APK_OUT, versionedApk);

const bytes = fs.readFileSync(stableApk);
const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
const manifest = {
  schemaVersion: 1,
  versionCode,
  versionName,
  apkUrl: `https://github.com/${REPO}/releases/latest/download/SentinelWealth-release.apk`,
  sha256,
  size: bytes.length,
  publishedAt: new Date().toISOString(),
  notes: notes || `Release ${versionName}`,
};

const manifestPath = path.join(APK_DIR, 'update.json');
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Manifest scritto in ${manifestPath}`);
console.log(JSON.stringify(manifest, null, 2));

if (dryRun) {
  console.log('Dry-run completato: nessuna release pubblicata su GitHub.');
  process.exit(0);
}

const escapedNotes = (notes || `Release ${versionName}`).replace(/"/g, '\\"');
run(
  `gh release create ${tag} "${manifestPath}" "${stableApk}" "${versionedApk}" --repo ${REPO} --title "Sentinel Wealth ${versionName}" --notes "${escapedNotes}"`
);
console.log(`Release ${tag} pubblicata su https://github.com/${REPO}/releases/tag/${tag}`);
