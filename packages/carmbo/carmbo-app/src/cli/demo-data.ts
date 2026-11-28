import Chance from 'chance'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import type {NewStudent} from '@giltayar/carmbo-pages-student/students'
import {NewProductSchema, type NewProduct} from '@giltayar/carmbo-pages-sale/products'
import {NewSalesEventSchema, type NewSalesEvent} from '@giltayar/carmbo-pages-sale/sales-events'
import {NewSaleSchema, type NewSale} from '@giltayar/carmbo-pages-sale/sales'
import {normalizePhoneNumber} from '@giltayar/carmbo-commons/commons/normalize-input'

export const DemoCountsSchema = z.object({
  students: z.number().int().positive().default(2000),
  products: z.number().int().positive().default(100),
  salesEvents: z.number().int().positive().default(30),
  sales: z.number().int().positive().default(1000),
})
export type DemoCounts = z.infer<typeof DemoCountsSchema>
export type DemoEvent = Omit<NewSalesEvent, 'fromDate' | 'toDate' | 'productsForSale'> & {
  fromDate: Date
  toDate: Date
  productsForSale: number[]
}
export type DemoSale = NewSale & {
  studentNumber: number
  salesEventNumber: number
  products: {productNumber: number; quantity: number; unitPrice: number}[]
  finalSaleRevenue: number
}
export type DemoData = {
  batchId: string
  createdAt: Date
  students: NewStudent[]
  products: NewProduct[]
  salesEvents: DemoEvent[]
  sales: {record: DemoSale; timestamp: Date}[]
}

const firstNames = [
  ['נועה', 'noa'],
  ['יעל', 'yael'],
  ['תמר', 'tamar'],
  ['מיכל', 'michal'],
  ['שירה', 'shira'],
  ['רוני', 'roni'],
  ['דנה', 'dana'],
  ['אורית', 'orit'],
  ['ענת', 'anat'],
  ['איילת', 'ayelet'],
  ['ליאת', 'liat'],
  ['נטע', 'neta'],
  ['הילה', 'hila'],
  ['עדי', 'adi'],
  ['קרן', 'keren'],
  ['שרון', 'sharon'],
  ['לירון', 'liron'],
  ['רחל', 'rachel'],
  ['שרה', 'sara'],
  ['אפרת', 'efrat'],
  ['יובל', 'yuval'],
  ['מאיה', 'maya'],
  ['אור', 'or'],
  ['איתי', 'itai'],
  ['יונתן', 'yonatan'],
  ['דניאל', 'daniel'],
  ['אורי', 'uri'],
  ['אייל', 'eyal'],
  ['עומר', 'omer'],
  ['אלון', 'alon'],
  ['נדב', 'nadav'],
  ['אביב', 'aviv'],
  ['עמית', 'amit'],
  ['דורון', 'doron'],
  ['גיא', 'guy'],
  ['רועי', 'roy'],
  ['אסף', 'asaf'],
  ['רן', 'ran'],
  ['ניר', 'nir'],
  ['אדם', 'adam'],
]
const lastNames = [
  'כהן',
  'לוי',
  'מזרחי',
  'פרץ',
  'ביטון',
  'דוד',
  'אברהם',
  'פרידמן',
  'מלכה',
  'אזולאי',
  'כץ',
  'יוסף',
  'אוחיון',
  'גבאי',
  'דהן',
  'אלון',
  'ברק',
  'שחר',
  'גולן',
  'טל',
  'רוזן',
  'שפירא',
  'רבין',
  'בן דוד',
  'בן חיים',
  'בן עמי',
  'אדלר',
  'רוט',
  'וייס',
  'קליין',
  'שטרן',
  'אבן',
  'אורן',
  'ארז',
  'נבון',
  'שקד',
  'כרמי',
  'עמית',
  'סגל',
  'רז',
  'גפן',
  'לביא',
  'הררי',
  'פלד',
  'צור',
  'סלע',
  'שגב',
  'דקל',
  'רוזנברג',
  'אלקיים',
]
const topics = [
  'תקשורת מקרבת',
  'ביטחון עצמי',
  'ניהול זמן',
  'חשיבה חיובית',
  'שינוי הרגלים',
  'חיבור לעצמי',
  'הצבת גבולות',
  'הקשבה עמוקה',
  'מערכות יחסים',
  'יצירתיות בחיי היום יום',
  'התמודדות עם לחץ',
  'איזון בין בית לעבודה',
  'תכנון מטרות',
  'קבלת החלטות',
  'חוסן אישי',
  'מנהיגות אישית',
  'התחלות חדשות',
  'הכרת תודה',
  'צמיחה אישית',
  'שחרור מחשבות מעכבות',
  'בניית שגרה מיטיבה',
  'דיבור מול קהל',
  'עבודת צוות',
  'למידה מתמשכת',
  'מציאת השראה',
]
const formats = [
  {type: 'recorded', title: 'קורס מוקלט'},
  {type: 'challenge', title: 'אתגר מעשי'},
  {type: 'club', title: 'מועדון למידה'},
  {type: 'bundle', title: 'חבילת העמקה'},
] as const
const campaigns = [
  'פותחים דף חדש',
  'זמן לצמוח',
  'לומדים ביחד',
  'מתנה לעצמי',
  'יוצאים לדרך',
  'מגלים אפשרויות',
  'בוחרים להתחדש',
  'צעד קטן לשינוי',
  'מקום להשראה',
  'חוזרים לעצמנו',
]
const seasons = ['מפגש אביב', 'מפגש קיץ', 'מפגש סתיו', 'מפגש חורף']
const cities = ['תל אביב', 'ירושלים', 'חיפה', 'באר שבע', 'רמת גן', 'הרצליה', 'רחובות', 'מודיעין']
const streets = ['הזית', 'הגפן', 'הדקל', 'הרימון', 'האלון', 'הנרקיס', 'הכלנית', 'השקד']
const day = 24 * 60 * 60 * 1000

