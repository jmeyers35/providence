import test from 'node:test'
import assert from 'node:assert/strict'
import { glossary } from '../public/glossary.js'

test('Lorebook links preserve the prose and identify names in their historical context', () => {
  const lookup = glossary({
    year: 64,
    towns: [{ id: 0, name: 'Tern', realm: 0, pop: 500 }],
    realms: [
      {
        id: 0,
        name: 'Doran',
        capital: 0,
        ruler: 'Fenn',
        dynasty: 'Mist',
        leader: 7,
        accession: 36,
        lineage: [{ ruler: 'Fenn', dynasty: 'Moss', accession: 0 }],
      },
    ],
    people: {
      7: { id: 7, name: 'Fenn', house: 'Mist', realm: 0 },
      8: { id: 8, name: 'Tari', house: 'Bell', realm: 0, trait: 'Scholar' },
    },
    gods: [{ id: 0, name: 'Ione', domain: 'Wisdom', favorite: 0 }],
    oracle: { departed: [{ id: 83, god: 0, name: 'Eira', domain: 'Harvest', year: 42, died: 42 }] },
  })
  const cases = [
    ['Fenn ruled.', [10], [['Fenn', 'realm=0']]],
    ['Fenn ruled.', [50], [['Fenn', 'person=7']]],
    ['Fenn ruled.', [10, 50], []],
    ['Fenn of House Tern ruled.', [50], []],
    ['Fenn of House Moss ruled.', [10, 50], [['Fenn of House Moss', 'realm=0']]],
    [
      'Tari left Tern’s gates for Ternhill.',
      [50],
      [
        ['Tari', 'person=8'],
        ['Tern', 'town=0'],
      ],
    ],
    [
      "Ione took Eira's seat.",
      [43],
      [
        ['Ione', 'god=0'],
        ['Eira', 'event=83&at=42'],
      ],
    ],
  ]
  for (const [text, years, links] of cases) {
    const parts = lookup(text, years)
    assert.equal(parts.map(({ part }) => part).join(''), text)
    const actual = parts.filter(({ term }) => term).map(({ part, term }) => [part, term.target])
    assert.deepEqual(actual, links, text + ' in years ' + years.join(', '))
  }
})
