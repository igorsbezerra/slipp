import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, all, run } from '../../src/adapters/sqlite/database.ts';

test('opening a database from before paid_at adds the column and keeps the sales', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slipp-'));
  const url = `file:${path.join(dir, 'old.db')}`;
  try {
    const old = await openDatabase({ url });
    await run(old, 'ALTER TABLE sales DROP COLUMN paid_at');
    await run(old, "INSERT INTO customers (id, name) VALUES (1, 'Ana')");
    await run(old, `INSERT INTO sales (uuid, customer_id, customer_name, date, payment_method, subtotal_cents, total_cents)
      VALUES ('a', 1, 'Ana', '2026-12-01', 'PIX', 100, 100)`);
    old.close();

    for (let opening = 0; opening < 2; opening++) {
      const db = await openDatabase({ url });
      assert.deepEqual(await all(db, 'SELECT uuid, total_cents, paid_at FROM sales'),
        [{ uuid: 'a', total_cents: 100, paid_at: null }]);
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
