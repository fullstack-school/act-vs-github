import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The recorded compare run: every claim the article makes, checked against what the run wrote.
const dir = 'results/2026-12-20';
const summary = JSON.parse(readFileSync(`${dir}/summary.json`, 'utf8'));
const gh = (probe: string) => summary.github[probe].conclusion;
const act = (probe: string, variant: string) =>
  summary.act.find(
    (r: { probe: string; variant: string }) => r.probe === probe && r.variant === variant,
  ).outcome;
const log = (name: string) => readFileSync(`${dir}/act-logs/${name}.log`, 'utf8');

test('permissions: contents read stops the status write on GitHub, not under act', () => {
  assert.equal(gh('token'), 'failure');
  assert.equal(act('token', 'gh-fallback'), 'pass');
  assert.equal(act('token', 'with-token'), 'pass');
  assert.equal(act('token', 'no-token'), 'fail');
  assert.match(log('token--gh-fallback'), /\| 201/);
});

test('an untracked fixture passes under act and fails on GitHub', () => {
  assert.equal(gh('fixture'), 'failure');
  assert.equal(act('fixture', 'committed-only'), 'fail');
  assert.equal(act('fixture', 'untracked-file'), 'pass');
});

test('timeout-minutes cancels the job on GitHub and is ignored under act', () => {
  assert.equal(gh('timeout'), 'cancelled');
  assert.equal(act('timeout', 'mapped'), 'pass');
});

test('act skips an unmapped ubuntu-24.04 job and exits 0', () => {
  const run = summary.act.find((r: { variant: string }) => r.variant === 'medium-defaults');
  assert.equal(run.exit, 0);
  assert.equal(run.outcome, 'skipped');
  assert.match(log('postgres-localhost--medium-defaults'), /Skipping unsupported platform/);
});

test('upload-artifact v7 fails under act even with the artifact server; v4 passes', () => {
  assert.equal(gh('artifacts'), 'success');
  assert.equal(act('artifacts', 'no-server'), 'fail');
  assert.equal(act('artifacts', 'artifact-server'), 'fail');
  assert.match(log('artifacts--artifact-server'), /unknown field \\"mime_type\\"/);
  assert.equal(act('artifacts-v4', 'artifact-server'), 'pass');
});

test('the act image lacks psql, gh and aws', () => {
  assert.equal(gh('tools'), 'success');
  assert.equal(act('tools', 'mapped'), 'fail');
  assert.match(log('tools--mapped'), /missing: psql gh aws/);
});

test('a Postgres service on localhost passes on both; the service label fails on both', () => {
  assert.equal(gh('postgres-localhost'), 'success');
  assert.equal(act('postgres-localhost', 'mapped'), 'pass');
  assert.equal(gh('postgres-label'), 'failure');
  assert.equal(act('postgres-label', 'mapped'), 'fail');
});

test('a failed act job leaves its service holding the port, and the next run cannot start', () => {
  assert.match(readFileSync(`${dir}/docker-ps.txt`, 'utf8'), /postgres-label.*0\.0\.0\.0:5432/);
  assert.equal(act('postgres-localhost', 'warm'), 'fail');
  assert.match(log('postgres-localhost--warm'), /port is already allocated/);
});
