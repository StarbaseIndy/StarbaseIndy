# StarbaseIndy
Repository for web content, such as the (future) registration system, online pocket schedule, etc.


## Developer setup

Use Node.js 24 for repository development and linting. Each tool package has its own lockfile; install from the repository root with `npm ci --prefix PATH_TO_PACKAGE`. The badge-processing script uses the dependencies in `SquareSpace/metadata/`. Square browser automation uses the browser installed by Puppeteer's normal npm install step.

### Run the event utilities

Install dependencies once from the repository root, then run the launchers available in the selected year's `util2` directory. Git symlinks and Windows Developer Mode are not required.

```powershell
$year = Read-Host 'Event year (YYYY)'
npm ci --prefix .\scripts
node ".\$year\util2\index.js"
node ".\$year\util2\pocketSchedule.js"
node ".\$year\util2\parseVendorsForProgramGuide.js" .\path\to\vendors.csv
```

The data generator reads spreadsheet settings from the selected year's `util2/config.json`. Use the pocket schedule launcher where present to apply that year's room presets. Where the vendor parser is available, its CSV input path is relative to your working directory and it writes `vendors.html` to the selected year's `util2` directory. The standalone pocket schedule archive has no `util2` launcher.

For intentional concurrent programming, put separate area names such as `Room.a` and `Room.b` in the program sheet's `loc.0` column to get separate pocket-schedule columns. Or add an umbrella event in the same location that starts before the first activity and runs through the last one. The pocket schedule nests those activities but still reports the overlaps. Use a descriptive umbrella title for the pocket schedule and put the longer explanation in the event description for the online guide.

Publishing a guide also generates its pocket schedule. Both the publisher and the local launcher use the year's optional `util2/pocketSchedule.json`: use `locations` to set the room order and `exclude` to omit rooms. Without it, both use the default room order and exclusions. Explicit `--locations` and `--exclude` arguments override those settings locally. See [the 2025 settings](./2025/util2/pocketSchedule.json) for an example. JSON settings require KonOpas tools 0.9.10 or newer.

The local year commands download CSV anonymously by default. No Google sign-in, Desktop OAuth JSON, or per-operator setup is needed, but every source must allow anonymous downloads. Making a spreadsheet anonymously readable exposes the source data, not just the columns used by the guide.

For private sheets, use the web publisher or opt into local Google sign-in. Set up a Desktop client using the [KonOpas instructions](https://github.com/dpmott/konopas#nodejs-utilities), then run:

```powershell
node ".\$year\util2\index.js" --google-oauth-client "$env:LOCALAPPDATA\konopas\google-desktop.json"
```

Keep the client JSON outside Git. The option is only for local generation; the web publisher uses its own Web OAuth client.

The launchers and authenticated cloud publisher use the same [published KonOpas tools package](https://github.com/dpmott/konopas/releases/tag/v0.9.11). When upgrading, update the release tarball pin and lockfile in both [`scripts/`](./scripts/) and [`CloudFormation/konopas-publish/src/`](./CloudFormation/konopas-publish/src/). Spreadsheet settings, room presets, and vendor HTML generation stay in StarbaseIndy.

To check for dependency updates, run `npm outdated --prefix .\scripts` from the repository root.


## Online Programming Guide

### Refresh the KonOpas browser assets

GitHub Pages serves the checked-in files directly. Run the shared refresh from the repository root in Bash (Git Bash on Windows), then review and commit the resulting files. The refresh requires `curl`, `unzip`, and either `sha256sum` or `shasum`. No year argument or npm install is needed:

```bash
bash scripts/refresh-konopas-assets.sh
```

The refresh command verifies the pinned [KonOpas release ZIP](https://github.com/dpmott/konopas/releases/tag/v0.9.9) and copies its entire `dist/` tree into the shared `assets/konopas/<version>/` directory. Only `dist/` is copied into the repository; release tooling stays out. Commit the versioned directory so GitHub Pages can serve the assets without a build. All interactive guides reference the shared runtime in `index.html` and `konopas.appcache`. The standalone pocket schedule archive does not use KonOpas.

Refreshing does not edit any event files. To upgrade, update the version and SHA-256 in the refresh script together, then update the URLs in the HTML and app-cache manifest of each guide you want to upgrade. Update the runtime path in [`scripts/create-year.js`](./scripts/create-year.js) for future guides. Keep any version still referenced by an event.

### Shared branding

Interactive guides use the same title image and PNG favicon from [`assets/branding/default/`](./assets/branding/default/). To override branding for one event, put its images in that year's `data/` folder and update the corresponding URLs in its `index.html` and `konopas.appcache`. Existing year-local `favicon.ico` files are unchanged.

### Create guide for new year

From the repository root, run:

```text
node scripts/create-year.js YYYY SPREADSHEET_ID
```

Use the ID between `/d/` and `/edit` in the new Google Sheets URL. The command defaults to tab GIDs `0` (program) and `958660582` (people), matching the recent guides. If the new spreadsheet uses different tabs, pass both GIDs after the spreadsheet ID or edit the generated `util2/config.json`.

The command needs only Node.js and refuses to overwrite an existing year. It writes static pages from [`scripts/templates/year/`](./scripts/templates/year/), a year-specific publishing URL and KonOpas ID, empty data files, and launchers for the shared tools. Commit the generated files after editing and testing them; GitHub Pages does not run the command. Editing a template affects future years only.

To create a new workbook instead of supplying an existing spreadsheet ID, install the script dependencies with `npm ci --prefix .\scripts`, then scaffold the year without an ID and run the spreadsheet creator with the same Desktop OAuth client JSON used for private-sheet generation:

```powershell
node .\scripts\create-year.js 2027
node .\scripts\create-program-guide-sheet.js 2027 --google-oauth-client "$env:LOCALAPPDATA\konopas\google-desktop.json"
```

The creator builds the `prog`, `people`, and `lookup` tabs from KonOpas's bundled JSON template, with dropdowns, formulas, and protected headers and calculated cells. Both generated workbooks and the [Google Sheets template](https://docs.google.com/spreadsheets/d/10WiDSej7YX84Tu7nwo9Y3Zo_ncmp_wrNsQyy43VjeCU/edit) are preconfigured for 1,000 events and 200 participants, excluding the headers. The creator uses the signed-in Google account's My Drive root and doesn't change sharing. The workbook is named `SBI 2027 Program Guide`, following the year you give; use `--title` to override it. If cached Desktop authorization exists for that client, the creator reuses it; otherwise it opens the browser for consent. It writes `2027/util2/config.json` locally without staging or committing it and refuses to overwrite an existing config. If creation cannot be confirmed, check My Drive before retrying: titles are not unique. AWS is not required.

1. Fill in dates, venue, and other event details in the new `index.html`. Add this year's vendor content, presenter photos, map, and QR code as needed. No content or media is copied from last year.
2. Follow [Run the event utilities](#run-the-event-utilities) to replace the empty program and people files with spreadsheet data. Add `util2/pocketSchedule.json` only if you need to set the pocket schedule's room order or exclusions.
3. Commit the new year's `util2/config.json` to the publishing branch, then [register the convention and year](./CloudFormation/README.md#writing-the-configuration) with the publishing Lambda. The spreadsheet settings are read from Git; registering a year or changing its spreadsheet settings does not require a stack deployment.
4. Review the guide, then check it on GitHub Pages at `https://starbaseindy.github.io/StarbaseIndy/YYYY/`. The year's `publish.html` opens the publisher: sign in with Google, grant access to the configured sheets if prompted, and explicitly click **Publish guide**. The source spreadsheet can be private, but the generated guide is public.

