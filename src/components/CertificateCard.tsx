import { Award } from 'lucide-react'
import type { Certificate } from '../lib/certificates'

const longDate = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/** The certificate itself, as shown in the app, on the public share page and when printed. */
export function CertificateCard({ cert }: { cert: Certificate }) {
  return (
    <div className="certificate rounded-[20px] border-4 border-double border-[#1D5FD1] bg-white p-8 text-center text-[#0F172A] sm:p-12">
      <Award size={44} className="mx-auto text-[#1D5FD1]" aria-hidden="true" />
      <p className="mt-3 text-[13px] font-bold uppercase tracking-[0.2em] text-[#475569]">Certificate of completion</p>
      <p className="mt-6 text-[15px] text-[#475569]">This certifies that</p>
      <p className="mt-1 break-words text-3xl font-extrabold">{cert.name}</p>
      <p className="mt-4 text-[15px] text-[#475569]">has completed every lesson and boss battle of the</p>
      <p className="mt-1 text-2xl font-extrabold text-[#1D5FD1]">{cert.course} course</p>
      <p className="mt-1 text-[15px] text-[#475569]">on coquest</p>
      <div className="mt-8 flex flex-wrap justify-between gap-3 text-[13px] text-[#475569]">
        <span>Issued {longDate(cert.issued)}</span>
        <span className="font-mono">{cert.id}</span>
      </div>
    </div>
  )
}
