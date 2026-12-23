import { TutorChat } from '../components/QuestTutor'
import { MascotAvatar } from '../components/Mascot'
import type { TutorContext } from '../lib/tutorApi'

/** Opened from the navigation there is no lesson or code to send along. */
const NO_LESSON: TutorContext = { course: '', lesson: '', step: '', code: '' }

/** The Tutor tab: the same chat as in lessons, on a page of its own that fits the screen. */
export function Tutor() {
  return (
    <section className="soft-card flex h-[calc(100dvh-12rem)] min-h-[380px] flex-col overflow-hidden lg:h-[calc(100dvh-10rem)]">
      <header className="flex items-center gap-3 border-b-2 border-line px-4 py-3">
        <MascotAvatar expression="happy" size={40} />
        <div>
          <h1 className="text-xl font-extrabold text-ink">Tutor</h1>
          <p className="text-[13px] text-mute">Ask me anything</p>
        </div>
      </header>
      <TutorChat context={NO_LESSON} />
    </section>
  )
}
