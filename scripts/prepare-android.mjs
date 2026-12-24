import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const MANIFEST_PATH = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
const RES_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res');

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

if (!fs.existsSync(path.join(ROOT, 'dist'))) {
  console.log('dist/ not found — building web assets first...');
  run('npm run build');
}

if (!fs.existsSync(ANDROID_DIR)) {
  run('npx cap add android');
}

if (fs.existsSync(MANIFEST_PATH)) {
  let manifest = fs.readFileSync(MANIFEST_PATH, 'utf8');
  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.WAKE_LOCK',
  ];

  const missingTags = requiredPermissions
    .filter((perm) => !manifest.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`);

  if (missingTags.length > 0) {
    manifest = manifest.replace(
      /<manifest([^>]*)>/,
      `<manifest$1>\n${missingTags.join('\n')}`
    );
    fs.writeFileSync(MANIFEST_PATH, manifest, 'utf8');
    console.log(`Added Android permissions: ${requiredPermissions.join(', ')}`);
  }
}

// Copy Sonora Studio icons into Android mipmap directories if present
const icon192 = path.join(ROOT, 'public', 'pwa-192x192.png');
const icon512 = path.join(ROOT, 'public', 'pwa-512x512.png');
const iconMaskable = path.join(ROOT, 'public', 'pwa-maskable-512x512.png');

if (fs.existsSync(RES_DIR) && fs.existsSync(icon192) && fs.existsSync(icon512)) {
  const densities = [
    { dir: 'mipmap-mdpi', src: icon192 },
    { dir: 'mipmap-hdpi', src: icon192 },
    { dir: 'mipmap-xhdpi', src: icon192 },
    { dir: 'mipmap-xxhdpi', src: icon512 },
    { dir: 'mipmap-xxxhdpi', src: icon512 },
  ];

  for (const d of densities) {
    const targetDir = path.join(RES_DIR, d.dir);
    if (!fs.existsSync(targetDir)) continue;
    fs.copyFileSync(d.src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(d.src, path.join(targetDir, 'ic_launcher_round.png'));
    if (fs.existsSync(iconMaskable)) {
      fs.copyFileSync(iconMaskable, path.join(targetDir, 'ic_launcher_foreground.png'));
    }
  }
  console.log('Updated Android launcher icons from public/pwa-*.png');
}

run('npx cap sync android');
console.log('Android Capacitor project is synced and ready for Gradle APK build.');
