import { DashboardClient } from '@/app/dashboard/DashboardClient'
import { serverViewerClock } from '@/lib/viewerClock'

// Home with a made-up banner. ?tone=problem, ?long=1, ?link=0
export default async function HomeBannerHarness({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { tone, long, link } = await searchParams
  return (
    <DashboardClient
      user={{ user_id: 'made-up', username: 'danaw', full_name: 'Dana Whitlock', is_super_admin: false }}
      pools={[]} liveMatches={[]} upcomingMatches={[]} totalPools={0} totalPoints={0} bestRank={null}
      viewerClock={serverViewerClock(null)}
      banner={{
        id: 'made-up', tone: tone === 'problem' ? 'problem' : 'news', until: '2099-01-01T00:00:00Z', seen: true,
        title: long ? 'Matchweek 19 picks close much earlier than usual this week..' : 'Picks close early this week',
        body: long ? 'The first match kicks off on Wednesday at 19:30, so every pool locks then. Anything you haven’t picked by that time stays empty this week.' : 'Matchweek 19 closes Wednesday, 19:30.',
        link: link === '0' ? null : { label: 'Make my picks', path: '/pools' },
      }}
    />
  )
}
