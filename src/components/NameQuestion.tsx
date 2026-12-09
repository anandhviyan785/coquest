import { useId } from 'react'
import { Mascot } from './Mascot'
import { cx } from './ui'

interface Props {
  value: string
  error: string | null
  onChange: (value: string) => void
  /** Pressing Enter in the box submits, like the Continue button. */
  onSubmit: () => void
}

/** QUEST asks what to call the learner, with the current username ready to keep or change. */
export function NameQuestion({ value, error, onChange, onSubmit }: Props) {
  const id = useId()
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <div className="animate-pop relative mb-6 max-w-[460px] rounded-2xl border-2 border-line bg-card px-5 py-3.5 text-[19px] font-bold leading-snug text-ink">
        <label htmlFor={id}>What should I call you?</label>
        <span aria-hidden="true" className="absolute -bottom-[9px] left-1/2 -ml-2 h-4 w-4 rotate-45 border-b-2 border-r-2 border-line bg-card" />
      </div>
      <Mascot expression="curious" motion="tilt" size={150} />
      <form className="mt-6 w-full max-w-[360px]" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={20}
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={`${id}-hint`}
          className={cx('h-14 w-full rounded-2xl border-2 bg-surface px-4 text-center text-[20px] font-bold text-ink outline-none focus:border-sky', error ? 'border-bad' : 'border-line')}
        />
        <p id={`${id}-hint`} className={cx('mt-2 text-[14px]', error ? 'font-bold text-bad' : 'text-faint')} role={error ? 'alert' : undefined}>
          {error ?? 'This is your username. Keep it or pick a new one.'}
        </p>
      </form>
    </div>
  )
}
