import pg from 'pg';

// The smallest Postgres module worth testing in CI: one table, one insert, one read.
export function connect(url = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  return new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 5000 });
}

export async function migrate(db: pg.Pool): Promise<void> {
  await db.query('CREATE TABLE IF NOT EXISTS notes (id serial PRIMARY KEY, body text NOT NULL)');
}

export async function addNote(db: pg.Pool, body: string): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO notes (body) VALUES ($1) RETURNING id',
    [body],
  );
  return rows[0].id;
}
