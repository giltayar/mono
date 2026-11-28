import assert from 'node:assert/strict'
import type {Sql} from 'postgres'
import {createStudent} from '@giltayar/carmbo-pages-student/students'
import {createProduct} from '@giltayar/carmbo-pages-sale/products'
import {createSalesEvent} from '@giltayar/carmbo-pages-sale/sales-events'
import {createSale} from '@giltayar/carmbo-pages-sale/sales'
import type {DemoData} from './demo-data.ts'

export type DemoSeedIds = {
  students: number[]
  products: number[]
  salesEvents: number[]
  sales: number[]
}

function reference(ids: number[], placeholder: number): number {
  const id = ids[placeholder - 1]
  if (id === undefined) throw new Error(`Missing demo reference ${placeholder}`)
  return id
}

export function demoSeedCounts(ids: DemoSeedIds): Record<keyof DemoSeedIds, number> {
  return {
    students: ids.students.length,
    products: ids.products.length,
    salesEvents: ids.salesEvents.length,
    sales: ids.sales.length,
  }
}

export async function seedDemoData(
  data: DemoData,
  sql: Sql,
  ids: DemoSeedIds,
  log: (message: string) => void,
): Promise<void> {
  const reason = `demo-seed:${data.batchId}`
  function progress(entity: keyof DemoSeedIds): void {
    const created = ids[entity].length
    if (created % 250 === 0 || created === data[entity].length) {
      log(`${entity}: ${created}/${data[entity].length}`)
    }
  }
  for (const student of data.students) {
    ids.students.push(
      await createStudent(student, reason, undefined, undefined, data.createdAt, sql),
    )
    progress('students')
  }
  for (const product of data.products) {
    ids.products.push(await createProduct(product, reason, data.createdAt, sql))
    progress('products')
  }
  for (const event of data.salesEvents) {
    ids.salesEvents.push(
      await createSalesEvent(
        {
          ...event,
          productsForSale: event.productsForSale.map((id) => reference(ids.products, id)),
        },
        reason,
        data.createdAt,
        sql,
      ),
    )
    progress('salesEvents')
  }
  for (const {record, timestamp} of data.sales) {
    ids.sales.push(
      await createSale(
        {
          ...record,
          studentNumber: reference(ids.students, record.studentNumber),
          salesEventNumber: reference(ids.salesEvents, record.salesEventNumber),
          products: record.products.map((product) => ({
            ...product,
            productNumber: reference(ids.products, product.productNumber),
          })),
        },
        reason,
        timestamp,
        sql,
      ),
    )
    progress('sales')
  }
  await verifyDemoSeed(data, ids, sql)
}

async function verifyDemoSeed(data: DemoData, ids: DemoSeedIds, sql: Sql): Promise<void> {
  const reason = `demo-seed:${data.batchId}`
  for (const [entity, table, number, search] of [
    ['students', 'student', 'student_number', 'student_search'],
    ['products', 'product', 'product_number', 'product_search'],
    ['salesEvents', 'sales_event', 'sales_event_number', 'sales_event_search'],
    ['sales', 'sale', 'sale_number', 'sale_data_search'],
  ] as const) {
    const result = await sql<{count: number}[]>`
      SELECT count(*)::integer AS count
      FROM ${sql(table)} entity
      JOIN ${sql(`${table}_history`)} history ON history.id = entity.last_history_id
      JOIN ${sql(search)} search ON search.data_id = history.data_id
      WHERE entity.${sql(number)} IN ${sql(ids[entity])}
        AND history.operation = 'create' AND history.operation_reason = ${reason}
    `
    assert.equal(result[0].count, data[entity].length, `Persisted ${entity} count/history/search`)
  }
  const events = await sql<{salesEventNumber: number; products: number[]}[]>`
    SELECT e.sales_event_number, array_agg(p.product_number ORDER BY p.item_order) AS products
    FROM sales_event e
    JOIN sales_event_product_for_sale p ON p.data_id = e.last_data_id
    WHERE e.sales_event_number IN ${sql(ids.salesEvents)}
    GROUP BY e.sales_event_number
  `
  const eventProducts = new Map(events.map((event) => [event.salesEventNumber, event.products]))
  data.salesEvents.forEach((event, index) => {
    assert.deepEqual(
      eventProducts.get(ids.salesEvents[index]),
      event.productsForSale.map((id) => reference(ids.products, id)),
      'Persisted event product references',
    )
  })
  const sales = await sql<
    {
      saleNumber: number
      studentNumber: number
      salesEventNumber: number
      timestamp: Date
      revenue: number
      isActive: boolean
      isConnected: boolean
      products: {productNumber: number; quantity: number; unitPrice: number}[]
    }[]
  >`
    SELECT s.sale_number, d.student_number, d.sales_event_number, d.timestamp,
      m.cardcom_sale_revenue::float8 AS revenue, a.is_active, c.is_connected,
      (
        SELECT json_agg(json_build_object(
          'productNumber', p.product_number, 'quantity', p.quantity,
          'unitPrice', p.unit_price::float8
        ) ORDER BY p.item_order)
        FROM sale_data_product p WHERE p.data_product_id = h.data_product_id
      ) AS products
    FROM sale s
    JOIN sale_history h ON h.id = s.last_history_id
    JOIN sale_data d ON d.data_id = h.data_id
    JOIN sale_data_cardcom_manual m ON m.data_manual_id = h.data_manual_id
    JOIN sale_data_active a ON a.data_active_id = h.data_active_id
    JOIN sale_data_connected c ON c.data_connected_id = h.data_connected_id
    WHERE s.sale_number IN ${sql(ids.sales)}
  `
  const salesById = new Map(sales.map((sale) => [sale.saleNumber, sale]))
  data.sales.forEach(({record, timestamp}, index) => {
    assert.deepEqual(
      salesById.get(ids.sales[index]),
      {
        saleNumber: ids.sales[index],
        studentNumber: reference(ids.students, record.studentNumber),
        salesEventNumber: reference(ids.salesEvents, record.salesEventNumber),
        timestamp,
        revenue: record.finalSaleRevenue,
        isActive: false,
        isConnected: false,
        products: record.products.map((product) => ({
          ...product,
          productNumber: reference(ids.products, product.productNumber),
        })),
      },
      'Persisted sale references, timestamp, revenue and manual status',
    )
  })
}
