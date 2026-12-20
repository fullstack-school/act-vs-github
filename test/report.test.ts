import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actOutcome, githubByProbe } from '../scripts/lib.ts';

test('a probe with two jobs fails on GitHub when either job fails, and adds their times', () => {
  const g = githubByProbe([
    {
      name: 'gh-cache / save',
      conclusion: 'success',
      started_at: '2026-12-20T00:00:00Z',
      completed_at: '2026-12-20T00:00:05Z',
    },
    {
      name: 'gh-cache / restore',
      conclusion: 'failure',
      started_at: '2026-12-20T00:00:10Z',
      completed_at: '2026-12-20T00:00:13Z',
    },
    {
      name: 'act',
      conclusion: 'success',
      started_at: '2026-12-20T00:00:00Z',
      completed_at: '2026-12-20T00:05:00Z',
    },
  ]);
  assert.deepEqual(g.get('cache'), {
    conclusion: 'failure',
    seconds: 8,
    jobs: ['save: success', 'restore: failure'],
  });
  assert.equal(g.size, 1);
});

test('an act run that skipped its jobs and exited 0 counts as skipped, not passed', () => {
  assert.equal(
    actOutcome({ probe: 'p', variant: 'v', exit: 0, seconds: 1, skippedJobs: 1 }),
    'skipped',
  );
  assert.equal(
    actOutcome({ probe: 'p', variant: 'v', exit: 0, seconds: 1, skippedJobs: 0 }),
    'pass',
  );
  assert.equal(
    actOutcome({ probe: 'p', variant: 'v', exit: 1, seconds: 1, skippedJobs: 0 }),
    'fail',
  );
});
