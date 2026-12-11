import { Banner, Button, InputGroup, Loader, Select, Tabs, Text } from '@cloudflare/kumo'
import { FunnelSimpleIcon, InfoIcon, MagnifyingGlassIcon, MapPinIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { useMemo, useState, type ReactNode } from 'react'
import type { NewsSnapshot } from '../api/newsTypes'
import { filterStories, storyRegions, DEFAULT_STORY_FILTER, type NewsStory, type StoryFilter } from '../lib/newsStories'
import { StoryRow } from './NewsStoryRow'
import { chipClass } from './chip'
import { RelativeTime } from './ui/RelativeTime'
import { LoadFailed, NoResults } from './ui/StateMessage'

interface Props {
  snapshot: NewsSnapshot | null
  error: string | null
  stories: NewsStory[]
  filter: StoryFilter
  onFilterChange: (f: StoryFilter) => void
  now: number
  onOpen: (id: string) => void
}

const KINDS: { value: StoryFilter['kind']; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'official', label: 'Official' },
  { value: 'news', label: 'News reports' },
]

/**
 * The News tab: Queensland headlines from news outlets and official sources in
 * the last 48 hours, newest first, with reports of one story grouped together.
 */
export function NewsPanel({ snapshot, error, stories, filter, onFilterChange, now, onOpen }: Props) {
  const regions = useMemo(() => storyRegions(stories), [stories])
  const outlets = useMemo(() => [...new Set(stories.flatMap((s) => s.publishers))].sort(), [stories])
  const shown = useMemo(() => filterStories(stories, filter, now), [stories, filter, now])
  const failed = snapshot?.sources.filter((s) => !s.ok) ?? []
  const set = <K extends keyof StoryFilter>(k: K, v: StoryFilter[K]) => onFilterChange({ ...filter, [k]: v })
  const filtered = filter.kind !== 'all' || filter.region !== 'all' || filter.outlet !== 'all' || filter.hours !== 48 || !!filter.query || !!filter.place || filter.live || filter.roads
  // Names a road, live blogs, the time window, the council area and the outlet fold behind the Filters button.
  const [moreOpen, setMoreOpen] = useState(false)
  // How many stories each source type would show, with the other filters as set.
  const kindCounts = useMemo(
    () => Object.fromEntries(KINDS.map((k) => [k.value, filterStories(stories, { ...filter, kind: k.value }, now).length])),
    [stories, filter, now],
  )
  // Every filter in use but the search and the source type, which show where they're set.
  const chosen: { key: string; label: string; mark?: ReactNode; remove: () => void }[] = [
    ...(filter.place ? [{ key: 'place', label: `Naming ${filter.place}`, mark: <MapPinIcon size={14} aria-hidden />, remove: () => set('place', null) }] : []),
    ...(filter.roads ? [{ key: 'roads', label: 'Names a road', remove: () => set('roads', false) }] : []),
    ...(filter.live ? [{ key: 'live', label: 'Live blogs', remove: () => set('live', false) }] : []),
    ...(filter.hours !== 48 ? [{ key: 'hours', label: `Last ${filter.hours} hours`, remove: () => set('hours', 48) }] : []),
    ...(filter.region !== 'all' ? [{ key: 'region', label: filter.region === 'unlocated' ? 'No council area' : filter.region, remove: () => set('region', 'all') }] : []),
    ...(filter.outlet !== 'all' ? [{ key: 'outlet', label: filter.outlet, remove: () => set('outlet', 'all') }] : []),
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-2.5 border-b border-kumo-line px-4 pt-3 pb-3">
        <div className="flex gap-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroup.Addon>
              <MagnifyingGlassIcon />
            </InputGroup.Addon>
            <InputGroup.Input aria-label="Search news" placeholder="Search headlines and places" value={filter.query} onChange={(e) => set('query', e.target.value)} />
            {filter.query && (
              <InputGroup.Button variant="ghost" shape="square" aria-label="Clear search" icon={<XIcon />} onClick={() => set('query', '')} />
            )}
          </InputGroup>
          <Button
            variant="secondary"
            className="shrink-0"
            icon={<FunnelSimpleIcon />}
            aria-expanded={moreOpen}
            aria-controls="news-more-filters"
            onClick={() => setMoreOpen((v) => !v)}
          >
            Filters{chosen.length > 0 && <span className="tabular-nums text-kumo-subtle">{chosen.length}</span>}
          </Button>
        </div>
        {/* The filters in use, each removable, while the full set is folded behind the Filters button. */}
        {chosen.length > 0 && !moreOpen && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filters in use">
            {chosen.map((c) => (
              <button key={c.key} type="button" onClick={c.remove} aria-label={`Remove filter: ${c.label}`} className={chipClass(false)}>
                {c.mark}
                {c.label}
                <XIcon size={12} weight="bold" className="text-kumo-subtle" aria-hidden />
              </button>
            ))}
            <Button size="xs" variant="ghost" onClick={() => onFilterChange({ ...DEFAULT_STORY_FILTER, kind: filter.kind, query: filter.query })}>
              Clear all
            </Button>
          </div>
        )}
        <div id="news-more-filters" className={`${moreOpen ? 'grid' : 'hidden'} gap-2.5`}>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={filter.roads}
              onClick={() => set('roads', !filter.roads)}
              className={chipClass(filter.roads)}
              title="Stories whose headline or summary names a road"
            >
              Names a road
            </button>
            <button type="button" aria-pressed={filter.live} onClick={() => set('live', !filter.live)} className={chipClass(filter.live)}>
              Live blogs only
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Select
              aria-label="Time window"
              size="sm"
              className="w-full"
              value={String(filter.hours)}
              onValueChange={(v) => set('hours', v === '6' ? 6 : v === '24' ? 24 : 48)}
              items={{ '6': 'Last 6 hours', '24': 'Last 24 hours', '48': 'Last 48 hours' }}
            />
            <Select
              aria-label="Council area"
              size="sm"
              className="w-full"
              value={filter.region}
              onValueChange={(v) => set('region', (v as string) ?? 'all')}
              items={{
                all: 'All areas',
                unlocated: 'No council area',
                ...Object.fromEntries(regions.map((r) => [r.lga, `${r.lga} (${r.count})`])),
              }}
            />
            <Select
              aria-label="Outlet"
              size="sm"
              className="w-full"
              value={filter.outlet}
              onValueChange={(v) => set('outlet', (v as string) ?? 'all')}
              items={{ all: 'All sources', ...Object.fromEntries(outlets.map((o) => [o, o])) }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kumo-line px-4 py-2">
        <Tabs
          size="sm"
          value={filter.kind}
          onValueChange={(v) => set('kind', v as StoryFilter['kind'])}
          tabs={KINDS.map((k) => ({
            value: k.value,
            label: <span>{k.label} <span className="text-kumo-subtle tabular-nums">{kindCounts[k.value]}</span></span>,
          }))}
        />
        {snapshot && (
          <span className="text-xs text-kumo-subtle">
            Feeds read <RelativeTime at={snapshot.fetchedAt} now={now} />
          </span>
        )}
        <span role="status" className="sr-only">
          {shown.length} {shown.length === 1 ? 'story' : 'stories'}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {(error || failed.length > 0) && (
          <div className="px-4 pt-3">
            <Banner
              variant="alert"
              size="sm"
              icon={<WarningCircleIcon weight="fill" />}
              description={
                error
                  ? `Couldn't load the news monitor: ${error}.${snapshot ? ' Showing the last reports received.' : ''}`
                  : `Not responding on the last read: ${failed.map((f) => f.publisher).join(', ')}. Their earlier reports are still listed.`
              }
            />
          </div>
        )}
        {!snapshot && !error ? (
          <div className="flex justify-center py-16">
            <Loader />
          </div>
        ) : !snapshot && error ? (
          <LoadFailed what="news" source="The news and notice feeds" cause={error} retriesItself />
        ) : shown.length === 0 && filtered ? (
          <NoResults what="stories" query={filter.query} onClear={() => onFilterChange(DEFAULT_STORY_FILTER)} hint="Search by headline or place, or widen the time and source filters." />
        ) : shown.length === 0 ? (
          <div className="px-4 py-4">
            <p className="m-0 font-semibold">No reports in the last 48 hours</p>
            <Text variant="secondary">None of the news and notice feeds Roadbeat reads has a Queensland report in that time.</Text>
          </div>
        ) : (
          <ul className="divide-y divide-kumo-line">
            {shown.map((s) => (
              <li key={s.id}>
                <StoryRow story={s} now={now} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
        <div className="px-4 py-4">
          <Banner
            variant="secondary"
            size="sm"
            icon={<InfoIcon weight="fill" />}
            description="Headlines and links only, from each publisher's feed. Reports aren't verified: Roadbeat groups headlines that share most of their words and pins a story only where it names a place in Queensland's official place names gazetteer. Open a report to read it at its source."
          />
        </div>
      </div>
    </div>
  )
}
