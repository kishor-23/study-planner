import React, { useEffect, useState } from 'react'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import useBaseUrl from '@docusaurus/useBaseUrl'

export default function Root({ children }) {
  const { siteConfig } = useDocusaurusContext()
  const version = siteConfig.customFields.docsVersion
  const versionUrl = useBaseUrl('/docs-version.json')
  const [updateAvailable, setUpdateAvailable] = useState(false)

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    const controller = new AbortController()

    async function checkVersion() {
      if (document.hidden) return
      try {
        const response = await fetch(versionUrl, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) return
        const latest = await response.json()
        if (!controller.signal.aborted && typeof latest.version === 'string') {
          setUpdateAvailable(latest.version !== version)
        }
      } catch {
        // Offline readers can keep using the current page.
      }
    }

    void checkVersion()
    const timer = window.setInterval(checkVersion, 60_000)
    document.addEventListener('visibilitychange', checkVersion)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', checkVersion)
    }
  }, [version, versionUrl])

  return <>
    {children}
    {updateAvailable && <aside className="docs-update" aria-label="Documentation update">
      <span role="status">Updated documentation is available.</span>
      <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
        Reload docs
      </button>
    </aside>}
  </>
}
