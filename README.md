# Sonora Studio — Mobile DAW & Android APK Build

Multi-track music production studio with a 16-step Beat Maker, Piano Roll, Guitar & Piano Chord Studio, AI Lyrics-to-Voice & Beat Studio, Microphone Recorder with Voice FX, Mixer, Mastering, and 44.1 kHz WAV Export.

## Automatic Android APK Build on GitHub

This repository is pre-configured with **Capacitor** (`capacitor.config.json`) and a **GitHub Actions** workflow (`.github/workflows/build-android-apk.yml`) to compile a ready-to-install Android Debug APK automatically in the cloud.

### Steps to Get Your APK
1. Push this repository to GitHub (`main` or `master` branch).
2. *(Optional for AI Lyrics/Voice inside the APK)*: In your GitHub repo go to **Settings → Secrets and variables → Actions → Variables**, add `VITE_API_BASE_URL` pointing to your deployed Sonora Studio server URL. All local studio features (Beat Maker, 10 Demo Beats, Instruments, Piano Roll, Mic Recording, Voice FX, Mixer, Mastering, WAV Export) work 100% offline inside the APK without any server URL.
3. Open the **Actions** tab on GitHub and click **Build Android APK** (triggers automatically on push, or click **Run workflow**).
4. Once complete, download the **`sonora-studio-debug-apk`** artifact (`app-debug.apk`) and install it on your Android phone.

### Local Build (if Android SDK & Java 21 are installed)
```bash
npm install
npm run android:apk
```
The compiled APK is output to `android/app/build/outputs/apk/debug/app-debug.apk`.
