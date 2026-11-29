import React, { useEffect, Fragment } from 'react'
import { X, FileText } from 'lucide-react'

function renderTextWithLinks(text) {
  if (!text) return null
  const urlRegex = /(https?:\/\/[^\s<>()]+[^\s<>().,;!?])/g
  const parts = text.split(urlRegex)
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'var(--accent-primary)', textDecoration: 'underline', wordBreak: 'break-all' }}
        >
          {part}
        </a>
      )
    }
    return <Fragment key={idx}>{part}</Fragment>
  })
}

export function TextViewerModal({ isOpen, onClose, title = 'Submitted Policy Text', text = '' }) {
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

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Submitted text viewer: ${title}`}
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
          maxWidth: '860px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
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
              title={title}
            >
              {title}
            </h3>
            <span className="badge badge--neutral">Pasted Text</span>
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="Close text viewer"
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>

        <div
          style={{
            padding: '20px',
            overflowY: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: '0.9rem',
            lineHeight: 1.65,
            color: 'var(--text-primary)',
            background: 'var(--bg-card)',
          }}
        >
          {renderTextWithLinks(text)}
        </div>
      </div>
    </div>
  )
}

