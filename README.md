# StarbaseIndy
Repository for web content, such as the (future) registration system, online pocket schedule, etc.


## Developer setup

### Run the event utilities

For event years that use the shared tools, install dependencies once from the repository root, then run the launchers in the selected year's `util2` directory. Git symlinks and Windows Developer Mode are not required.

```powershell
$year = Read-Host 'Event year (YYYY)'
npm ci --prefix .\scripts
node ".\$year\util2\index.js"
Push-Location ".\$year\util2"
bash genPocketSchedule.sh
Pop-Location
node ".\$year\util2\parseVendorsForProgramGuide.js" .\path\to\vendors.csv
```

The data generator reads spreadsheet settings from the selected year's `util2/config.json`, and the pocket schedule launcher supplies that year's room presets. Where the vendor parser is available, its CSV input path is relative to your working directory and it writes `vendors.html` to the selected year's `util2` directory. Event years that have not migrated still use their own scripts and dependencies.

The launchers use the [published KonOpas tools package](https://github.com/dpmott/konopas/releases/tag/v0.9.8), pinned in [`scripts/package.json`](./scripts/package.json) and its lockfile. When upgrading, pin the exact release tarball and update the lockfile together. Spreadsheet settings, room presets, and vendor HTML generation stay in StarbaseIndy.

To check for dependency updates, run `npm outdated --prefix .\scripts` from the repository root.


## Online Programming Guide

### Refresh the KonOpas browser assets

GitHub Pages serves the checked-in files directly. Run the shared refresh from the repository root in Bash (Git Bash on Windows), then review and commit the resulting files. The refresh requires `curl`, `unzip`, and either `sha256sum` or `shasum`. No year argument or npm install is needed:

```bash
bash scripts/refresh-konopas-assets.sh
```

The refresh command verifies the pinned [KonOpas release ZIP](https://github.com/dpmott/konopas/releases/tag/v0.9.8) and copies its entire `dist/` tree into the shared `assets/konopas/<version>/` directory. Only `dist/` is copied into the repository; release tooling stays out. Commit the versioned directory so GitHub Pages can serve the assets without a build. The 2025 guide references it with relative URLs in `index.html` and `konopas.appcache`; earlier guides still use their own copies.

Refreshing does not edit any event files. To upgrade, update the version and SHA-256 in the refresh script together, then update the URLs in the HTML and app-cache manifest of each guide you want to upgrade. Keep any version still referenced by an event.

### Create guide for new year

* Copy folder from prior year
* Update `key` in both entries of the new year's `util2/config.json` with the new spreadsheet ID
* * e.g.: https://docs.google.com/spreadsheets/d/1BjDDm1Bss-Qn_IbeJIM-MbcefHfW2kVMcMR0bRgMWZI/edit?usp=sharing
* Update index.html
* * new KONOPAS ID
* * delete vendor list
* * update year references
* * update convention dates
* Generate people/program data files using util2 script
* Update publish.html URL to specify year
* Register new convention + year with lambda (CloudFormation/index.js)
* Test publishing lambda
* * Publish: e.g. https://starbaseindy.github.io/StarbaseIndy/2021/publish.html)
* * View: e.g. https://starbaseindy.github.io/StarbaseIndy/2021
* Clean out and pre-populate images folder of presenters/guests
* Update qr-code.png (https://tinyurl.com, https://www.qrcode-monkey.com)
* Update OnlineMap.jpg
* If necessary, update title.jpg, favicon.192.png, and favicon.ico

