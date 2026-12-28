# Build ShmoneyCloud for Windows without installing Rust locally

This project includes a GitHub Actions workflow at `.github/workflows/windows-build.yml`.
GitHub only discovers workflows when that directory is directly at the repository root.

## If you are uploading this ZIP to GitHub

1. Extract the ZIP on your PC.
2. Open the extracted `ShmoneyCloud` folder.
3. Select **all contents inside it**, including the hidden `.github` folder. Do not upload the outer `ShmoneyCloud` folder as one nested folder.
4. Upload those contents to the top level of your GitHub repository. The repository root must show `package.json`, `src`, `src-tauri`, and `.github` side by side.
5. Commit the upload to the default branch (`main` or `master`).

## Run the build

1. Open the repository's **Actions** tab.
2. Select **Build ShmoneyCloud for Windows** in the left sidebar.
3. Click **Run workflow**, choose the default branch, then click the green **Run workflow** button.
4. Wait for the run to finish successfully.
5. Open the completed run and download the **ShmoneyCloud-Windows-Installers** artifact.
6. Extract that artifact and run the `.exe` installer (NSIS) or `.msi` package.

The hosted Windows runner installs/uses the Rust toolchain and Windows build environment; you do not need to install Rust on your own PC.

## Important

- This workflow creates installers; it is not itself a prebuilt installer.
- VK Music is not connected in this initial version. No unofficial stream extraction or DRM bypass is implemented.
- The current audio/library implementation is an initial functional foundation; not every screen in the UI is a completed feature.
- If a run fails, open the failed step and share its log so the build issue can be diagnosed.
