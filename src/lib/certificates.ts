/**
 * Course certificates for CoQuest Max. A certificate is earned by finishing every lesson and boss in a
 * course. Its details travel in the share link (/certificate?…), so anyone the learner sends it to can
 * open it without an account. Pure functions only, so scripts/test-plans.ts can run them in Node.
 */
import { COURSES, courseProgress, courseSteps } from '../content/index.ts'
import { SITE } from '../content/seo.ts'
import type { Course, LangId, UserState } from './types.ts'

export interface Certificate {
  courseId: LangId
  course: string
  name: string
  /** Day the last step of the course was completed (YYYY-MM-DD). */
  issued: string
  id: string
}

const MAX_NAME = 40

/** A short, stable id for the certificate (not a security check: it only makes each one recognisable). */
export const certificateId = (name: string, courseId: string, issued: string): string => {
  let hash = 0x811c9dc5
  for (const ch of `${name}|${courseId}|${issued}`) hash = Math.imul(hash ^ ch.codePointAt(0)!, 0x01000193) >>> 0
  return `CQ-${courseId.slice(0, 3).toUpperCase()}-${hash.toString(36).toUpperCase().padStart(7, '0')}`
}

const finishedOn = (course: Course, s: UserState): string =>
  courseSteps(course).map((id) => s.lessons[id]?.at ?? '').sort().at(-1)?.slice(0, 10) ?? ''

/** Certificates for every course this learner has finished. */
export const earnedCertificates = (s: UserState): Certificate[] =>
  COURSES.filter((c) => courseProgress(c, s.lessons).pct === 100).map((c) => {
    const issued = finishedOn(c, s)
    const name = s.username.slice(0, MAX_NAME)
    return { courseId: c.id, course: c.name, name, issued, id: certificateId(name, c.id, issued) }
  })

export const certificateUrl = (c: Certificate): string => {
  const q = new URLSearchParams({ c: c.courseId, n: c.name, d: c.issued })
  return `${SITE.origin}/certificate?${q.toString()}`
}

/** Reads a certificate back from a share link. Null when the link is incomplete or altered. */
export const readCertificate = (search: string): Certificate | null => {
  const q = new URLSearchParams(search)
  const course = COURSES.find((c) => c.id === q.get('c'))
  const name = (q.get('n') ?? '').trim().slice(0, MAX_NAME)
  const issued = q.get('d') ?? ''
  if (!course || !name || !/^\d{4}-\d{2}-\d{2}$/.test(issued)) return null
  return { courseId: course.id, course: course.name, name, issued, id: certificateId(name, course.id, issued) }
}

/** LinkedIn's "Add licence or certification" form, filled in. */
export const linkedInUrl = (c: Certificate): string => {
  const [year, month] = c.issued.split('-')
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `${c.course} Programming`,
    organizationName: SITE.name,
    issueYear: year,
    issueMonth: String(Number(month)),
    certUrl: certificateUrl(c),
    certId: c.id,
  })
  return `https://www.linkedin.com/profile/add?${q.toString()}`
}
