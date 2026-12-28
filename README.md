# ShmoneyCloud — desktop music workspace

**Status: early development / functional foundation, not a finished release.** This repository contains a Tauri 2 + Rust desktop foundation, a React/TypeScript interface, a local SQLite index, and a local playback path for MP3, FLAC, WAV and OGG using Rodio (CPAL output backend). VK Music, remote radio, Mood Wave analysis, full metadata tagging, and the remaining modules are not implemented yet.

## Project structure

- `src/` — React UI, navigation, library views, Shmoney Sound catalogue presentation.
- `src-tauri/src/` — Rust commands, SQLite persistence, local folder indexing and audio playback.
- `src-tauri/tauri.conf.json` — Tauri v2 app and Windows bundle targets (MSI + NSIS).
- `catalog/shmoney-sound.json` — sourced starter catalogue; distinguishes core artists from associated artists.

## Requirements

- Windows 10/11 x64
- Node.js 20+
- Rust stable with the MSVC toolchain (`x86_64-pc-windows-msvc`)
- Microsoft C++ Build Tools / Windows SDK
- WebView2 Runtime

## Development

```powershell
npm install
npm run tauri dev
```

Frontend-only check:

```powershell
npm run build
```

## Windows release build

Run on Windows with the prerequisites installed:

```powershell
npm install
npm run tauri build
```

Tauri is configured to produce NSIS and MSI bundles. Expected output is under `src-tauri/target/release/bundle/`. A portable executable is not currently configured; it requires a separate packaging and data-location strategy.

## Local library

Use **Library → Import Folder**. The Rust backend recursively indexes files with `.mp3`, `.flac`, `.wav`, and `.ogg` extensions in SQLite under the app data directory. It does not move or upload files. Track title currently comes from the filename; embedded metadata/tag parsing is a follow-up task. The audio decoder is Rodio 0.17 with its MP3/FLAC/Vorbis/WAV features enabled. M4A/AAC/Opus are intentionally not advertised as supported in this foundation.

## Architecture decisions

- Tauri 2 keeps the native shell small and uses the installed WebView2 runtime.
- Business operations and SQLite persistence live in Rust.
- React is restricted to UI state and rendering.
- SQLite uses WAL and indexes common library lookup fields.
- Folder scans are synchronous within a command in this initial version; move scanning to a bounded Tokio task with progress events before large-library production use.
- The current player keeps one output stream and one sink. Seek, next/previous queue, crossfade, equalizer, media keys, and audio visualizer are not yet implemented.
- Tauri capabilities are intentionally minimal: core defaults and the directory/file dialog plugin only.

## Official music services

The **Services** page opens VK Music and SoundCloud in the user's default system browser using the official websites. This is intentional: provider sign-in popups, OAuth flows, CAPTCHA and existing browser sessions work in the normal browser profile. ShmoneyCloud does not ask for or store provider passwords.

This is an honest service-hub integration, not a unified third-party streaming API client:
- Each provider retains its own player, queue, recommendations, subscription checks and advertising.
- The current release does not claim a shared cross-provider playback queue or removal/replacement of provider ads.
- VK's official public developer surface does not provide a dependable generally available third-party music playback integration. Unofficial password-based token extraction, private endpoints and cookie scraping are intentionally excluded.
- SoundCloud's API requires app credentials and imposes restrictions on third-party music-service use and mixing SoundCloud content with other sources. API access will only be added if SoundCloud approves the intended app and usage.
- Provider pages are not embedded in a restricted WebView. The app hands off to the default browser so popups and provider login flows are handled by the browser itself.


## Shmoney Sound catalogue provenance

The seed catalogue is deliberately conservative. The Flow identifies Rocket, Lildrughill, Fresco and Showbiz School as the main representatives of the crew, and describes Showbiz School as founder of the Shmoney Sound studio. The Flow also mentions Marco-9 as associated with the studio, so the app labels Marco-9 as an associated artist, not a confirmed core member. Festival guest Slimesito is not seeded as a member.

Sources:
- https://the-flow.ru/news/shmoney-fest-2025
- https://the-flow.ru/releases/showbiz-school-chronic-affect
- https://shmoneyfest.ru/

## Resource measurements

No resource figures are claimed yet. This environment did not contain a Rust toolchain or Windows runtime, so the Tauri executable could not be built or profiled here. Measure on a clean Windows machine with Task Manager / Windows Performance Recorder for:

1. cold idle after startup and 2 minutes settled;
2. library view with 10k+ indexed tracks;
3. local playback without visualizer;
4. playback with visualizer enabled (once implemented).

Record private bytes, working set, CPU average/peak, GPU 3D and audio glitches. Do not treat the requested 50–100 MB RAM as a guarantee; WebView2 process overhead varies by Windows version and installed runtime.

## Current limitations / next milestones

1. Install Rust + Windows build tools and validate Cargo/Tauri compilation.
2. Add Lofty tag parsing and artwork cache with size limits.
3. Move scanning to bounded async jobs and expose progress/cancellation.
4. Implement queue persistence, seek/position reporting, hotkeys and media session controls.
5. Verify VK official API availability and build a provider adapter only for permitted scopes.
6. Implement Mood Wave feature extraction and recommendation logic over real library metadata.
7. Add user-editable theme profiles and JSON import/export.
8. Add automated Rust and frontend tests, then profile Windows release builds.

## Security notes

The UI uses a strict local CSP and the Tauri capability is limited. Do not add broad filesystem, shell, or HTTP permissions to make an integration appear to work. Any remote provider must have a documented official authorization flow and explicit scopes.

## Build on GitHub without a local Rust toolchain

See [BUILD-WINDOWS.md](BUILD-WINDOWS.md). The included GitHub Actions workflow compiles and packages
Windows NSIS/MSI installers on a hosted Windows runner. No local Rust compiler is required.