export function generateDemoData(
  counts: DemoCounts,
  {
    batchId = randomUUID(),
    now = new Date(),
    usedPhones = [],
  }: {batchId?: string; now?: Date; usedPhones?: Iterable<string>} = {},
): DemoData {
  DemoCountsSchema.parse(counts)
  z.uuid().parse(batchId)
  z.date().parse(now)
  const chance = new Chance(batchId)
  const occupiedPhones = new Set(Array.from(usedPhones, normalizePhoneNumber))
  const phoneSpace = 20_000_000
  if (counts.students + occupiedPhones.size > phoneSpace) {
    throw new Error('Not enough unique demo phone numbers available')
  }
  let nextPhone = chance.integer({min: 0, max: phoneSpace - 1})
  function phone(): string {
    for (let attempt = 0; attempt < phoneSpace; attempt++) {
      const candidate = `${nextPhone < 10_000_000 ? '050' : '054'}${String(nextPhone % 10_000_000).padStart(7, '0')}`
      nextPhone = (nextPhone + 1) % phoneSpace
      if (!occupiedPhones.has(candidate)) {
        occupiedPhones.add(candidate)
        return candidate
      }
    }
    throw new Error('Demo phone number space exhausted')
  }

  const nameOffset = chance.integer({min: 0, max: firstNames.length * lastNames.length - 1})
  const students: NewStudent[] = Array.from({length: counts.students}, (_, index) => {
    const nameIndex = index + nameOffset
    const [firstName, latinName] = firstNames[nameIndex % firstNames.length]
    const lastName = lastNames[Math.floor(nameIndex / firstNames.length) % lastNames.length]
    return {
      names: [{firstName, lastName}],
      emails: [`${latinName}.${batchId}.${index + 1}@example.com`],
      phones: [phone()],
      birthday: new Date(
        Date.UTC(now.getUTCFullYear() - 25 - (index % 40), index % 12, 1 + (index % 28)),
      ),
      notes: chance.pickone([
        'מתעניינים בלמידה ובהתפתחות אישית',
        'מעדיפים ללמוד בשעות הערב',
        'שמחים להצטרף למפגשי הקהילה',
        'מחפשים כלים מעשיים לחיי היום יום',
      ]),
    }
  })
  const products = Array.from({length: counts.products}, (_, index) => {
    const format = formats[Math.floor(index / topics.length) % formats.length]
    return NewProductSchema.parse({
      name: `${format.title}: ${topics[index % topics.length]}`,
      productType: format.type,
      notes: 'תוכן לימודי לתרגול ולהעמקה בקצב אישי',
    })
  })
  const salesEvents: DemoEvent[] = Array.from({length: counts.salesEvents}, (_, index) => {
    const fromDate = new Date(now.getTime() - (counts.salesEvents - index) * 15 * day)
    const toDate = new Date(fromDate.getTime() + 10 * day)
    const productsForSale = Array.from(
      {length: Math.min(6, counts.products)},
      (_, offset) => ((index * 6 + offset) % counts.products) + 1,
    )
    // Give every product an event even when the requested event count is small.
    for (let product = index + 1; product <= counts.products; product += counts.salesEvents) {
      if (!productsForSale.includes(product)) productsForSale.push(product)
    }
    return {
      ...NewSalesEventSchema.parse({
        name: `${campaigns[index % campaigns.length]} - ${seasons[Math.floor(index / campaigns.length) % seasons.length]}`,
        fromDate,
        toDate,
        landingPageUrl: `https://example.com/campaign/${batchId}/${index + 1}`,
        productsForSale: productsForSale.map(String),
        notes: 'הזדמנות להצטרף למסע למידה משותף',
      }),
      fromDate,
      toDate,
      productsForSale,
    }
  })
  const pricesInCents = products.map(() =>
    chance.pickone([9900, 14900, 24900, 34900, 49900, 79900]),
  )
  const sales = Array.from({length: counts.sales}, (_, index) => {
    const salesEventNumber = (index % counts.salesEvents) + 1
    const event = salesEvents[salesEventNumber - 1]
    const offered = event.productsForSale
    const productOffset = Math.floor(index / counts.salesEvents) % offered.length
    const numberOfProducts = index % 4 === 0 ? Math.min(2, offered.length) : 1
    const products = Array.from({length: numberOfProducts}, (_, offset) => {
      const productNumber = offered[(productOffset + offset) % offered.length]
      return {
        productNumber,
        quantity: index % 9 === 0 ? 2 : 1,
        unitPrice: pricesInCents[productNumber - 1] / 100,
      }
    })
    const studentNumber =
      (index % Math.min(counts.students, Math.max(1, Math.floor(counts.sales * 0.8)))) + 1
    const revenueInCents = products.reduce(
      (sum, product) => sum + product.quantity * pricesInCents[product.productNumber - 1],
      0,
    )
    const finalSaleRevenue = revenueInCents / 100
    const timestamp = new Date(event.fromDate.getTime() + chance.integer({min: 0, max: 10 * day}))
    const parsed = NewSaleSchema.parse({
      studentNumber: String(studentNumber),
      salesEventNumber: String(salesEventNumber),
      products,
      finalSaleRevenue,
      notes: 'רכישה במסגרת מסע הלמידה האישי',
      transactionDescription: 'תשלום חד פעמי עבור תוכן לימודי',
      hasDeliveryAddress: index % 10 === 0 ? 'true' : 'false',
      deliveryAddress:
        index % 10 === 0
          ? {
              city: chance.pickone(cities),
              street: chance.pickone(streets),
              streetNumber: String(chance.integer({min: 1, max: 80})),
              entrance: chance.pickone(['א', 'ב']),
              floor: String(chance.integer({min: 0, max: 8})),
              apartmentNumber: String(chance.integer({min: 1, max: 30})),
              contactPhone: students[studentNumber - 1].phones?.[0],
              notesToDeliveryPerson: 'נא לתאם הגעה מראש',
            }
          : undefined,
    })
    return {
      record: {...parsed, studentNumber, salesEventNumber, products, finalSaleRevenue},
      timestamp,
    }
  })
  return {
    batchId,
    createdAt: new Date(salesEvents[0].fromDate.getTime() - day),
    students,
    products,
    salesEvents,
    sales,
  }
}
