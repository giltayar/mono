import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import postgres, {type Sql} from 'postgres'
import yargs from 'yargs'
import {hideBin} from 'yargs/helpers'
import {DemoCountsSchema, generateDemoData} from './demo-data.ts'
import {demoSeedCounts, seedDemoData, type DemoSeedIds} from './demo-seed.ts'

function inspectConnectionTarget(connectionString: string): {database: string; target: string} {
  const url = new URL(connectionString)
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    url.hostname.includes(',') ||
    !url.username ||
    !url.pathname.slice(1) ||
    decodeURIComponent(url.pathname.slice(1)).includes('/') ||
    url.hash
  ) {
    throw new Error('Supply a PostgreSQL URL with an explicit host, user and database')
  }
  const database = decodeURIComponent(url.pathname.slice(1))
  return {
    database,
    target: `${url.hostname}:${url.port || '5432'}/${database}`,
  }
}

function connectDatabase(connectionString: string): Sql {
  return postgres(connectionString, {
    max: 1,
    connect_timeout: 10,
    transform: {...postgres.camel},
  })
}

export async function runDemoCli(
  args: string[],
  {
    environment = process.env,
    log = console.log,
    connect = connectDatabase,
  }: {
    environment?: Record<string, string | undefined>
    log?: (message: string) => void
    connect?: (connectionString: string) => Sql
  } = {},
): Promise<DemoSeedIds | undefined> {
  const options = yargs(args)
    .scriptName('seed:demo')
    .strict()
    .exitProcess(false)
    .option('database-url', {type: 'string', describe: 'Explicit demo PostgreSQL URL'})
    .option('execute', {type: 'boolean', default: false, describe: 'Write instead of previewing'})
    .option('confirm-target', {
      type: 'string',
      describe: 'Exact host:port/database shown in preview',
    })
    .option('students', {type: 'number', default: 2000})
    .option('products', {type: 'number', default: 100})
    .option('sales-events', {type: 'number', default: 30})
    .option('sales', {type: 'number', default: 1000})
    .help()
    .fail((message, error) => {
      throw new Error(message || error?.message || 'Invalid CLI arguments')
    })
    .parseSync()
  if (options.help) return undefined
  const counts = DemoCountsSchema.parse({
    students: options.students,
    products: options.products,
    salesEvents: options['sales-events'],
    sales: options.sales,
  })
  const connectionString = options['database-url'] || environment.DEMO_DB_CONNECTION_STRING
  if (!connectionString) {
    console.log('*****', process.env.DEMO_DB_CONNECTION_STRING)
    throw new Error('Supply --database-url or DEMO_DB_CONNECTION_STRING; no app database fallback')
  }
  const {target, database} = inspectConnectionTarget(connectionString)
  if (options.execute && options['confirm-target'] !== target) {
    throw new Error(`Execution requires --confirm-target '${target}'`)
  }
  const batchId = randomUUID()
  const now = new Date()
  log(JSON.stringify({mode: options.execute ? 'execute' : 'preview', target, batchId, counts}))
  if (!options.execute) {
    const data = generateDemoData(counts, {batchId, now})
    log(
      JSON.stringify({
        student: data.students[0],
        product: data.products[0],
        salesEvent: data.salesEvents[0],
        sale: data.sales[0],
      }),
    )
    log(
      'Preview only; no database connection or writes. Use --execute and --confirm-target to seed.',
    )
    return undefined
  }
  const ids: DemoSeedIds = {students: [], products: [], salesEvents: [], sales: []}
  const sql = connect(connectionString)
  try {
    try {
      const identity = await sql<{database: string}[]>`SELECT current_database() AS database`
      if (identity[0].database !== database) {
        throw new Error('Connected database does not match the confirmed target')
      }
      for (const table of [
        'student',
        'student_history',
        'student_data',
        'student_name',
        'student_email',
        'student_phone',
        'student_search',
        'product',
        'product_history',
        'product_data',
        'product_search',
        'sales_event',
        'sales_event_history',
        'sales_event_data',
        'sales_event_search',
        'sales_event_product_for_sale',
        'sale',
        'sale_history',
        'sale_data',
        'sale_data_product',
        'sale_data_search',
        'sale_data_cardcom_manual',
        'sale_data_active',
        'sale_data_connected',
        'sale_data_delivery',
      ]) {
        await sql`SELECT 1 FROM ${sql(table)} LIMIT 0`
      }
      const phones = await sql<{phone: string}[]>`SELECT DISTINCT phone FROM student_phone`
      const data = generateDemoData(counts, {
        batchId,
        now,
        usedPhones: phones.map((row) => row.phone),
      })
      await seedDemoData(data, sql, ids, log)
    } finally {
      await sql.end({timeout: 5})
    }
  } catch (error) {
    throw new Error(
      `Batch ${batchId} failed; committed ${JSON.stringify(demoSeedCounts(ids))}. ${error instanceof Error ? error.message : String(error)}`,
      {cause: error},
    )
  }
  log(JSON.stringify({mode: 'complete', batchId, verified: demoSeedCounts(ids)}))
  return ids
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await runDemoCli(hideBin(process.argv))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
