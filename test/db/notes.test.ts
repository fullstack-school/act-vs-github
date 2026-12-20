import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { addNote, connect, migrate } from '../../src/db.ts';

const db = connect();
after(() => db.end());

test('writes and reads a note in the Postgres from DATABASE_URL', async () => {
  await migrate(db);
  const id = await addNote(db, 'from CI');
  const { rows } = await db.query('SELECT body FROM notes WHERE id = $1', [id]);
  assert.equal(rows[0].body, 'from CI');
});
