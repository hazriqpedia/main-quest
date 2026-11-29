/** Claude's questions, each with a place to answer. Answers are kept and read next time. */
import { useState } from 'react'
import { demo } from '../../api.ts'
import { field, quiet, secondary } from '../../form.ts'
import { answered, useAbout } from './useAbout.ts'

function Question({ question, answer, onSave }: { question: string; answer: string | undefined; onSave?: (text: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const open = editing || answer === undefined

  return (
    <li className="text-sm leading-relaxed">
      <p className="text-zinc-300">{question}</p>
      {onSave && open && (
        <form
          className="mt-1.5 flex items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            onSave(text.trim()).then(() => setEditing(false), () => undefined)
          }}
        >
          <textarea rows={1} aria-label={`Answer: ${question}`} placeholder="Your answer" className={`${field} flex-1`} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={secondary} disabled={demo || !text.trim()}>Save</button>
        </form>
      )}
      {!open && (
        <p className="mt-0.5 text-zinc-500">
          You said: {answer}{' '}
          <button type="button" className={quiet} onClick={() => { setText(answer); setEditing(true) }}>Change</button>
        </p>
      )}
    </li>
  )
}

export function Questions({ questions, onSaved }: { questions: string[]; onSaved?: () => void }) {
  const { about, save, error } = useAbout(onSaved)
  return (
    <>
      <ul className="space-y-3">
        {questions.map((question) => (
          <Question
            key={question}
            question={question}
            answer={about?.notes.find((n) => n.question === question)?.text}
            onSave={about && ((text) => save((before) => answered(before, question, text)))}
          />
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-xs text-zinc-300">Not saved: {error}</p>}
      <p className="mt-2 text-xs text-zinc-600">Kept under Setup, and used in later reviews.</p>
    </>
  )
}
