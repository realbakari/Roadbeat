import { useMemo } from 'react'
import { Badge, Button, Text } from '@cloudflare/kumo'
import { ArrowLeftIcon, FlameIcon } from '@phosphor-icons/react'
import { FIRE_BADGE, FIRE_COLOR, fireKindLabel, type FireWarning } from '../api/bushfires'
import { ExternalLink } from './ui/Links'
import { Header } from './PlaceParts'
import { ReportChange } from './ReportChange'
import { ShareButton } from './ui/ShareButton'
import { fireShareText } from '../lib/shareText'
import { PublishedText, TextPart } from './PublishedText'
import { brisbaneDayDateTime as when } from '../lib/aest'
import { RelativeTime } from './ui/RelativeTime'
import { StoriesNamingPlace } from './StoriesNamingPlace'
import { storiesNamingFire } from '../lib/newsOfficial'
import type { NewsStory } from '../lib/newsStories'

/** QFD's own pages for current warnings and incidents. */
const QFD_WARNINGS = 'https://www.fire.qld.gov.au/Current-Incidents'

/** A bushfire warning or incident exactly as the Queensland Fire Department publishes it. */
export function FireDetail({
  fire,
  now,
  onBack,
  stories,
  onOpenHref,
}: {
  fire: FireWarning
  now: number
  onBack: () => void
  /** The News tab's stories, for those that name a place this warning names. */
  stories: NewsStory[]
  onOpenHref: (hash: string) => void
}) {
  const inNews = useMemo(() => storiesNamingFire(fire, stories), [fire, stories])
  const color = FIRE_COLOR[fire.level]
  const warning = fire.level !== 'Information'
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-kumo-line px-2 py-2">
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon />} onClick={onBack}>
          All events
        </Button>
        <ShareButton title={fire.area ?? fire.title} text={fireShareText(fire)} url={location.href} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-6 px-4 pt-4 pb-8">
          <Header
            icon={FlameIcon}
            color={color}
            title={fire.area ?? fire.title}
            badges={
              <>
                <Badge variant="secondary" className={FIRE_BADGE[fire.level]}>
                  {warning ? fire.levelText : fireKindLabel(fire)}
                </Badge>
                {fire.status && <Badge variant="outline">{fire.status}</Badge>}
                {warning && <Badge variant="outline">{fireKindLabel(fire)}</Badge>}
              </>
            }
          />

          {fire.callToAction && warning && (
            <div className="flex overflow-hidden rounded-lg ring ring-kumo-line">
              <span className="w-1 shrink-0" style={{ backgroundColor: color }} aria-hidden />
              <div className="grid gap-1 px-3 py-2.5">
                <Text bold>{fire.callToAction}</Text>
                {fire.header && <PublishedText text={fire.header} />}
              </div>
            </div>
          )}
          {!warning && fire.text && <PublishedText text={fire.text} />}

          <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-1.5 text-sm">
            {fire.location && (
              <>
                <dt className="text-kumo-subtle">Location</dt>
                <dd>{fire.location}</dd>
              </>
            )}
            {fire.issued && (
              <>
                <dt className="text-kumo-subtle">Issued</dt>
                <dd>
                  {when.format(fire.issued)} AEST <span className="text-kumo-subtle">· <RelativeTime at={fire.issued} now={now} inline /></span>
                </dd>
              </>
            )}
            {fire.published && (
              <>
                <dt className="text-kumo-subtle">Last published</dt>
                <dd>{when.format(fire.published)}</dd>
              </>
            )}
            {fire.expires && (
              <>
                <dt className="text-kumo-subtle">Expires</dt>
                <dd>{when.format(fire.expires)}</dd>
              </>
            )}
          </dl>

          {warning && (
            <>
              <TextPart title="Impacts">{fire.impacts}</TextPart>
              <TextPart title="What you should do">{fire.shouldDo}</TextPart>
              <TextPart title="Leaving safely">{fire.leaveSafely}</TextPart>
              <TextPart title="More information">{fire.further}</TextPart>
            </>
          )}

          <StoriesNamingPlace stories={inNews} place={fire.area ?? fire.location ?? fire.title} now={now} onOpenHref={onOpenHref} />

          <ReportChange about="fire" />

          <div className="grid gap-1">
            <ExternalLink href={QFD_WARNINGS}>Current incidents on the Queensland Fire Department site</ExternalLink>
            <Text size="xs" variant="secondary">
              Source: Queensland Fire Department, data.qld.gov.au (CC BY 4.0). If you are in danger, call Triple Zero (000).
            </Text>
          </div>
        </div>
      </div>
    </div>
  )
}
