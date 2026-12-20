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
# 1. A first run with no config: act asks which image size to use, and with no terminal it exits.
run postgres-localhost first-run
# The config act's own prompt writes for "Medium": it maps ubuntu-latest, 22.04, 20.04 and 18.04.
mkdir -p ~/.config/act
printf -- '-P ubuntu-latest=catthehacker/ubuntu:act-latest\n-P ubuntu-22.04=catthehacker/ubuntu:act-22.04\n-P ubuntu-20.04=catthehacker/ubuntu:act-20.04\n-P ubuntu-18.04=catthehacker/ubuntu:act-18.04\n' > ~/.config/act/actrc
run postgres-localhost medium-defaults

# 2. The image, pulled once and timed: the cold start a first local run pays.
start=$(now); docker pull -q "$IMAGE"; end=$(now)
printf '{"probe":"image-pull","variant":"%s","exit":0,"seconds":%.1f,"skippedJobs":0}\n' \
  "$IMAGE" "$(echo "$end - $start" | bc)" >> results/act.jsonl

MAP=(-P "ubuntu-24.04=$IMAGE" --pull=false)
TOKEN=(-s "GITHUB_TOKEN=$GITHUB_TOKEN")

run postgres-localhost mapped "${MAP[@]}"
ps() { echo "after $1:"; docker ps -a --format '{{.Names}} | {{.Status}} | {{.Ports}}'; }
ps postgres-localhost/mapped >> results/docker-ps.txt
run postgres-label mapped "${MAP[@]}"
ps postgres-label/mapped >> results/docker-ps.txt
run artifacts no-server "${MAP[@]}"
run artifacts artifact-server "${MAP[@]}" --artifact-server-path "$PWD/results/act-artifacts"
run artifacts-v4 artifact-server "${MAP[@]}" --artifact-server-path "$PWD/results/act-artifacts"
run cache mapped "${MAP[@]}" --json
# No -s: act fills GITHUB_TOKEN from `gh auth token`, which here reads the runner's own token.
run token gh-fallback "${MAP[@]}"
run token with-token "${MAP[@]}" "${TOKEN[@]}"
# No token anywhere: no -s, no GITHUB_TOKEN or GH_TOKEN for gh to find.
GITHUB_TOKEN= GH_TOKEN= run token no-token "${MAP[@]}"
run fixture committed-only "${MAP[@]}"
mkdir -p fixtures && echo '{"notes":["one","two"]}' > fixtures/local-seed.json
run fixture untracked-file "${MAP[@]}"
rm -rf fixtures
run timeout mapped "${MAP[@]}"
run tools mapped "${MAP[@]}"
# A second run of the service job, once every image and action is cached.
ps tools/mapped >> results/docker-ps.txt
run postgres-localhost warm "${MAP[@]}"
ps postgres-localhost/warm >> results/docker-ps.txt
# #endregion
exit 0
