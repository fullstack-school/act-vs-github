// node scripts/report.ts <results dir>: prints the compare table and writes <dir>/summary.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { actOutcome, type GithubJob, githubByProbe, parseJsonl, table } from './lib.ts';

const dir = process.argv[2] ?? 'results';
const jobs = JSON.parse(readFileSync(join(dir, 'github-jobs.json'), 'utf8')).jobs as GithubJob[];
const act = parseJsonl(readFileSync(join(dir, 'act.jsonl'), 'utf8'));
const github = githubByProbe(jobs);
let run = {};
try {
  run = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8'));
} catch {}

console.log(table(github, act));
writeFileSync(
  join(dir, 'summary.json'),
  `${JSON.stringify(
    {
      run,
      github: Object.fromEntries(github),
      act: act.map((r) => ({ ...r, outcome: r.probe === 'image-pull' ? 'pull' : actOutcome(r) })),
    },
    null,
    2,
  )}\n`,
);
