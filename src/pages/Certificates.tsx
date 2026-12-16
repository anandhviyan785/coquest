import { Copy, Lock, Printer, Share2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CertificateCard } from '../components/CertificateCard'
import { Mascot } from '../components/Mascot'
import { Button, LinkButton, PageHeader, Panel } from '../components/ui'
import { certificateUrl, earnedCertificates, linkedInUrl } from '../lib/certificates'
import type { Certificate } from '../lib/certificates'
import { perksOf } from '../lib/plans'
import { useApp } from '../state/AppContext'

function Actions({ cert }: { cert: Certificate }) {
  const { notify } = useApp()
  const copy = () => {
    navigator.clipboard.writeText(certificateUrl(cert)).then(
      () => notify({ kind: 'info', title: 'Link copied', body: 'Anyone with the link can see this certificate.' }),
      (err: unknown) => {
        console.error('Could not copy the certificate link', err)
        notify({ kind: 'error', title: 'Could not copy the link' })
      },
    )
  }
  return (
    <div className="mt-4 flex flex-wrap gap-2 print:hidden">
      <a href={linkedInUrl(cert)} target="_blank" rel="noopener noreferrer" className="press inline-flex items-center gap-2 rounded-xl bg-[#0A66C2] px-4 py-2.5 font-bold text-white"><Share2 size={18} />Add to LinkedIn</a>
      <Button variant="secondary" onClick={copy}><Copy size={17} />Copy link</Button>
      <Button variant="secondary" onClick={() => window.print()}><Printer size={17} />Print or save PDF</Button>
    </div>
  )
}

/** CoQuest Max: a certificate for every finished course, ready to share on LinkedIn. */
export function Certificates() {
  const { state } = useApp()
  const certs = earnedCertificates(state)
  const allowed = perksOf(state)?.certificates ?? false

  if (!allowed) {
    return (
      <div>
        <PageHeader title="Certificates" subtitle="Proof of what you've learnt, ready for LinkedIn." />
        <Panel className="flex flex-col items-center px-6 py-12 text-center">
          <Lock size={36} className="text-faint" />
          <p className="mt-4 text-lg font-semibold">Certificates come with CoQuest Max</p>
          <p className="mt-1 max-w-sm text-sm text-mute">{certs.length ? `You've finished ${certs.length} course${certs.length === 1 ? '' : 's'} already. ` : ''}Finish a course on Max to get a certificate you can add to LinkedIn.</p>
          <LinkButton to="/plans" className="mt-5">See plans</LinkButton>
        </Panel>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Certificates" subtitle="One for every course you finish. Add them to LinkedIn or share the link." />
      {certs.length === 0 ? (
        <Panel className="flex flex-col items-center px-6 py-12 text-center">
          <Mascot expression="determined" size={110} />
          <p className="mt-4 text-lg font-semibold">No certificates yet</p>
          <p className="mt-1 max-w-sm text-sm text-mute">Finish every lesson and boss battle in a course to earn its certificate.</p>
          <Link to="/learn" className="mt-4 font-semibold text-blue hover:underline">Keep learning</Link>
        </Panel>
      ) : certs.map((cert) => (
        <section key={cert.courseId}>
          <CertificateCard cert={cert} />
          <Actions cert={cert} />
        </section>
      ))}
    </div>
  )
}
