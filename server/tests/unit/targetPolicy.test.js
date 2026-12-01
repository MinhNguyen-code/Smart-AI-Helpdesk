import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertTarget,
  assertIdentity,
  resolveDatabaseEnvironment,
  targets,
} from '../../src/db/targetPolicy.js';
import { createDatabaseConfig, validateDatabaseConfig } from '../../../knexfile.js';

test('Reject legacy schemas, root, cross-environment and wrong purposes', () => {
  for (const database of [
    'smart_it_helpdesk_dev',
    'smart_it_helpdesk_test',
    'smart_it_helpdesk_new_test',
    'smart_it_helpdesk_prod',
  ]) {
    assert.throws(() => assertTarget('development', 'runtime', { database, user: 'sih_new_app' }));
  }
  assert.throws(() =>
    assertTarget('development', 'runtime', { database: targets.development.schema, user: 'root' })
  );
  assert.throws(() =>
    assertTarget('development', 'unknown', { database: targets.development.schema, user: 'sih_new_app' })
  );
  assert.throws(() =>
    assertTarget('production', 'runtime', {
      database: targets.development.schema,
      user: targets.production.runtime,
    })
  );
});

test('Accept only matching isolated schema, purpose, authenticated account and host across development, test, and production', () => {
  for (const [environment, target] of Object.entries(targets)) {
    for (const purpose of ['runtime', 'migration']) {
      assert.doesNotThrow(() =>
        assertTarget(environment, purpose, { database: target.schema, user: target[purpose] })
      );
      assert.doesNotThrow(() =>
        assertIdentity(environment, purpose, {
          selected_database: target.schema,
          matched_account: `${target[purpose]}@127.0.0.1`,
        })
      );
      assert.throws(() =>
        assertIdentity(environment, purpose, {
          selected_database: target.schema,
          matched_account: `${target[purpose]}@%`,
        })
      );
    }
  }
});

test('resolveDatabaseEnvironment and createDatabaseConfig support isolated production target', () => {
  assert.equal(resolveDatabaseEnvironment('test'), 'test');
  assert.equal(resolveDatabaseEnvironment('production'), 'production');
  assert.equal(resolveDatabaseEnvironment('development'), 'development');
  assert.equal(resolveDatabaseEnvironment(''), 'development');

  const prodConfig = createDatabaseConfig('production', 'runtime');
  assert.equal(prodConfig.connection.database, 'smart_it_helpdesk_prod');
  prodConfig.connection.user = targets.production.runtime;
  assert.doesNotThrow(() => validateDatabaseConfig('production', 'runtime', prodConfig));
});
