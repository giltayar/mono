import {it} from 'node:test'
import assert from 'node:assert/strict'
import {createSmooveIntegrationService} from '../src/smoove-integration.ts'

it('fetchContactsOfList requests and returns names, including an empty last name', async (t) => {
  const apiContacts = [
    {
      id: 2,
      email: 'first@example.com',
      firstName: 'First',
      lastName: 'Last',
      phone: '1234',
      cellPhone: '5678',
      dateOfBirth: '2000-01-01T00:00:00Z',
      listAssociationTime: '2024-01-01T00:00:00Z',
      lists_Linked: [100],
    },
    {
      id: 1,
      email: 'second@example.com',
      firstName: 'Second',
      lastName: '',
      phone: '1234',
      cellPhone: '',
      dateOfBirth: '',
      listAssociationTime: '2024-02-01T00:00:00Z',
      lists_Linked: [100],
    },
  ]
  const pages: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input)
    assert.equal(url.pathname, '/v1/Lists/100/Contacts')
    const page = url.searchParams.get('page')!
    pages.push(page)
    const fields = new Set(url.searchParams.get('fields')?.split(','))
    const contacts = page === '1' ? apiContacts : []
    return Response.json(
      contacts.map((contact) =>
        Object.fromEntries(
          Object.entries(contact).filter(
            ([field]) => fields.has(field) || field === 'lists_Linked',
          ),
        ),
      ),
    )
  })

  const service = createSmooveIntegrationService({
    apiKey: 'test-key',
    apiUrl: 'https://smoove.example/v1/',
  })
  const contacts = await service.fetchContactsOfList(100)

  assert.deepEqual(contacts, [
    {
      id: 2,
      email: 'first@example.com',
      firstName: 'First',
      lastName: 'Last',
      telephone: '5678',
      signupDate: new Date('2024-01-01T00:00:00Z'),
      birthday: new Date('2000-01-01T00:00:00Z'),
      lists_Linked: [100],
    },
    {
      id: 1,
      email: 'second@example.com',
      firstName: 'Second',
      lastName: '',
      telephone: '1234',
      signupDate: new Date('2024-02-01T00:00:00Z'),
      birthday: undefined,
      lists_Linked: [100],
    },
  ])
  assert.deepEqual(pages, ['1', '2'])
})
