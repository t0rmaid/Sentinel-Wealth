#!/usr/bin/env node
/**
 * ADR-053 / ADR-062 / ADR-067 - Build, firma, genera `update.json` (Android) e pubblica una
 * GitHub Release. Dopo ADR-067 la modalità predefinita è SOLO Android: lo sviluppo desktop è
 * sospeso e `release/desktop/latest.json` (ultima versione desktop congelata, v1.6.10) viene
 * ripubblicato invariato così l'updater desktop continua a rispondere senza nuovi build Tauri.
 * Usa `--with-desktop` solo quando lo sviluppo desktop verrà ripreso.
 *
 * Uso:
 *   node scripts/release.mjs --notes "Testo note di rilascio"
 *   node scripts/release.mjs --notes "Fix vari" --dry-run
 *   node scripts/release.mjs --notes "..." --with-desktop
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const GRADLE_FILE = path.join(ROOT, 'android', 'app', 'build.gradle');
const TAURI_CONF = path.join(ROOT, 'src-tauri', 'tauri.conf.json');
const APK_OUT = path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const APK_DIR = path.join(ROOT, 'apk');
const DESKTOP_DIR = path.join(ROOT, 'release', 'desktop');
const TAURI_RELEASE_DIR = path.join(ROOT, 'src-tauri', 'target', 'release');
const TAURI_NSIS_DIR = path.join(TAURI_RELEASE_DIR, 'bundle', 'nsis');
const latestManifestPath = path.join(DESKTOP_DIR, 'latest.json');
const REPO = 't0rmaid/sentinel-wealth';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const withDesktop = args.includes('--with-desktop');
const notesIdx = args.indexOf('--notes');
const notes = notesIdx >= 0 && args[notesIdx + 1] ? args[notesIdx + 1] : '';

// Rust/MinGW installati a livello utente (build Tauri locale su Windows).
function ensurePathEntry(dir) {
  if (!dir || !fs.existsSync(dir)) return;
  const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  const parts = (process.env[pathKey] || '').split(path.delimiter).filter(Boolean);
  if (!parts.some((p) => p.toLowerCase() === dir.toLowerCase())) {
    parts.unshift(dir);
    process.env[pathKey] = parts.join(path.delimiter);
  }
}
ensurePathEntry(path.join(os.homedir(), '.cargo', 'bin'));
ensurePathEntry(path.join(os.homedir(), '.mingw64', 'bin'));

function loadTauriSigningEnv() {
  const env = { ...process.env };
  const externalDir = path.join(os.homedir(), '.sentinel-wealth');
  if (!env.TAURI_SIGNING_PRIVATE_KEY) {
    const keyPath = path.join(externalDir, 'tauri-updater.key');
    if (!fs.existsSync(keyPath)) {
      throw new Error(
        `Chiave di firma updater desktop non trovata in ${keyPath} (oppure imposta TAURI_SIGNING_PRIVATE_KEY).`
      );
    }
    env.TAURI_SIGNING_PRIVATE_KEY = keyPath;
  }
  if (!env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
    const pwdPath = path.join(externalDir, 'tauri-updater.key.password');
    if (!fs.existsSync(pwdPath)) {
      throw new Error(
        `Password della chiave updater desktop non trovata in ${pwdPath} (oppure imposta TAURI_SIGNING_PRIVATE_KEY_PASSWORD).`
      );
    }
    env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = fs.readFileSync(pwdPath, 'utf8').trim();
  }
  return env;
}

function run(cmd, env = process.env) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: ROOT, env });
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
let frozenDesktopManifest = null;
if (withDesktop) {
  const tauriConf = JSON.parse(fs.readFileSync(TAURI_CONF, 'utf8'));
  if (String(tauriConf.version) !== versionName) {
    throw new Error(
      `Versione desktop (${tauriConf.version}) diversa da Android (${versionName}): allinea src-tauri/tauri.conf.json e Cargo.toml prima della release.`
    );
  }
  console.log(
    `Preparazione release ${tag} (versionCode ${versionCode}, desktop ${tauriConf.version})${dryRun ? ' [DRY RUN]' : ''}`
  );
} else {
  if (!fs.existsSync(latestManifestPath)) {
    throw new Error(
      `Manifest desktop congelato non trovato in ${latestManifestPath}: serve per mantenere attivo l'updater desktop durante la release Android-only.`
    );
  }
  try {
    frozenDesktopManifest = JSON.parse(fs.readFileSync(latestManifestPath, 'utf8'));
  } catch {
    throw new Error(`Manifest desktop congelato non valido in ${latestManifestPath}.`);
  }
  if (!frozenDesktopManifest?.version || !frozenDesktopManifest?.platforms?.['windows-x86_64']?.url) {
    throw new Error(`Manifest desktop congelato incompleto in ${latestManifestPath}.`);
  }
  console.log(
    `Preparazione release ${tag} (versionCode ${versionCode}, solo Android; desktop congelato ${frozenDesktopManifest.version})${dryRun ? ' [DRY RUN]' : ''}`
  );
}

const tauriEnv = withDesktop ? loadTauriSigningEnv() : null;

run('npx tsc --noEmit -p tsconfig.json');
run('npm test');
run('npm run build');
run('npx cap copy android');
run('.\\android\\gradlew.bat -p android :app:assembleRelease');
if (withDesktop) run('npx tauri build', tauriEnv);

if (!fs.existsSync(APK_OUT)) {
  throw new Error(`APK release non trovato in ${APK_OUT}`);
}

let desktopSetupOut;
let desktopSigOut;
let desktopPortableOut;
let desktopBytes;
let desktopSha256;
let desktopPortableBytes;
let desktopWebView2Dll;
let desktopWebView2Bytes;
let desktopPortableSha256;
let latestManifest = null;
const notesText = notes || `Release ${versionName}`;
const publishedAt = new Date().toISOString();
if (withDesktop) {
  desktopSetupOut = path.join(TAURI_NSIS_DIR, `Sentinel Wealth_${versionName}_x64-setup.exe`);
  desktopSigOut = `${desktopSetupOut}.sig`;
  desktopPortableOut = path.join(TAURI_RELEASE_DIR, 'sentinel-wealth.exe');
  desktopWebView2Dll = path.join(TAURI_RELEASE_DIR, 'WebView2Loader.dll');
  for (const [label, file] of [
    ['Installer desktop NSIS', desktopSetupOut],
    ['Firma updater desktop', desktopSigOut],
    ['Eseguibile portable desktop', desktopPortableOut],
    ['Loader WebView2 (portable)', desktopWebView2Dll],
  ]) {
    if (!fs.existsSync(file)) throw new Error(`${label} non trovato in ${file}`);
  }
  desktopBytes = fs.readFileSync(desktopSetupOut);
  desktopSha256 = crypto.createHash('sha256').update(desktopBytes).digest('hex');
  desktopPortableBytes = fs.readFileSync(desktopPortableOut);
  desktopWebView2Bytes = fs.readFileSync(desktopWebView2Dll);
  desktopPortableSha256 = crypto.createHash('sha256').update(desktopPortableBytes).digest('hex');
  const desktopSignature = fs.readFileSync(desktopSigOut, 'utf8').trim();
  if (!desktopSignature) {
    throw new Error(`Firma updater desktop vuota in ${desktopSigOut}`);
  }
  latestManifest = {
    version: versionName,
    notes: notesText,
    pub_date: publishedAt,
    platforms: {
      'windows-x86_64': {
        signature: desktopSignature,
        url: `https://github.com/${REPO}/releases/download/${tag}/SentinelWealth-${versionName}-windows-x64-setup.exe`,
      },
    },
  };
}

const bytes = fs.readFileSync(APK_OUT);
const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
const manifest = {
  schemaVersion: 1,
  versionCode,
  versionName,
  apkUrl: `https://github.com/${REPO}/releases/latest/download/SentinelWealth-release.apk`,
  sha256,
  size: bytes.length,
  publishedAt,
  notes: notesText,
};
const desktopInstallerAssetName = `SentinelWealth-${versionName}-windows-x64-setup.exe`;

if (dryRun) {
  console.log('--- update.json (Android) ---');
  console.log(JSON.stringify(manifest, null, 2));
  if (withDesktop) {
    console.log('--- latest.json (desktop) ---');
    console.log(JSON.stringify(latestManifest, null, 2));
    console.log(
      `Desktop: setup ${desktopBytes.length} byte (${desktopSha256}), portable exe ${desktopPortableBytes.length} byte (${desktopPortableSha256}) + WebView2Loader.dll ${desktopWebView2Bytes.length} byte (zippati in pubblicazione)`
    );
  } else {
    console.log(
      `Desktop sospeso (${frozenDesktopManifest.version}): latest.json congelato verrà ripubblicato invariato da ${latestManifestPath}`
    );
  }
  console.log('Dry-run completato: nessun artefatto locale modificato, nessuna release pubblicata su GitHub.');
  process.exit(0);
}

fs.mkdirSync(APK_DIR, { recursive: true });
const stableApk = path.join(APK_DIR, 'SentinelWealth-release.apk');
const versionedApk = path.join(APK_DIR, `SentinelWealth-${versionName}-release.apk`);
fs.copyFileSync(APK_OUT, stableApk);
fs.copyFileSync(APK_OUT, versionedApk);

const manifestPath = path.join(APK_DIR, 'update.json');
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Manifest Android scritto in ${manifestPath}`);

let desktopSetupAsset = null;
let desktopSetupStable = null;
let desktopSigAsset = null;
let desktopPortableAsset = null;
if (withDesktop) {
  fs.mkdirSync(DESKTOP_DIR, { recursive: true });
  desktopSetupAsset = path.join(DESKTOP_DIR, desktopInstallerAssetName);
  desktopSetupStable = path.join(DESKTOP_DIR, 'SentinelWealth-windows-x64-setup.exe');
  desktopSigAsset = path.join(DESKTOP_DIR, `${desktopInstallerAssetName}.sig`);
  desktopPortableAsset = path.join(DESKTOP_DIR, `SentinelWealth-${versionName}-windows-x64-portable.zip`);
  fs.copyFileSync(desktopSetupOut, desktopSetupAsset);
  fs.copyFileSync(desktopSetupOut, desktopSetupStable);
  fs.copyFileSync(desktopSigOut, desktopSigAsset);
  // Portable in ZIP con WebView2Loader.dll accanto all'eseguibile (build GNU: loader dinamico).
  const portableStage = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-portable-'));
  try {
    fs.copyFileSync(desktopPortableOut, path.join(portableStage, 'SentinelWealth.exe'));
    fs.copyFileSync(desktopWebView2Dll, path.join(portableStage, 'WebView2Loader.dll'));
    fs.rmSync(desktopPortableAsset, { force: true });
    const tarResult = spawnSync(
      'tar',
      ['-a', '-c', '-f', desktopPortableAsset, '-C', portableStage, 'SentinelWealth.exe', 'WebView2Loader.dll'],
      { stdio: 'inherit', cwd: ROOT }
    );
    if (tarResult.error) throw tarResult.error;
    if (tarResult.status !== 0 || !fs.existsSync(desktopPortableAsset)) {
      throw new Error('Creazione ZIP portable desktop non riuscita.');
    }
  } finally {
    fs.rmSync(portableStage, { recursive: true, force: true });
  }
  const portableZipBytes = fs.readFileSync(desktopPortableAsset);
  const portableZipSha256 = crypto.createHash('sha256').update(portableZipBytes).digest('hex');
  console.log(
    `Portable desktop: ${desktopPortableAsset} (${portableZipBytes.length} byte, SHA-256 ${portableZipSha256})`
  );
  fs.writeFileSync(latestManifestPath, `${JSON.stringify(latestManifest, null, 2)}\n`, 'utf8');
  console.log(`Manifest desktop scritto in ${latestManifestPath}`);
  console.log('--- latest.json (desktop) ---');
  console.log(
    JSON.stringify(
      { ...latestManifest, platforms: { 'windows-x86_64': { ...latestManifest.platforms['windows-x86_64'], signature: '<firma>' } } },
      null,
      2
    )
  );
} else {
  console.log(
    `Desktop sospeso (ADR-067): latest.json congelato ${frozenDesktopManifest.version} ripubblicato invariato da ${latestManifestPath}`
  );
}
console.log('--- update.json (Android) ---');
console.log(JSON.stringify(manifest, null, 2));

// Le note vengono inviate all'API GitHub come JSON UTF-8: su Windows `gh release create --notes-file`
// interpreta il file con la codepage OEM e può corrompere accenti e caratteri italiani.
const payloadFile = path.join(os.tmpdir(), `sentinel-wealth-release-${versionCode}.json`);
fs.writeFileSync(payloadFile, JSON.stringify({ body: notesText }), 'utf8');
try {
  const ghArgs = [
    'release',
    'create',
    tag,
    manifestPath,
    stableApk,
    versionedApk,
    latestManifestPath,
    ...(withDesktop
      ? [desktopSetupAsset, desktopSetupStable, desktopSigAsset, desktopPortableAsset]
      : []),
    '--repo',
    REPO,
    '--title',
    `Sentinel Wealth ${versionName}`,
    '--notes',
    `Release ${versionName}`,
  ];
  console.log(`> gh ${ghArgs.join(' ')}`);
  const result = spawnSync('gh', ghArgs, { stdio: 'inherit', cwd: ROOT });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`gh release create fallito (exit ${result.status})`);

  const idResult = spawnSync('gh', ['api', `repos/${REPO}/releases/tags/${tag}`, '--jq', '.id'], {
    encoding: 'utf8',
  });
  if (idResult.error) throw idResult.error;
  if (idResult.status !== 0) throw new Error(idResult.stderr || 'Impossibile leggere la release creata');
  const releaseId = idResult.stdout.trim();
  const patchResult = spawnSync(
    'gh',
    ['api', '--method', 'PATCH', `repos/${REPO}/releases/${releaseId}`, '--input', payloadFile],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  if (patchResult.error) throw patchResult.error;
  if (patchResult.status !== 0) {
    throw new Error(patchResult.stderr || `Aggiornamento note release fallito (exit ${patchResult.status})`);
  }
} finally {
  fs.rmSync(payloadFile, { force: true });
}
console.log(`Release ${tag} pubblicata su https://github.com/${REPO}/releases/tag/${tag}`);
