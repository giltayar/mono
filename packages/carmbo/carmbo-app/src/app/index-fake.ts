import {makeApp} from './carmbo-app.ts'
import {createFakeAcademyIntegrationService} from '@giltayar/carmel-tools-academy-integration/testkit'
import {createFakeWhatsAppIntegrationService} from '@giltayar/carmel-tools-whatsapp-integration/testkit'
import {createFakeSmooveIntegrationService} from '@giltayar/carmel-tools-smoove-integration/testkit'
import {createFakeRavmesserIntegrationService} from '@giltayar/carmel-tools-ravmesser-integration/testkit'
import {createFakeCardcomIntegrationService} from '@giltayar/carmel-tools-cardcom-integration/testkit'
import {prepareDatabase} from './prepare-database.ts'
import {range, when} from '@giltayar/functional-commons'
import {initializeAppI18next} from './i18next.ts'
import {createFakeSkoolIntegrationService} from '@giltayar/carmel-tools-skool-integration/testkit'
import {createFakeEmailService} from '@giltayar/carmbo-pages-email/testkit/email-service'
import {randomBytes} from 'node:crypto'
import {z} from 'zod'

const withCommunities = z.stringbool().default(false).parse(process.env.WITH_COMMUNITIES)

const fakeCardcomIntegrationService = createFakeCardcomIntegrationService({accounts: {}})

const {app, sql} = await makeApp({
  db: {
    connectionString: process.env.DB_CONNECTION_STRING,
    database: 'carmbo',
    host: 'localhost',
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 5432,
    username: 'user',
    password: 'password',
    backupFile: process.env.DB_BACKUP_FILE,
  },
  services: {
    academyIntegration: when(process.env.ACADEMY_ACCOUNTS_APIKEYS, () =>
      createFakeAcademyIntegrationService({
        accounts: new Map([
          [
            'carmel',
            {
              courses: [
                {id: 1, name: 'Course 1'},
                {id: 33, name: 'Course 2'},
                {id: 777, name: 'Course 3'},
              ],
              enrolledContacts: new Map(),
            },
          ],
          [
            'inspiredlivingdaily',
            {
              courses: [
                {id: 100, name: 'ILD Course 1'},
                {id: 200, name: 'ILD Course 2'},
              ],
              enrolledContacts: new Map(),
            },
          ],
        ]),
      }),
    ),
    academyAccountSubdomains: process.env.ACADEMY_ACCOUNTS_APIKEYS
      ? ['carmel', 'inspiredlivingdaily']
      : undefined,
    whatsappIntegration: createFakeWhatsAppIntegrationService({
      groups: {
        '1@g.us': {
          name: 'Test Group 1',
          recentSentMessages: [],
          participants: [],
        },
        '2@g.us': {
          name: 'Test Group 2',
          recentSentMessages: [],
          participants: [],
        },
        '3@g.us': {
          name: 'Test Group 3',
          recentSentMessages: [],
          participants: [],
        },
      },
    }),
    smooveIntegration: when(process.env.SMOOVE_API_KEY, () =>
      createFakeSmooveIntegrationService({
        lists: [
          {id: 2, name: 'Smoove List ID 1'},
          {id: 4, name: 'Smoove List Cancelling 2'},
          {id: 6, name: 'Smoove List Cancelled 3'},
          {id: 8, name: 'Smoove List Removed 4'},
          {id: 10, name: 'Smoove List ID A'},
          {id: 12, name: 'Smoove List Cancelling B'},
          {id: 14, name: 'Smoove List Cancelled C'},
          {id: 16, name: 'Smoove List Removed D'},
        ],
        contacts: {},
      }),
    ),
    ravmesserIntegration: createFakeRavmesserIntegrationService({
      lists: [
        {id: 100, name: 'Ravmesser All Lists', isAllLists: true},
        {id: 102, name: 'Ravmesser List ID 1'},
        {id: 104, name: 'Ravmesser List Cancelled 2'},
        {id: 106, name: 'Ravmesser List Removed 3'},
        {id: 110, name: 'Ravmesser List ID A'},
        {id: 112, name: 'Ravmesser List Cancelled B'},
        {id: 114, name: 'Ravmesser List Removed C'},
      ],
      contacts: {},
    }),
    cardcomIntegration: fakeCardcomIntegrationService,
    skoolIntegration: createFakeSkoolIntegrationService(),
    nowService: () => new Date(),
  },
  firebase: undefined,
  apiSecret: undefined,
  appBaseUrl: 'http://localhost:3000',
  uiConfiguration: process.env.UI_CONFIGURATION || 'carmel',
  // Emails are accepted by the fake and never sent; no delivery callbacks arrive.
  communities: withCommunities
    ? {
        emailService: createFakeEmailService({nowService: () => new Date()}),
        webhookSigningSecret: `whsec_${randomBytes(32).toString('base64')}`,
        emailFrom: 'Carmbo <fake@example.com>',
        emailLanguage: process.env.LANGUAGE === 'he' ? 'he' : 'en',
      }
    : undefined,
})

await prepareDatabase(sql)

await initializeAppI18next(process.env.LANGUAGE)

await app.listen({port: 3000, host: process.env.HOST || 'localhost'})

await createTestData()

const countCardcomSalesResult = await sql<{count: string}[]>`
  SELECT
  count(*) as count
FROM sale_data_cardcom
`

for (const _ of range(0, parseInt(countCardcomSalesResult[0].count))) {
  await fakeCardcomIntegrationService.createTaxInvoiceDocument(
    {
      cardcomCustomerId: 12345,
      customerEmail: 'test-cardcom@example.com',
      customerName: 'Test CardcomCustomer',
      customerPhone: '0501234567',
      productsSold: [
        {productId: '1', productName: 'Product 1', unitPriceInCents: 10_000, quantity: 2},
      ],
      transactionDate: new Date(),
      transactionDescription: undefined,
      transactionRevenueInCents: 100,
    },
    {sendInvoiceByMail: false},
  )
}

async function createTestData() {
  // await fakeCardcomIntegrationService._test_simulateCardcomStandingOrder(
  //   1,
  //   {
  //     cardcomCustomerId: undefined,
  //     customerName: 'Gil Tayar',
  //     customerPhone: '0546344457',
  //     customerEmail: 'gil@tayar.org',
  //     productsSold: [
  //       {productId: '1', productName: 'Product 101', unitPriceInCents: 5000, quantity: 2},
  //     ],
  //     transactionDate: new Date(),
  //     transactionRevenueInCents: 10_000,
  //   },
  //   undefined,
  //   {secret: 'supersecret', baseUrl: 'http://localhost:3000'},
  //   {cardcomInvoiceNumberToSend: (Math.random() * 1_000_000) | 0},
  // )
}
