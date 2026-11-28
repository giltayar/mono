import assert from 'node:assert/strict'
import {test} from 'node:test'
import {z} from 'zod'
import {DemoCountsSchema, generateDemoData} from '../../../src/cli/demo-data.ts'
import {NewProductSchema} from '@giltayar/carmbo-pages-sale/products'
import {NewSalesEventSchema} from '@giltayar/carmbo-pages-sale/sales-events'
import {NewSaleSchema} from '@giltayar/carmbo-pages-sale/sales'

const now = new Date('2026-11-28T12:00:00Z')
const batchId = '65d6319a-9292-4a6a-8b1a-04083a3d1ab1'

test('default Hebrew dataset meets bulk counts with valid, diverse and consistent records', () => {
  const data = generateDemoData(DemoCountsSchema.parse({}), {now, batchId})
  assert.equal(data.students.length, 2000)
  assert.equal(data.products.length, 100)
  assert.equal(data.salesEvents.length, 30)
  assert.equal(data.sales.length, 1000)
  const emails = data.students.flatMap((student) => student.emails)
  const phones = data.students.flatMap((student) => student.phones ?? [])
  assert.equal(new Set(emails).size, 2000)
  assert.equal(new Set(phones).size, 2000)
  assert.equal(new Set(data.students.map((student) => JSON.stringify(student.names))).size, 2000)
  assert.equal(new Set(data.products.map((product) => product.name)).size, 100)
  assert.equal(new Set(data.salesEvents.map((event) => event.name)).size, 30)
  for (const student of data.students) {
    for (const name of student.names) {
      assert.match(name.firstName, /^[\u05d0-\u05ea ]+$/u)
      assert.match(name.lastName, /^[\u05d0-\u05ea ]+$/u)
    }
    student.emails.forEach((email) => {
      z.email().parse(email)
      assert.match(email, /^[a-z0-9.-]+@example\.com$/)
    })
    student.phones?.forEach((phone) => assert.match(phone, /^05[04]\d{7}$/))
    assert.ok(student.birthday && student.birthday < new Date('2008-11-28'))
  }
  for (const product of data.products) {
    assert.match(product.name, /[\u05d0-\u05ea]/u)
    NewProductSchema.parse(product)
    assert.equal(product.academyCourses, undefined)
    assert.equal(product.whatsappGroups, undefined)
    assert.equal(product.mailingListProvider, undefined)
  }
  for (const event of data.salesEvents) {
    NewSalesEventSchema.parse({...event, productsForSale: event.productsForSale.map(String)})
    assert.ok(event.fromDate < event.toDate)
    assert.ok(data.createdAt < event.fromDate)
    assert.equal(new Set(event.productsForSale).size, event.productsForSale.length)
    event.productsForSale.forEach((id) => assert.ok(data.products[id - 1]))
  }
  for (const {record, timestamp} of data.sales) {
    NewSaleSchema.parse({
      ...record,
      studentNumber: String(record.studentNumber),
      salesEventNumber: String(record.salesEventNumber),
      hasDeliveryAddress: String(record.hasDeliveryAddress),
    })
    const event = data.salesEvents[record.salesEventNumber - 1]
    assert.ok(data.students[record.studentNumber - 1])
    assert.ok(timestamp >= event.fromDate && timestamp <= event.toDate)
    assert.equal(
      Math.round(record.finalSaleRevenue * 100),
      record.products.reduce((sum, product) => {
        assert.ok(event.productsForSale.includes(product.productNumber))
        return sum + product.quantity * Math.round(product.unitPrice * 100)
      }, 0),
    )
    assert.ok(!record.isActive && !record.isConnected && !record.isStandingOrder)
    assert.equal(record.cardcomInvoiceNumber, undefined)
  }
  assert.equal(new Set(data.sales.map(({record}) => record.salesEventNumber)).size, 30)
  assert.equal(
    new Set(
      data.sales.flatMap(({record}) => record.products.map((product) => product.productNumber)),
    ).size,
    100,
  )
  assert.ok(data.sales.some(({record}) => record.products.length > 1))
  assert.ok(new Set(data.sales.map(({record}) => record.studentNumber)).size < data.sales.length)
  assert.ok(data.sales.some(({record}) => record.deliveryAddress))
})

test('avoids existing normalized phones and gives each batch distinct emails', () => {
  const counts = DemoCountsSchema.parse({students: 4, products: 1, salesEvents: 1, sales: 4})
  const first = generateDemoData(counts, {batchId, now})
  const existing = first.students.flatMap((student) => student.phones ?? [])
  const second = generateDemoData(counts, {
    batchId,
    now,
    usedPhones: existing.map((phone) => `+972${phone.slice(1)}`),
  })
  for (const phone of second.students.flatMap((student) => student.phones ?? [])) {
    assert.ok(!existing.includes(phone))
  }
  const nextBatch = generateDemoData(counts, {now})
  assert.notEqual(nextBatch.batchId, first.batchId)
  assert.ok(
    !nextBatch.students.some((student) => first.students[0].emails.includes(student.emails[0])),
  )
  assert.ok(second.sales.every(({record}) => record.products.length === 1))
})

test('all products have an event even with fewer events or products than the defaults', () => {
  const data = generateDemoData(
    DemoCountsSchema.parse({students: 1, products: 20, salesEvents: 2, sales: 100}),
    {batchId, now},
  )
  assert.equal(new Set(data.salesEvents.flatMap((event) => event.productsForSale)).size, 20)
  assert.equal(
    new Set(
      data.sales.flatMap(({record}) => record.products.map((product) => product.productNumber)),
    ).size,
    20,
  )
})
