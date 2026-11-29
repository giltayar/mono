import {test, expect, type Page} from '@playwright/test'
import {setup} from '../common/setup.ts'
import {createUpdateSalesEventPageModel} from '../../page-model/sales-events/update-sales-event-page.model.ts'
import {createSalesEvent} from '../../../src/domain/sales-event/model/model.ts'
import {createProduct} from '../../../src/domain/product/model.ts'
import {createJobPageModel} from '../../page-model/jobs/job-page.model.ts'

// Define test contacts for import testing
const testContacts = {
  100: {
    id: 100,
    email: 'alice@example.com',
    firstName: 'Alice',
    lastName: 'Smith',
    telephone: '1234567890',
    lists: [2], // Smoove List ID 1
    signupDate: new Date(),
  },
  101: {
    id: 101,
    email: 'bob@example.com',
    firstName: 'Bob',
    lastName: 'Jones',
    telephone: '0987654321',
    lists: [2],
    signupDate: new Date(),
  },
}

const {url, sql} = setup(import.meta.url, {smooveContacts: testContacts})

async function importList(page: Page): Promise<void> {
  await page.goto(new URL('/sales-events/1', url()).href)
  const updateModel = createUpdateSalesEventPageModel(page)
  await updateModel.smooveInformation().importFromSmooveButton().locator.click()
  await expect(updateModel.importSmooveDialog().dialog().locator).toBeVisible()
  await updateModel.importSmooveDialog().smooveListInput().locator.fill('2')
  await updateModel.importSmooveDialog().startImportButton().locator.click()
  const results = updateModel.importSmooveDialog().resultsContainer().locator
  await expect(results).toContainText('Import Job Submitted')
  await results.locator('a').click()
  const jobPageModel = createJobPageModel(page)
  await page.waitForURL(jobPageModel.urlRegex)
  await expect(async () => {
    await page.reload()
    const rows = jobPageModel.subjobsList().rows()
    await expect(rows.locator).toHaveCount(2)
    await expect(rows.row(0).statusCell().locator).toHaveText('✔')
    await expect(rows.row(1).statusCell().locator).toHaveText('✔')
  }).toPass()
}

test.beforeEach(async () => {
  // Create a product
  await createProduct(
    {
      name: 'Test Product',
      productType: 'bundle',
    },
    undefined,
    new Date(),
    sql(),
  )

  // Create a sales event
  await createSalesEvent(
    {
      name: 'Test Sales Event',
      landingPageUrl: 'https://example.com/test',
      productsForSale: [1],
    },
    undefined,
    new Date(),
    sql(),
  )
})

test('import from Smoove list creates a job that imports contacts as sales', async ({page}) => {
  await page.goto(new URL('/sales-events/1', url()).href)

  const updateModel = createUpdateSalesEventPageModel(page)
  const jobPageModel = createJobPageModel(page)

  // Click the Import from Smoove button
  await updateModel.smooveInformation().importFromSmooveButton().locator.click()

  // Wait for dialog to open
  await expect(updateModel.importSmooveDialog().dialog().locator).toBeVisible()

  // Select a Smoove list - fill and then blur to trigger change event
  const smooveListInput = updateModel.importSmooveDialog().smooveListInput().locator
  await smooveListInput.fill('2')

  // Start the import
  await updateModel.importSmooveDialog().startImportButton().locator.click()

  // Wait for results to show the job was submitted
  const results = updateModel.importSmooveDialog().resultsContainer().locator
  await expect(results).toContainText('Import Job Submitted')
  await expect(results).toContainText('Track import job')

  // Navigate to the job page via the link
  await results.locator('a').click()
  await page.waitForURL(jobPageModel.urlRegex)

  // Reload the job page and verify subjobs completed
  await expect(async () => {
    await page.reload()
    const subjobRows = jobPageModel.subjobsList().rows()
    await expect(subjobRows.locator).toHaveCount(2)

    await expect(subjobRows.row(0).statusCell().locator).toHaveText('✔')
    await expect(subjobRows.row(1).statusCell().locator).toHaveText('✔')
  }).toPass()

  // Verify sales were created - check the database
  const sales = await sql()`SELECT * FROM sale ORDER BY sale_number`
  expect(sales.length).toBe(2)

  // Check students were created
  const students = await sql()`SELECT se.email FROM student s
    JOIN student_email se ON se.data_id = s.last_data_id
    ORDER BY s.student_number`
  expect(students.length).toBe(2)
  expect(students.map((s) => s.email)).toContain('alice@example.com')
  expect(students.map((s) => s.email)).toContain('bob@example.com')
})

