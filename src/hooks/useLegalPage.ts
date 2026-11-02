import { useEffect, useState } from 'react'

export type LegalSlug = 'risks' | 'terms' | 'privacy'

const PAGES = new Set<LegalSlug>(['risks', 'terms', 'privacy'])

export function parseLegalHash(hash = window.location.hash): LegalSlug | null {
  const slug = hash.replace(/^#\/?/, '').toLowerCase()
  return PAGES.has(slug as LegalSlug) ? (slug as LegalSlug) : null
}

export function useLegalPage() {
  const [page, setPage] = useState<LegalSlug | null>(() =>
    typeof window === 'undefined' ? null : parseLegalHash(),
  )

  useEffect(() => {
    const onHash = () => setPage(parseLegalHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return page
}
