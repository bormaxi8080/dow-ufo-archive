# Backup and recovery

Use a separate physical device with at least 26 GB available. Keep it disconnected between checks and store a second copy elsewhere. A synced folder can propagate deletions. The checks below detect damage. Repair requires another good copy.

## What is covered

The June snapshot uses 221 files. December reuses 220 and adds 381, including a replacement for D042. Both versions survive because each file is stored under its SHA-256 digest. The 602 distinct attachments total 24,815,598,935 bytes.

Each release includes a copy of the committed tree (including the offline site, OCR index, dated metadata and checksum lists), the original December CSV and the ZIP of 417 extracted texts with its index. Git history and browser data are separate. Use **My research → Download backup** to save private notes and collections.

## Create a backup

Use a clean checkout of the release tag, Git and Python 3.10 or later. Run from the project root. Download and unpack the [June](https://drive.google.com/drive/folders/1Y77idt0kNKMem6Ijy4dCWIRsEqEazQQs) and [December](https://drive.google.com/drive/folders/1s5_GuvSTHr8lJ14YCe32WBpDW5vXosGD) folders separately. Keep the original attachment names. Put [uap-data.csv](https://drive.google.com/file/d/1Nyu28L8zhBMQvd5FdPvmh85D3IiIUJgj/view) and [ufo-archive-pdf-text-v1.7.0.zip](https://drive.google.com/file/d/1C4Az83LHgOzxzmDAtJHMMf5jvOZwan51/view?usp=drivesdk) in an extras folder. Leave the text ZIP intact.

Replace the example paths. Confirm that the external device is mounted before creating the directory.

```sh
VAULT=/media/backup/ufo-archive
mkdir "$VAULT"
python3 scripts/preserve.py catalogue
python3 scripts/preserve.py create "$VAULT" \
  --folder /inputs/june/war_gov_ufo_asset_archive \
  --folder /inputs/december/war_gov_ufo_asset_archive \
  --extras /inputs/extras
```

Creation checks the stored bytes and prints the commit and manifest SHA-256. **Keep that digest separately** from the device. The adjacent manifest.sha256 file alone cannot detect replacement of both files. If interrupted, repeat the create command. It rechecks completed objects and refuses to overwrite a damaged object or an existing release. Use a fresh destination if a copy is damaged. Keep the shared objects directory with all release directories.

## Check and restore offline

Use a trusted matching checkout. If only the backup remains and you trust the device, run the commands from `"$VAULT/v1.10.0/project"`. Verification and recovery use the Python standard library and require no network or Git. Set VAULT as above and replace the digest below with your independent copy.

```sh
DIGEST='paste-the-64-hexadecimal-characters-here'
python3 scripts/preserve.py verify "$VAULT" --manifest-sha256 "$DIGEST"
python3 scripts/preserve.py restore "$VAULT" --manifest-sha256 "$DIGEST" \
  --date 2026-06-05 --output /recovery/first-test
cd /recovery/first-test/2026-06-05
shasum -a 256 -c SHA256SUMS
```

Use an existing parent directory and a new output name outside the backup. Restore checks the written files before publishing the directory. The result includes project, extras and one folder per selected date with its original filenames. The date limits attachment recovery only. Omit `--date` for both editions and allow at least 34 GB free, since shared files will be written twice. See [integrity checks](integrity.md) for more ways to inspect a restored folder.

## Routine checks

[GitHub Actions](../.github/workflows/validate.yml) runs repository checks on Sundays at 05:23 UTC, including catalogue, CSV, OCR and checksum list consistency. It cannot read your offline device or verify the live Drive files. Run the full verify command after reconnecting the device and before relying on it. Periodically restore to a fresh directory and check the dated checksum lists. If a check fails, retain the affected copy and [compare the inventories](integrity.md) before replacing any files.
