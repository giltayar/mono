import {test, expect} from '@playwright/test'
import {mock} from 'node:test'
import postgres, {type Sql} from 'postgres'
import {createStudent} from '@giltayar/carmbo-pages-student/students'
import {runDemoCli} from '../../../src/cli/seed-demo.ts'
import {setup} from '../common/setup.ts'

const {sql} = setup(import.meta.url, {
  withSmooveIntegration: false,
  withRavmesserIntegration: false,
  withAcademyIntegration: false,
})

function connectionArgs(): string[] {
  const options = sql().options
  const target = `${options.host[0]}:${options.port[0]}/${options.database}`
  return [
    '--database-url',
    `postgres://user:password@${target}?application_name=carmbo-demo-seed`,
    '--execute',
    '--confirm-target',
    target,
  ]
}

test('bulk seeding persists exact defaults, preserves existing data and supports additive reruns', async () => {
  test.setTimeout(180_000)
  const studentNumber = await createStudent(
    {names: [{firstName: 'תמר', lastName: 'גפן'}], emails: ['existing@example.com']},
    'existing demo data',
    undefined,
    undefined,
    new Date(),
    sql(),
  )
  const logs: string[] = []
  const first = await runDemoCli(connectionArgs(), {log: (message) => logs.push(message)})
  expect(first?.students).toHaveLength(2000)
  expect(first?.products).toHaveLength(100)
  expect(first?.salesEvents).toHaveLength(30)
  expect(first?.sales).toHaveLength(1000)
  expect(JSON.parse(logs.at(-1)!)).toMatchObject({
    mode: 'complete',
    verified: {students: 2000, products: 100, salesEvents: 30, sales: 1000},
  })

  const second = await runDemoCli(
    [
      ...connectionArgs(),
      '--students',
      '4',
      '--products',
      '2',
      '--sales-events',
      '1',
      '--sales',
      '3',
    ],
    {log: () => {}},
  )
  expect(second?.students.every((id) => !first?.students.includes(id))).toBe(true)
  const counts = await sql()<{students: number; products: number; events: number; sales: number}[]>`
    SELECT
      (SELECT count(*)::integer FROM student) AS students,
      (SELECT count(*)::integer FROM product) AS products,
      (SELECT count(*)::integer FROM sales_event) AS events,
      (SELECT count(*)::integer FROM sale) AS sales
  `
  expect(counts[0]).toEqual({students: 2005, products: 102, events: 31, sales: 1003})
  const existing = await sql()<{email: string; reason: string}[]>`
    SELECT e.email, h.operation_reason AS reason
    FROM student s JOIN student_email e ON e.data_id = s.last_data_id
    JOIN student_history h ON h.id = s.last_history_id
    WHERE s.student_number = ${studentNumber}
  `
  expect(existing).toEqual([{email: 'existing@example.com', reason: 'existing demo data'}])
  const providerMappings = await sql()<{count: number}[]>`
    SELECT (
      (SELECT count(*) FROM student_integration_smoove) +
      (SELECT count(*) FROM student_integration_ravmesser)
    )::integer AS count
  `
  expect(providerMappings[0].count).toBe(0)
})

test('partial model failures report committed counts and close the connection', async () => {
  let connection: Sql | undefined
  let end: ReturnType<typeof mock.method> | undefined
  let calls = 0
  try {
    await expect(
      runDemoCli(
        [
          ...connectionArgs(),
          '--students',
          '2',
          '--products',
          '1',
          '--sales-events',
          '1',
          '--sales',
          '1',
        ],
        {
          log: () => {},
          connect: (url) => {
            const db = postgres(url, {transform: {...postgres.camel}, max: 1})
            connection = db
            const begin = db.begin.bind(db)
            mock.method(db, 'begin', (...args: Parameters<typeof db.begin>) => {
              if (++calls === 2) throw new Error('Injected model failure')
              return begin(...args)
            })
            end = mock.method(db, 'end')
            return db
          },
        },
      ),
    ).rejects.toThrow(
      'committed {"students":1,"products":0,"salesEvents":0,"sales":0}. Injected model failure',
    )
    expect(end?.mock.callCount()).toBe(1)
    const students = await sql()<{count: number}[]>`SELECT count(*)::integer AS count FROM student`
    expect(students[0].count).toBe(1)
  } finally {
    mock.restoreAll()
    await connection?.end()
  }
})
