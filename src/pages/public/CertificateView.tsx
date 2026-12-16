import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CertificateCard } from '../../components/CertificateCard'
import { readCertificate } from '../../lib/certificates'
import { applySeo } from '../../lib/useSeo'

/** The public page a shared certificate link opens. Works without an account. */
export function CertificateView() {
  const { search } = useLocation()
  const cert = readCertificate(search)
  const title = cert ? `${cert.name}: ${cert.course} certificate | CoQuest` : 'Certificate | CoQuest'

  useEffect(() => {
    applySeo({ title, description: 'A CoQuest course certificate.', path: '/certificate', noindex: true })
  }, [title])

  return (
    <main className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-5 py-10">
      {cert ? <CertificateCard cert={cert} /> : (
        <p className="text-center text-lg text-mute">This certificate link is incomplete. Ask the person who shared it to copy it again.</p>
      )}
      <p className="mt-6 text-center text-sm text-mute">Learn to code for free on <Link to="/" className="font-semibold text-blue hover:underline">coquest</Link>.</p>
    </main>
  )
}
