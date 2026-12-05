import { useEffect, useMemo, useState } from 'react'
import { X, FileText, AlertCircle } from 'lucide-react'

function getSearchSnippet(text) {
  if (!text || typeof text !== 'string') return ''
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  return cleaned.split(' ').slice(0, 8).join(' ')
}

export function PdfViewerModal({
  isOpen,
  onClose,
  file,
  filename = '',
  page = null,
  evidenceText = '',
}) {
  const [blobUrl, setBlobUrl] = useState(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) {
      const frameId = requestAnimationFrame(() => {
        setBlobUrl(null)
        setLoadError('')
      })
      return () => cancelAnimationFrame(frameId)
    }

    if (!(file instanceof File || file instanceof Blob)) {
      const frameId = requestAnimationFrame(() => {
        setBlobUrl(null)
        setLoadError(
          'The uploaded PDF is not available in this browser session. Please re-upload your privacy policy PDF to view the full document.'
        )
      })
      return () => cancelAnimationFrame(frameId)
    }

    try {
      const url = URL.createObjectURL(file)
      const frameId = requestAnimationFrame(() => {
        setBlobUrl(url)
        setLoadError('')
      })
      return () => {
        cancelAnimationFrame(frameId)
        URL.revokeObjectURL(url)
      }
    } catch {
      const frameId = requestAnimationFrame(() => {
        setBlobUrl(null)
        setLoadError('Unable to open this PDF document in the viewer.')
      })
      return () => cancelAnimationFrame(frameId)
    }
  }, [isOpen, file])

  const targetPage = useMemo(() => {
    const parsed = Number(page)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
  }, [page])

  const viewerSrc = useMemo(() => {
    if (!blobUrl) return ''
    const snippet = getSearchSnippet(evidenceText)
    const hashParams = [`page=${targetPage}`]
    if (snippet) {
      hashParams.push(`search=${encodeURIComponent(snippet)}`)
    }
    return `${blobUrl}#${hashParams.join('&')}`
  }, [blobUrl, targetPage, evidenceText])

  if (!isOpen) return null

  const displayTitle = file?.name || filename || 'Privacy Policy PDF'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full document viewer: ${displayTitle}`}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        backgroundColor: 'var(--bg-modal-overlay)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1080px',
          height: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          className="card-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <FileText size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <h3
              className="card-title"
              style={{
                margin: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={displayTitle}
            >
              {displayTitle}
            </h3>
            <span className="badge badge--primary">Page {targetPage}</span>
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="Close document viewer"
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>

        {/* Highlighted Evidence Context Strip */}
        {evidenceText && !loadError && (
          <div
            style={{
              padding: '10px 18px',
              background: 'var(--bg-card-elevated)',
              borderBottom: '1px solid var(--border-subtle)',
              fontSize: '12px',
              color: 'var(--text-secondary)',
              display: 'flex',
              gap: '8px',
              alignItems: 'baseline',
              flexWrap: 'wrap',
            }}
          >
            <strong style={{ color: 'var(--accent-primary)', flexShrink: 0 }}>Selected evidence:</strong>
            <span style={{ fontStyle: 'italic', color: 'var(--text-primary)' }}>
              "{evidenceText}"
            </span>
          </div>
        )}

        {/* Viewer Body */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {loadError || !viewerSrc ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '32px',
                textAlign: 'center',
                gap: '12px',
              }}
            >
              <AlertCircle size={32} style={{ color: 'var(--color-warning)' }} />
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Document Cannot Be Opened
              </div>
              <p style={{ maxWidth: '460px', margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {loadError || 'Unable to display the PDF document.'}
              </p>
            </div>
          ) : (
            <object
              data={viewerSrc}
              type="application/pdf"
              aria-label={displayTitle}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                background: '#1a1a1a',
              }}
            >
              <iframe
                src={viewerSrc}
                title={displayTitle}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  background: '#1a1a1a',
                }}
              />
            </object>
          )}
        </div>
      </div>
    </div>
  )
}

