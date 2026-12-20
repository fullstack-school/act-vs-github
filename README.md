# act-vs-github

[![ci](https://github.com/fullstack-school/act-vs-github/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/act-vs-github/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/run-github-actions-locally/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/act-vs-github)

Nine small CI jobs taken from real workflows, each run by GitHub and by act 0.2.99 on the same ubuntu-24.04 runner type, with which side passed and how long each took.

```console
$ npm run report -- results/2026-12-20
| Probe | GitHub | s | act variant | act | s |
|---|---|---|---|---|---|
| postgres-localhost | success | 13 | first-run | fail | 0.2 |
| postgres-localhost | success | 13 | medium-defaults | skipped | 0.3 |
| image-pull | - | - | catthehacker/ubuntu:act-24.04 | pull | 24.1 |
| postgres-localhost | success | 13 | mapped | pass | 32.1 |
| postgres-label | failure | 24 | mapped | fail | 6.0 |
| artifacts | success | 10 | no-server | fail | 11.2 |
| artifacts | success | 10 | artifact-server | fail | 85.0 |
| artifacts-v4 | success | 12 | artifact-server | pass | 18.5 |
| cache | success | 7 | mapped | pass | 62.2 |
| token | failure | 2 | gh-fallback | pass | 0.7 |
| token | failure | 2 | with-token | pass | 0.7 |
| token | failure | 2 | no-token | fail | 0.5 |
| fixture | failure | 5 | committed-only | fail | 1.6 |
| fixture | failure | 5 | untracked-file | pass | 3.3 |
| timeout | cancelled | 75 | mapped | pass | 75.3 |
| tools | success | 4 | mapped | fail | 0.3 |
| postgres-localhost | success | 13 | warm | fail | 0.2 |
```

## What it shows

Measured on 20 December 2026 in [compare run 50574726907](https://github.com/fullstack-school/act-vs-github/actions/runs/50574726907): GitHub's `ubuntu-24.04` runner (image 20261129.29.1), act 0.2.99, `catthehacker/ubuntu:act-24.04`. The article is [How to run GitHub Actions locally with act (and what it gets wrong)](https://fullstack.school/run-github-actions-locally/).

- Three jobs failed on GitHub and passed under act: a commit-status write under `permissions: contents: read` (act used the token from `gh auth token`), a test reading an untracked fixture, and a 75-second step under `timeout-minutes: 1`. A fourth passed on GitHub and act skipped it with exit 0: with the config act's own first-run prompt writes, `runs-on: ubuntu-24.04` has no image.
- Three jobs passed on GitHub and failed under act: `upload-artifact@v7` (act's artifact server rejects its `mime_type` field, even with `--artifact-server-path`; v4 passes), a step that needs `psql`, `gh` or `aws` (the act image has none of them), and a Postgres job run right after a failed one (the failed job's service still held port 5432).
- The Postgres service on `localhost:5432` passed on both; by its label `postgres` it failed on both.

## Run it

Needs Node 24. The recorded run is in `results/2026-12-20/`: the act logs, GitHub's jobs from the API and the merged summary.

<!-- run -->
```console
$ npm install
…
$ npm test
…
ℹ pass 10
ℹ fail 0
…
```

To measure again, run the `compare` workflow (Actions tab, or a `repository_dispatch` of type `measure`) and download its `compare-results` artifact. To run one probe under act on your own machine, with Docker running:

```bash
act workflow_dispatch -W .github/workflows/probe-token.yml -P ubuntu-24.04=catthehacker/ubuntu:act-24.04 --rm
```

## Use it in your project

Pin act and its image the way `scripts/act-leg.sh` does, and map the exact runner label your workflows use:

<!-- include: scripts/act-leg.sh#pins -->
```bash
ACT_VERSION=0.2.99
IMAGE=catthehacker/ubuntu:act-24.04
```

Then give act a token with only the permissions the job declares, never your `gh` login. A job like this one fails on GitHub and passes under act with a personal token:

<!-- include: .github/workflows/probe-token.yml#token -->
```yaml
status:
  runs-on: ubuntu-24.04
  permissions:
    contents: read
  steps:
    - name: Write a commit status (needs statuses write)
      env:
        TOKEN: ${{ secrets.GITHUB_TOKEN }}
      run: |
        curl -fsS -o /dev/null -w '%{http_code}\n' -X POST \
          -H "Authorization: Bearer $TOKEN" \
          "https://api.github.com/repos/${{ github.repository }}/statuses/${{ github.sha }}" \
          -d '{"state":"success","context":"probe-token"}'
```

## How it works

| File | What it does |
|---|---|
| `.github/workflows/probe-*.yml` | One reusable workflow per job under test: Postgres on localhost and by label, artifacts v7 and v4, cache, token, fixture, timeout, tools |
| `.github/workflows/compare.yml` | Calls every probe on GitHub, runs `scripts/act-leg.sh` in one job on the same runner type, then merges both |
| `scripts/act-leg.sh` | Installs act 0.2.99, runs each probe with and without the flags that change the result, times each run |
| `scripts/lib.ts`, `scripts/report.ts` | Merge GitHub's jobs and act's runs into one row per run, and print the table |
| `results/2026-12-20/` | The recorded run |

## What the tests prove

- `permissions: contents: read` stops the status write on GitHub (403), and act's run writes it (201) with the token from `gh auth token`.
- An untracked fixture file makes the test pass under act and fail on GitHub.
- `timeout-minutes: 1` cancels a 75-second job on GitHub; act runs it to the end and passes.
- act skips an unmapped `ubuntu-24.04` job and exits 0.
- `upload-artifact@v7` fails under act with the artifact server on; v4 passes.
- The act image lacks `psql`, `gh` and `aws`.
- A failed act job leaves its Postgres service holding port 5432, and the next service job can't start.

## Limits

One run on one runner type, so the times are one sample each. act ran on GitHub's runner, not a laptop: Docker Desktop on macOS or Windows networks containers differently, and a laptop's first pull is slower or faster than a runner's. act changes often; this is 0.2.99.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/act-vs-github/issues).
