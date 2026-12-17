# Project TODO

## Offline Archive & Local Search

**Deferred.** Originally proposed for v1.10.0. That version now covers media rights and the Drive audit. Implementation is on hold. No new version or date has been assigned.

The goal is to use the existing catalogue and [v1.9.0 backup](docs/preservation.md) even when Google Drive, GitHub and the original government sources are unreachable.

### Offline viewer

- [ ] Keep the existing English interface and let users switch between Google Drive and local files.
- [ ] Open documents, view photographs and play videos directly from local storage.

### Full-text search

- [ ] Search OCR and extracted PDF text without a network connection.
- [ ] Highlight matches and open the matching page of the selected document.

### Local startup

- [ ] Provide launch scripts for macOS, Windows and Linux.
- [ ] Detect the location of the local archive automatically.
- [ ] Read both snapshots directly from an external backup such as the Transcend drive. Leave the backup unchanged and avoid copying the full 25 GB archive.

### Diagnostics

- [ ] Show the active mode (Online or Offline) and whether local storage is available.
- [ ] Identify missing files and detect corruption using the stored SHA-256 checksums.

### Verification and release

- [ ] Add automated tests for offline use, source switching, missing files and checksum failures.
- [ ] With networking disabled, launch the catalogue, search for a phrase, open the matching PDF page and play a local video. Confirm that the backup remains unchanged.
- [ ] Document setup, usage and troubleshooting in English.
- [ ] When approved for release, follow the [release checklist](CONTRIBUTING.md) to update VERSION, CHANGELOG.md and CITATION.cff, commit and push the changes, tag the assigned version and publish the GitHub Release.
