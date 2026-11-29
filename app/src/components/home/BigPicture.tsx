/** Claude's view of everything together, on the Dashboard. */
import type { HomeData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { Questions } from '../about/Questions.tsx'
import { Cheer, Next, Part, Points, hasNext } from '../life/ViewParts.tsx'
import { AREA_STATUS } from '../life/words.ts'
import { Card, Section, Tag } from '../ui.tsx'

export function BigPicture({ view, onSaved }: { view: NonNullable<HomeData['view']>; onSaved: () => void }) {
  const { overall } = view
  return (
    <Section title="Claude’s view" icon="notes" aside={`Written ${shortDate(view.written_on)}`}>
      <section aria-label="Claude’s view">
        <Card className="space-y-4 p-5">
          {view.older && (
            <p className="text-xs text-zinc-500">
              <Tag>older</Tag> Things have changed since. Run <code className="text-zinc-300">/life-review</code> again.
            </p>
          )}
          <p className="text-base leading-relaxed text-zinc-100">{overall.summary}</p>
          {overall.story && <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-400">{overall.story}</p>}
          {overall.focus && (
            <div className="rounded-lg border border-zinc-700 p-3">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">If you only do one thing</p>
              <p className="text-sm font-medium text-zinc-100">{overall.focus.title}</p>
              <p className="text-sm leading-relaxed text-zinc-400">{overall.focus.detail}</p>
            </div>
          )}
          {overall.areas.length > 0 && (
            <Part title="Where each part stands">
              <ul className="space-y-2">
                {overall.areas.map((area) => (
                  <li key={area.name} className="text-sm leading-relaxed">
                    <span className="flex items-center gap-2">
                      <span className="text-zinc-100">{area.name}</span>
                      <Tag>{AREA_STATUS[area.status]}</Tag>
                    </span>
                    <span className="text-zinc-400">{area.line}</span>
                  </li>
                ))}
              </ul>
            </Part>
          )}
          {overall.together && (
            <Part title="Can it all fit?">
              <p className="text-sm leading-relaxed text-zinc-300">{overall.together}</p>
            </Part>
          )}
          {overall.connections.length > 0 && (
            <Part title="How it connects">
              <Points points={overall.connections} />
            </Part>
          )}
          {hasNext(overall.next) && (
            <Part title="What to do next">
              <Next next={overall.next} />
            </Part>
          )}
          {overall.cheer && <Cheer>{overall.cheer}</Cheer>}
          {view.questions.length > 0 && (
            <Part title="Claude is asking">
              <Questions questions={view.questions} onSaved={onSaved} />
            </Part>
          )}
          <p className="text-[10px] text-zinc-600">A second opinion from your own records. Not financial, career or medical advice.</p>
        </Card>
      </section>
    </Section>
  )
}
