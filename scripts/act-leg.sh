#!/usr/bin/env bash
# Runs every probe workflow under act on this machine and writes one JSON line per run to results/act.jsonl.
# Called by .github/workflows/compare.yml on a GitHub ubuntu-24.04 runner; needs Docker and GITHUB_TOKEN.
set -uo pipefail

# #region pins
ACT_VERSION=0.2.99
IMAGE=catthehacker/ubuntu:act-24.04
# #endregion

mkdir -p results/act-logs bin
if [ ! -x bin/act ]; then
  curl -fsSL "https://github.com/nektos/act/releases/download/v${ACT_VERSION}/act_Linux_x86_64.tar.gz" | tar -xz -C bin act
fi
bin/act --version
: > results/act.jsonl

now() { date +%s.%N; }

# run <probe> <variant> [act flags...]: one act run of .github/workflows/probe-<probe>.yml, timed.
run() {
  local probe=$1 variant=$2; shift 2
  local log="results/act-logs/${probe}--${variant}.log" start end code skipped
  start=$(now)
  bin/act workflow_dispatch -W ".github/workflows/probe-${probe}.yml" "$@" > "$log" 2>&1
  code=$?
  end=$(now)
  skipped=$(grep -c 'Skipping unsupported platform' "$log")
  printf '{"probe":"%s","variant":"%s","exit":%d,"seconds":%.1f,"skippedJobs":%d}\n' \
    "$probe" "$variant" "$code" "$(echo "$end - $start" | bc)" "$skipped" >> results/act.jsonl
  echo "$probe/$variant: exit $code in $(echo "$end - $start" | bc) s"
}

# #region runs
# 1. act's defaults: no platform mapping for ubuntu-24.04.
run postgres-localhost no-mapping

# 2. The image, pulled once and timed: the cold start a first local run pays.
start=$(now); docker pull -q "$IMAGE"; end=$(now)
printf '{"probe":"image-pull","variant":"%s","exit":0,"seconds":%.1f,"skippedJobs":0}\n' \
  "$IMAGE" "$(echo "$end - $start" | bc)" >> results/act.jsonl

MAP=(-P "ubuntu-24.04=$IMAGE" --pull=false)
TOKEN=(-s "GITHUB_TOKEN=$GITHUB_TOKEN")

run postgres-localhost mapped "${MAP[@]}"
run postgres-label mapped "${MAP[@]}"
run artifacts no-server "${MAP[@]}"
run artifacts artifact-server "${MAP[@]}" --artifact-server-path "$PWD/results/act-artifacts"
run cache mapped "${MAP[@]}"
run token no-token "${MAP[@]}"
run token with-token "${MAP[@]}" "${TOKEN[@]}"
run fixture committed-only "${MAP[@]}"
mkdir -p fixtures && echo '{"notes":["one","two"]}' > fixtures/local-seed.json
run fixture untracked-file "${MAP[@]}"
rm -rf fixtures
run timeout mapped "${MAP[@]}"
run tools mapped "${MAP[@]}"
# A second run of the service job, once every image and action is cached.
run postgres-label warm "${MAP[@]}"
# #endregion
exit 0
