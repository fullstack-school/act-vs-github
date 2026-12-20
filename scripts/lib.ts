// Merges one compare run: GitHub's jobs (from the API) and act's runs (from act-leg.sh) into one row per probe.

export type GithubJob = { name: string; conclusion: string | null; started_at: string; completed_at: string | null };
export type ActRun = { probe: string; variant: string; exit: number; seconds: number; skippedJobs: number };
export type GithubResult = { conclusion: string; seconds: number; jobs: string[] };

// #region github
// A probe's jobs show up as "gh-<probe> / <job>". The probe failed if any of its jobs did not succeed.
export function githubByProbe(jobs: GithubJob[]): Map<string, GithubResult> {
  const out = new Map<string, GithubResult>();
  for (const job of jobs) {
    const m = /^gh-([a-z0-9-]+) \/ (.+)$/.exec(job.name);
    if (!m || !job.completed_at) continue;
    const [, probe, name] = m;
    const prev = out.get(probe);
    const start = Date.parse(job.started_at);
    const end = Date.parse(job.completed_at);
    const conclusion = job.conclusion ?? 'unknown';
    if (!prev) {
      out.set(probe, { conclusion, seconds: (end - start) / 1000, jobs: [`${name}: ${conclusion}`] });
      continue;
    }
    prev.jobs.push(`${name}: ${conclusion}`);
    if (prev.conclusion === 'success') prev.conclusion = conclusion;
    // jobs in one probe run one after another (needs:), so add their times
    prev.seconds += (end - start) / 1000;
  }
  return out;
}
// #endregion

// What act's run means: a run where act skipped every job exits 0 but tested nothing.
export function actOutcome(run: ActRun): 'pass' | 'fail' | 'skipped' {
  if (run.skippedJobs > 0 && run.exit === 0) return 'skipped';
  return run.exit === 0 ? 'pass' : 'fail';
}

export function parseJsonl(text: string): ActRun[] {
  return text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as ActRun);
}

export function table(github: Map<string, GithubResult>, act: ActRun[]): string {
  const rows = ['| Probe | GitHub | s | act variant | act | s |', '|---|---|---|---|---|---|'];
  for (const run of act) {
    const gh = github.get(run.probe);
    rows.push(
      `| ${run.probe} | ${gh ? gh.conclusion : '-'} | ${gh ? gh.seconds.toFixed(0) : '-'} | ${run.variant} | ${run.probe === 'image-pull' ? 'pull' : actOutcome(run)} | ${run.seconds.toFixed(1)} |`,
    );
  }
  return rows.join('\n');
}
