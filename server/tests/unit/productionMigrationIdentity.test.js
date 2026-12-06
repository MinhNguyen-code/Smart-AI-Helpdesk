import test from 'node:test';
import assert from 'node:assert/strict';
import { assertMigrationIdentity, targets } from '../../src/db/targetPolicy.js';

test('Migration identity accepts each known schema only with its exact migration account', () => {
  for (const [environment, target] of Object.entries(targets)) {
    assert.equal(assertMigrationIdentity({
      selected_database: target.schema,
      matched_account: `${target.migration}@127.0.0.1`,
    }), environment);
    for (const account of [`${target.runtime}@127.0.0.1`, `${target.migration}@localhost`, 'root@localhost']) {
      assert.throws(() => assertMigrationIdentity({
        selected_database: target.schema, matched_account: account,
      }), /DATABASE_IDENTITY_REJECTED/);
    }
  }
  assert.throws(() => assertMigrationIdentity({
    selected_database: 'unrelated_database', matched_account: 'sih_prod_migrate@127.0.0.1',
  }), /DATABASE_IDENTITY_REJECTED/);
  assert.throws(() => assertMigrationIdentity(undefined), /DATABASE_IDENTITY_REJECTED/);
});

for (const filename of [
  '20261116000004_unique_rule_keyword.js',
  '20261116000005_acknowledged_at.js',
  '20261116000006_email_outbox.js',
  '20261125000007_add_ticket_routing.js',
]) {
  test(`${filename} rejects a runtime account before querying or changing application tables`, async () => {
    const { up } = await import(`../../migrations/${filename}`);
    const fake = () => { throw new Error('APPLICATION_TABLE_ACCESSED'); };
    fake.raw = async () => [[{
      selected_database: targets.production.schema,
      matched_account: `${targets.production.runtime}@127.0.0.1`,
    }]];
    fake.schema = new Proxy({}, { get() { throw new Error('SCHEMA_ACCESSED'); } });
    await assert.rejects(up(fake), /DATABASE_IDENTITY_REJECTED/);
  });
}