test('import is idempotent - skips contacts with existing sales', async ({page}) => {
  await page.goto(new URL('/sales-events/1', url()).href)

  const updateModel = createUpdateSalesEventPageModel(page)
  const jobPageModel = createJobPageModel(page)

  // First import
  await updateModel.smooveInformation().importFromSmooveButton().locator.click()
  await expect(updateModel.importSmooveDialog().dialog().locator).toBeVisible()
  const smooveListInput = updateModel.importSmooveDialog().smooveListInput().locator
  await smooveListInput.fill('2: Smoove List ID 1')
  await smooveListInput.dispatchEvent('change')
  await updateModel.importSmooveDialog().startImportButton().locator.click()

  // Wait for job submission
  const results = updateModel.importSmooveDialog().resultsContainer().locator
  await expect(results).toContainText('Import Job Submitted', {timeout: 15000})

  // Verify first import created 2 sales
  await expect(async () => {
    const sales = await sql()`SELECT * FROM sale ORDER BY sale_number`
    expect(sales.length).toBe(2)
  }).toPass()

  // Navigate away and back to get a fresh page
  await page.goto(new URL('/sales-events/1', url()).href)

  // Second import - should skip all contacts
  await updateModel.smooveInformation().importFromSmooveButton().locator.click()
  await expect(updateModel.importSmooveDialog().dialog().locator).toBeVisible()
  const smooveListInput2 = updateModel.importSmooveDialog().smooveListInput().locator
  await smooveListInput2.fill('2: Smoove List ID 1')
  await smooveListInput2.dispatchEvent('change')
  await updateModel.importSmooveDialog().startImportButton().locator.click()

  // Wait for job submission
  const results2 = updateModel.importSmooveDialog().resultsContainer().locator
  await expect(results2).toContainText('Import Job Submitted', {timeout: 15000})

  // Navigate to the job page
  await results2.locator('a').click()
  await page.waitForURL(jobPageModel.urlRegex)

  // Verify subjobs completed (showing skipped descriptions)
  await expect(async () => {
    await page.reload()
    const subjobRows = jobPageModel.subjobsList().rows()
    await expect(subjobRows.locator).toHaveCount(2)
    await expect(subjobRows.row(0).statusCell().locator).toHaveText('✔')
    await expect(subjobRows.row(1).statusCell().locator).toHaveText('✔')
  }).toPass()

  // Verify only 2 sales exist (not 4)
  const sales = await sql()`SELECT * FROM sale ORDER BY sale_number`
  expect(sales.length).toBe(2)
})

for (const missingNameRow of [false, true]) {
  test(`reimport repairs ${missingNameRow ? 'missing' : 'empty'} names without replacing student details or history`, async ({
    page,
  }) => {
    await importList(page)
    const [alice] = await sql()`SELECT s.* FROM student s
      JOIN student_email se ON se.data_id = s.last_data_id
      WHERE se.email = 'alice@example.com'`
    const [bob] = await sql()`SELECT s.* FROM student s
      JOIN student_email se ON se.data_id = s.last_data_id
      WHERE se.email = 'bob@example.com'`
    if (missingNameRow) {
      await sql()`DELETE FROM student_name WHERE data_id = ${alice.lastDataId}`
    } else {
      await sql()`UPDATE student_name SET first_name = ' ', last_name = ''
        WHERE data_id = ${alice.lastDataId} AND item_order = 0`
    }
    await sql()`UPDATE student_search SET searchable_text = 'alice@example.com keep-this'
      WHERE data_id = ${alice.lastDataId}`
    await sql()`UPDATE student_name SET first_name = 'Existing', last_name = ''
      WHERE data_id = ${bob.lastDataId} AND item_order = 0`
    const history = await sql()`SELECT * FROM student_history
      WHERE student_number = ${alice.studentNumber} ORDER BY timestamp`
    const emails = await sql()`SELECT * FROM student_email WHERE data_id = ${alice.lastDataId}`
    const phones = await sql()`SELECT * FROM student_phone WHERE data_id = ${alice.lastDataId}`

    await importList(page)

    const names = await sql()`SELECT first_name, last_name FROM student_name
      WHERE data_id = ${alice.lastDataId} AND item_order = 0`
    expect([...names]).toEqual([{firstName: 'Alice', lastName: 'Smith'}])
    const bobNames = await sql()`SELECT first_name, last_name FROM student_name
      WHERE data_id = ${bob.lastDataId} AND item_order = 0`
    expect([...bobNames]).toEqual([{firstName: 'Existing', lastName: ''}])
    const [repairedAlice] = await sql()`SELECT * FROM student
      WHERE student_number = ${alice.studentNumber}`
    expect(repairedAlice).toEqual(alice)
    expect(
      await sql()`SELECT * FROM student_history
      WHERE student_number = ${alice.studentNumber} ORDER BY timestamp`,
    ).toEqual(history)
    expect(await sql()`SELECT * FROM student_email WHERE data_id = ${alice.lastDataId}`).toEqual(
      emails,
    )
    expect(await sql()`SELECT * FROM student_phone WHERE data_id = ${alice.lastDataId}`).toEqual(
      phones,
    )
    const [search] = await sql()`SELECT searchable_text FROM student_search
      WHERE data_id = ${alice.lastDataId}`
    expect(search.searchableText).toBe('alice@example.com keep-this Alice Smith')
    expect(await sql()`SELECT student_number FROM student`).toHaveLength(2)
    expect(await sql()`SELECT sale_number FROM sale`).toHaveLength(2)

    await importList(page)

    const [repeatedSearch] = await sql()`SELECT searchable_text FROM student_search
      WHERE data_id = ${alice.lastDataId}`
    expect(repeatedSearch).toEqual(search)
  })
}

test('cancel button closes the dialog without importing', async ({page}) => {
  await page.goto(new URL('/sales-events/1', url()).href)

  const updateModel = createUpdateSalesEventPageModel(page)

  // Click the Import from Smoove button
  await updateModel.smooveInformation().importFromSmooveButton().locator.click()

  // Wait for dialog to open
  await expect(updateModel.importSmooveDialog().dialog().locator).toBeVisible()

  // Click cancel
  await updateModel.importSmooveDialog().cancelButton().locator.click()

  // Verify dialog is closed
  await expect(updateModel.importSmooveDialog().dialog().locator).not.toBeVisible()

  // Verify no sales were created
  const sales = await sql()`SELECT * FROM sale ORDER BY sale_number`
  expect(sales.length).toBe(0)
})
