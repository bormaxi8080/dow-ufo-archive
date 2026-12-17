# Monitoring and review

[Updates](https://bormaxi8080.github.io/dow-ufo-archive/#updates) · [Workflow runs](https://github.com/bormaxi8080/dow-ufo-archive/actions/workflows/monitor.yml) · [Compare reviewed snapshots](comparison.md)

## Run a check

The [workflow](../.github/workflows/monitor.yml) runs on Mondays and Thursdays at 06:17 UTC, on changes to monitor code or dated data in main, and on manual dispatch from main. Run the same check locally with Python 3.10+ and curl.

```sh
python3 scripts/monitor.py --output .local/monitor
```

The check selects the latest validated snapshot and uses its mirror inventory. It never modifies a published snapshot. A successful workflow means the check ran. Inspect the source and link states to see what it could verify.

## Read the reports

Open a run and download the **archive-review** artifact within 30 days. It includes three files.

- `latest.json` contains a UTC check time, snapshot date, run ID, catalogue status, candidate counts and link totals.
- `review.json` includes the summary, possible changes and the state and HTTP code for each file and provider. A null candidate list means there was no reliable comparison. An empty list means no differences were found.
- `candidates.csv` lists the evidence source, proposed status, matching ID where available, title and changed fields. Consult the JSON before interpreting a header-only CSV.

The workflow writes only the aggregate JSON to [codex/monitor-status](https://github.com/bormaxi8080/dow-ufo-archive/tree/codex/monitor-status). Its commit history preserves past summaries. The job needs repository contents write access for this branch. The HTTPS Updates view checks the public raw JSON when opened and keeps the newer dated report. Offline use falls back to the [bundled report](../data/monitor.json).

## Interpret source changes

The first source is the [official CSV](https://www.war.gov/Portals/1/Interactive/2026/UFO/uap-data.csv). If it cannot be read or fails validation, the monitor checks the newest dated CSV in [SeeingBlue/uap-corpus-viewer](https://github.com/SeeingBlue/uap-corpus-viewer/tree/main/snapshots), provided it postdates the reviewed snapshot. It pins the request to the discovered commit and records the CSV digest. If there is no usable newer copy, the monitor tries the [PURSUE UFO Tracker CSV](https://pursueufotracker.com/uap-data-csv) and records its SHA-256. The tracker URL is mutable. Both independent copies can lag the publisher or differ from it. The official status remains visible.

The CSV lacks stable archive IDs. Comparison uses unique titles and normalizes whitespace in source columns. A title change may produce an addition and a removal. The monitor rejects malformed or duplicate rows, required column changes and potentially truncated lists with fewer than 80% of the original row count or less than 70% overlap by title. These thresholds flag comparisons for manual investigation. An HTTP error alone cannot remove records.

## Interpret links

The monitor probes each distinct original with a bounded byte range and checks the file signature. It checks the public Drive viewer title against the indexed filename. A reachable viewer does not verify a complete download. Consult [integrity checks](integrity.md) for size and SHA-256 verification.

| State | Meaning |
| --- | --- |
| reachable | Expected file signature or public viewer title received |
| restricted | HTTP 401, 403 or 429, or a redirect to Google sign-in |
| missing | HTTP 404 or 410 at check time |
| unverified | Network failure, unsupported host, unexpected response or size limit |
| unindexed | No corresponding mirror entry |

## Publish reviewed material

Review the differences against the publisher, resolve renamed IDs and check the attachments. Follow the [contribution instructions](../CONTRIBUTING.md) to add a dated snapshot and rebuild the site. No candidate automatically enters the catalogue, change badges or [Atom feed](https://bormaxi8080.github.io/dow-ufo-archive/feed.xml).

Atom uses the first reviewed capture time as the publication time and the latest reviewed change time as the update time. The source release date appears in each summary. Historical entries retain their last reviewed links even if a later snapshot drops the ID.
