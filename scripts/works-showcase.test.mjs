import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createWorkPayload,
  mapPublicProjects,
  updateWorkPayload,
  WorkInputError,
} from '../functions/_lib/catalog.js'

const baseWork = {
  title: 'VIKKA Circular Marketplace',
  summary: 'A marketplace web app.',
  description: 'First paragraph.\n\nSecond paragraph.',
  tags: ['Marketplace', 'Web app'],
  highlights: ['List items in seconds', 'Buyer-seller chat'],
  year: '2026',
  url: 'https://vikka.pages.dev/',
  cover_image_url: null,
  link_label: '',
  status_badge: 'live',
  whatsapp_message: '',
  work_type: 'software',
  category: 'business',
  showcase_category: 'websites',
  gradient: 'from-emerald-700 to-teal-500',
  sort_order: 0,
  is_published: true,
}

test('createWorkPayload keeps every rich field', () => {
  const payload = createWorkPayload({ ...baseWork })
  assert.equal(payload.title, baseWork.title)
  assert.equal(payload.description, baseWork.description)
  assert.deepEqual(payload.tags, baseWork.tags)
  assert.deepEqual(payload.highlights, baseWork.highlights)
  assert.equal(payload.url, 'https://vikka.pages.dev/')
  assert.equal(payload.cover_image_url, null)
  assert.equal(payload.work_type, 'software')
  assert.equal(payload.category, 'business')
  assert.equal(payload.showcase_category, 'websites')
  assert.equal(payload.status_badge, 'live')
  assert.equal(payload.is_published, true)
})

test('createWorkPayload requires a title', () => {
  assert.throws(() => createWorkPayload({ title: '  ' }), WorkInputError)
  assert.throws(() => createWorkPayload({}), WorkInputError)
})

test('createWorkPayload only accepts http(s) site and cover URLs', () => {
  assert.throws(() => createWorkPayload({ title: 'X', url: 'javascript:alert(1)' }), WorkInputError)
  assert.throws(() => createWorkPayload({ title: 'X', url: 'ftp://example.com' }), WorkInputError)
  assert.throws(() => createWorkPayload({ title: 'X', cover_image_url: 'not a url' }), WorkInputError)
  const cleared = createWorkPayload({ title: 'X', url: '', cover_image_url: '' })
  assert.equal(cleared.url, null)
  assert.equal(cleared.cover_image_url, null)
})

test('category and showcase category are limited by work type', () => {
  assert.throws(
    () => createWorkPayload({ title: 'X', work_type: 'software', category: 'hardware' }),
    WorkInputError,
  )
  assert.throws(
    () => createWorkPayload({ title: 'X', work_type: 'repair', showcase_category: 'websites' }),
    WorkInputError,
  )
  const repair = createWorkPayload({
    title: 'SSD Upgrade', work_type: 'repair', category: 'upgrades', showcase_category: 'repairs',
  })
  assert.equal(repair.category, 'upgrades')
  assert.equal(repair.showcase_category, 'repairs')
})

test('updateWorkPayload patches only changed columns and clears emptied fields', () => {
  const existing = { ...baseWork }
  const patch = updateWorkPayload(
    { ...baseWork, url: '', link_label: 'See the live shop', description: 'Edited case study.' },
    existing,
  )
  assert.equal(patch.url, null)
  assert.equal(patch.link_label, 'See the live shop')
  assert.equal(patch.description, 'Edited case study.')
  assert.equal(patch.title, undefined)
  assert.equal(patch.tags, undefined)
})

test('updateWorkPayload works against an older row without the rich columns', () => {
  const legacy = { title: 'Old work', summary: '', tags: [], year: '2024', url: null, gradient: 'from-emerald-700 to-teal-500', sort_order: 0, is_published: true }
  const patch = updateWorkPayload({ title: 'Old work', description: 'Now documented.' }, legacy)
  assert.equal(patch.description, 'Now documented.')
  assert.equal(patch.work_type, 'software')
  assert.equal(patch.category, 'business')
  assert.equal(patch.showcase_category, 'websites')
})

test('mapPublicProjects defaults richer fields for older rows', () => {
  const [project] = mapPublicProjects([
    { id: '1', title: 'Legacy', summary: 's', tags: ['a'], year: '2024', url: null, gradient: 'g', sort_order: 1 },
  ])
  assert.equal(project.workType, 'software')
  assert.equal(project.description, '')
  assert.equal(project.coverImage, null)
  assert.equal(project.linkLabel, '')
  assert.deepEqual(project.highlights, [])
  assert.equal(project.whatsappMessage, '')
})

test('mapPublicProjects carries saved rich fields', () => {
  const [project] = mapPublicProjects([
    {
      id: '2', title: 'VIKKA', summary: 's', tags: [], year: '2026', url: 'https://vikka.pages.dev/',
      gradient: 'g', sort_order: 0, work_type: 'software', category: 'business', showcase_category: 'websites',
      description: 'Case study.', cover_image_url: 'https://example.com/cover.png', link_label: 'Open VIKKA',
      status_badge: 'demo', highlights: ['One'], whatsapp_message: 'Custom hi',
    },
  ])
  assert.equal(project.coverImage, 'https://example.com/cover.png')
  assert.equal(project.linkLabel, 'Open VIKKA')
  assert.equal(project.statusBadge, 'demo')
  assert.deepEqual(project.highlights, ['One'])
  assert.equal(project.whatsappMessage, 'Custom hi')
})
