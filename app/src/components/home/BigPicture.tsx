/** Claude's view of everything together, at the foot of the Dashboard. Its one main point sits in the header instead. */
import type { HomeData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { Cheer, Next, Points, hasNext } from '../life/ViewParts.tsx'
import { AREA_STATUS } from '../life/words.ts'
import { RefreshLine } from '../RefreshLine.tsx'
import type { Tab } from '../Tabs.tsx'
import { Tag } from '../ui.tsx'
import { Verdict } from '../Verdict.tsx'

type View = NonNullable<HomeData['view']>

function tabsOf({ overall }: View): Tab[] {
  const story = [overall.together, overall.story].filter(Boolean)
  return [
    { id: 'next', title: 'What to do next', count: hasNext(overall.next) ? undefined : 0, content: <div className="md:[&>div]:grid md:[&>div]:grid-cols-3 md:[&>div]:gap-8 md:[&>div]:space-y-0"><Next next={overall.next} /></div> },
    { id: 'connects', title: 'How it connects', count: overall.connections.length, content: <Points points={overall.connections} /> },
    {
      id: 'fit',
      title: 'Can it all fit?',
      count: story.length ? undefined : 0,
      content: <div className="space-y-3">{story.map((text) => <p key={text} className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-zinc-300">{text}</p>)}</div>,
    },
  ]
}

export function BigPicture({ view, onSaved }: { view: HomeData['view']; onSaved: () => void }) {
  const overall = view?.overall
  return (
    <Verdict
      label="Claude’s view of everything"
      summary={overall?.summary}
      tabs={view ? tabsOf(view) : []}
      between={
        overall && (
          <>
            {overall.cheer && <div className="mb-4"><Cheer>{overall.cheer}</Cheer></div>}
            {overall.areas.length > 0 && (
              <ul aria-label="Where each part stands" className="mb-5 flex flex-wrap gap-4">
                {overall.areas.map((area) => (
                  <li key={area.name} className={`grow basis-full rounded-lg border p-4 md:basis-[30%] ${area.status === 'needs_care' ? 'border-zinc-500' : 'border-zinc-800'}`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-lg font-medium text-zinc-100">{area.name}</span>
                      <Tag>{AREA_STATUS[area.status]}</Tag>
                    </span>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{area.line}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      }
      below={
        view && (
          <>
            {view.questions.length > 0 && (
              <div className="mt-6 border-t border-zinc-800/50 pt-4">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
                <Questions questions={view.questions} onSaved={onSaved} />
              </div>
            )}
            <p className="mt-4 text-xs text-zinc-600">A second opinion from your own records. Not financial, career or medical advice.</p>
          </>
        )
      }
    >
      <RefreshLine kind="life" exists={Boolean(view)} written={view?.written_on} changed={view?.older ?? false} subject="a view of everything" onDone={onSaved} />
    </Verdict>
  )
}
