# StarbaseIndy
Repository for web content, such as the (future) registration system, online pocket schedule, etc.


## Developer setup

### Enable Git symlinks

On Windows, enable **Developer Mode** in Windows Settings before cloning or repairing a checkout. If your organization does not allow Developer Mode, use an elevated terminal for Git operations that create symlinks, if permitted. GitHub authentication does not grant Windows permission to create symlinks.

For a new checkout, set the option at clone time so it applies to the first checkout:

```sh
git clone --config core.symlinks=true https://github.com/StarbaseIndy/StarbaseIndy.git
```

From inside the checkout, verify the setting and where it comes from:

```sh
git config --show-origin --get core.symlinks
```

The value should be `true`. This is a local Git setting, not a tracked change.

### Repair an existing checkout

When `core.symlinks` was disabled at checkout, Git may have created regular text files containing the link targets. Changing the setting does not replace those files, and `git status` may report a clean working tree even when the placeholders are present.

1. From the repository root, enable symlinks and list tracked entries:

   ```sh
   git config --local core.symlinks true
   git ls-files --stage
   ```

2. Look for entries with mode `120000` (tracked symlinks). If there are none, there is nothing to repair. For each path that is still a regular file, confirm it contains only the expected link target and has no local changes you need to keep. You can see the target Git has staged with `git show ":<symlink-path>"`, replacing `<symlink-path>` with the repository-relative path from the listing.

3. Delete only the confirmed placeholder file, then restore that path from the index:

   ```sh
   git restore --worktree -- "<symlink-path>"
   ```

   Verify that the restored path is a symlink and that it opens its target. In PowerShell, `(Get-Item -LiteralPath "<symlink-path>").LinkType` should report `SymbolicLink`; on macOS or Linux, `ls -l "<symlink-path>"` should show the link and its target. If checkout reports `Permission denied` on Windows, check Developer Mode or use an elevated terminal before retrying.


## Online Programming Guide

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

