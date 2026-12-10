import { describe, expect, it } from 'vitest'
import type { TimetableIndex } from '../api/timetables'
import type { TransitLine } from '../api/types'
import { findLine, lineMatcher, lineRoute, lineSlug, lineTitle, lineWatchKey, timetableCodes } from './transitLines'

// A small line: own trains CABR (Caboolture → Brisbane) and BRCA, plus two through
// routes from beyond Caboolture: NABR (stops everywhere) and GYBR (express past Morayfield).
const routes = ['CABR', 'BRCA', 'NABR', 'GYBR']
const at = (...codes: string[]) => codes.map((c) => routes.indexOf(c).toString(36)).join('.')
const index = {
  regions: {
    SEQ: {
      start: '2026-10-01',
      days: 60,
      routes,
      finals: ['place_romsta', 'place_cabstn', 'place_romsta', 'place_romsta'],
      stops: {
        place_nambou: at('NABR', 'GYBR'),
        place_cabstn: at('CABR', 'BRCA', 'NABR', 'GYBR'),
        place_morsta: at('CABR', 'BRCA', 'NABR'),
        place_romsta: at('CABR', 'BRCA', 'NABR', 'GYBR'),
      },
    },
  },
} as unknown as TimetableIndex

describe('timetableCodes', () => {
  it("adds through trains that stop at every one of the line's stations, as Translink's timetables do", () => {
    expect(timetableCodes(['CABR', 'BRCA'], index, 'train')).toEqual(['CABR', 'BRCA', 'NABR'])
  })

  it('leaves buses and other modes as they are', () => {
    expect(timetableCodes(['402'], index, 'bus')).toEqual(['402'])
  })
})

// Translink's bus status feed titles routes 141 and 142 alike; its route data calls 142 "City Bullet".
const bus = (route: string, name = 'Browns Plains - City Rocket'): TransitLine => ({
  mode: 'bus',
  name,
  status: 'Major',
  link: `https://jp.translink.com.au/plan-your-journey/timetables/bus/T/${route}`,
  region: 'SEQ',
})
const train: TransitLine = {
  mode: 'train',
  name: 'T1 Caboolture',
  status: 'Normal',
  link: 'https://jp.translink.com.au/plan-your-journey/timetables/train/T/t1-caboolture',
  region: 'SEQ',
}

describe('lines Translink names alike', () => {
  it("reads a bus line's route number from its timetable link, and none for other modes", () => {
    expect(lineRoute(bus('142'))).toBe('142')
    expect(lineRoute(train)).toBeNull()
  })

  it('leads a bus line with its route number, as Translink does', () => {
    expect(lineTitle(bus('142'))).toBe('142 Browns Plains - City Rocket')
    expect(lineTitle(train)).toBe('T1 Caboolture')
  })

  it('gives each route its own address, and opens the one an address names', () => {
    const lines = [bus('141'), bus('142')]
    expect(lineSlug(bus('142'))).toBe('bus/Browns%20Plains%20-%20City%20Rocket@142')
    expect(findLine(lines, 'bus', 'Browns Plains - City Rocket', '142')).toBe(lines[1])
    // An address from before routes were added opens the first line of that name.
    expect(findLine(lines, 'bus', 'Browns Plains - City Rocket')).toBe(lines[0])
    expect(findLine(lines, 'bus', 'Nowhere')).toBeNull()
  })

  it("matches a bus line to its own route only, even where the names differ", () => {
    const m142 = lineMatcher(bus('142'))!
    expect(m142('142')).toBe(true)
    expect(m142('141')).toBe(false)
    const m211 = lineMatcher(bus('211', 'Cannon Hill - City Rocket'))!
    expect(m211('211')).toBe(true)
    expect(m211('228')).toBe(false)
  })

  it('watches a bus line by its route number', () => {
    expect(lineWatchKey(bus('142'))).toBe('142')
    expect(lineWatchKey(train)).toBe('T1 Caboolture')
  })
})
