import type { NewsStory } from '../lib/newsStories'
import { StoryRow } from './NewsStoryRow'
import { Section } from './ui/Section'

const SHOWN = 5

/**
 * News stories that name the place an official report is filed under, for an
 * event or fire page. Matched by place name alone, so the hint says a story
 * may be about something else there.
 */
export function StoriesNamingPlace({ stories, place, now, onOpenHref }: { stories: NewsStory[]; place: string; now: number; onOpenHref: (hash: string) => void }) {
  if (!stories.length) return null
  const more = stories.length - SHOWN
  return (
    <Section title="In the news" hint={`Stories whose headline or summary names ${place}. They may not be about this report.`}>
      <ul className="divide-y divide-kumo-line overflow-hidden rounded-lg ring ring-kumo-line">
        {stories.slice(0, SHOWN).map((s) => (
          <li key={s.id}>
            <StoryRow story={s} now={now} onOpen={(id) => onOpenHref(`news/${encodeURIComponent(id)}`)} />
          </li>
        ))}
      </ul>
      {more > 0 && (
        <button type="button" className="mt-2 text-sm text-kumo-link underline" onClick={() => onOpenHref('news')}>
          {more} more in News
        </button>
      )}
    </Section>
  )
}
