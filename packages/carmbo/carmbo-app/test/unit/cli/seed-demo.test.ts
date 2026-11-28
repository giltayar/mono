import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {runDemoCli} from '../../../src/cli/seed-demo.ts'

const databaseUrl = 'postgres://demo:private-password@localhost:5432/carmbo_demo'
const smallCounts = ['--students', '2', '--products', '1', '--sales-events', '1', '--sales', '2']

test('preview shows Hebrew samples and redacted target without connecting', async () => {
  const logs: string[] = []
  await runDemoCli(['--database-url', databaseUrl, ...smallCounts], {
    environment: {},
    log: (message) => logs.push(message),
    connect: () => {
      throw new Error('Preview must not connect')
    },
  })
  const preview = JSON.parse(logs[0])
  assert.equal(preview.mode, 'preview')
  assert.equal(preview.target, 'localhost:5432/carmbo_demo')
  assert.deepEqual(preview.counts, {students: 2, products: 1, salesEvents: 1, sales: 2})
  assert.match(logs[1], /[\u05d0-\u05ea]/u)
  assert.ok(!logs.join('\n').includes('private-password'))
  assert.ok(!logs.join('\n').includes('postgres://'))
})

test('rejects missing connections, confirmation, invalid counts and non-PostgreSQL URLs', async () => {
  const dependencies = {
    environment: {DB_CONNECTION_STRING: databaseUrl},
    log: () => {},
    connect: () => {
      throw new Error('Invalid input must not connect')
    },
  }
  await assert.rejects(runDemoCli([], dependencies), /no app database fallback/)
  await assert.rejects(
    runDemoCli(['--database-url', databaseUrl, '--execute'], dependencies),
    /requires --confirm-target/,
  )
  await assert.rejects(
    runDemoCli(
      ['--database-url', databaseUrl, '--execute', '--confirm-target', 'production/db'],
      dependencies,
    ),
    /requires --confirm-target/,
  )
  for (const count of ['0', '-1', '1.5', 'NaN']) {
    await assert.rejects(
      runDemoCli(['--database-url', databaseUrl, '--students', count], dependencies),
    )
  }
  await assert.rejects(
    runDemoCli(['--database-url', 'https://localhost/demo'], dependencies),
    /PostgreSQL URL/,
  )
})

test('passes the original connection URL and its parameters to the driver', async () => {
  const connectionString = `${databaseUrl}?sslmode=require&channel_binding=require`
  let received: string | undefined
  await assert.rejects(
    runDemoCli(
      [
        '--database-url',
        connectionString,
        ...smallCounts,
        '--execute',
        '--confirm-target',
        'localhost:5432/carmbo_demo',
      ],
      {
        environment: {},
        log: () => {},
        connect: (url) => {
          received = url
          throw new Error('Driver reached without opening a connection')
        },
      },
    ),
    /Driver reached/,
  )
  assert.equal(received, connectionString)
})

test('dedicated environment connection works and actual CLI errors exit nonzero without secrets', async () => {
  const logs: string[] = []
  await runDemoCli(smallCounts, {
    environment: {DEMO_DB_CONNECTION_STRING: databaseUrl},
    log: (message) => logs.push(message),
  })
  assert.equal(JSON.parse(logs[0]).mode, 'preview')
  const child = spawnSync(
    process.execPath,
    ['src/cli/seed-demo.ts', '--database-url', databaseUrl, '--execute'],
    {cwd: new URL('../../../', import.meta.url), encoding: 'utf8'},
  )
  assert.equal(child.status, 1)
  assert.match(child.stderr, /requires --confirm-target/)
  assert.ok(!child.stderr.includes('private-password'))
})
