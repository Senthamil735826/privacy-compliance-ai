import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  UploadCloud,
  BookOpen,
  ShieldCheck,
  Search,
  Sparkles,
  FileText,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowRight,
  GitBranch,
  Layers,
  Scale,
  FileCheck,
  Clock,
  Smartphone,
  Calendar,
  Layers as LayersIcon,
  Play,
  RotateCw,
  Eye,
  Download,
  Printer,
} from 'lucide-react'
import { PRIMARY_CATEGORIES, PRIMARY_MAP } from '../data/indicatorsData'
import { estimatePrivacyRiskFromFindings } from '../data/privacyRiskEstimator'
import { buildAuditRiskReportData, downloadAuditRiskPdf } from '../data/privacyRiskReportBuilder'
import { PdfViewerModal } from '../components/PdfViewerModal'
import { PrintableRiskReport } from '../components/PrintableRiskReport'
import { AgentRosterSection } from '../components/AgentRosterSection'

function formatReadableDocName(name) {
  if (!name || typeof name !== 'string' || !name.includes('_')) return name
  const parts = name.split('_')
  return parts.map((part, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && (
        <>
          _<wbr />
        </>
      )}
      {part}
    </React.Fragment>
  ))
}

export function OverviewView({
  analysis,
  activeDocumentName,
  onNavigate,
  onLoadSample,
  onStartNewAudit,
  loadingSample = false,
  file,
  onSelectFile,
  onAnalyze,
  onAnalyzeText,
  loading = false,
  error = '',
  auditCompletedToken = 0,
  activeLibraryEntry = null,
  isOpenedFromLibrary = false,
  onClearOpenedFromLibrary,
  onResetFile,
  liveAgentStatus = null,
  onInspectIndicator = null,
}) {
  const fileInputRef = useRef(null)
  const auditBoxRef = useRef(null)
  const dropzoneRef = useRef(null)
  const auditNameInputRef = useRef(null)
  const appNameInputRef = useRef(null)
  const pasteTextareaRef = useRef(null)
  const metricsColRef = useRef(null)
  const [desktopRowHeight, setDesktopRowHeight] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [inputMode, setInputMode] = useState('file') // 'file' | 'text'
  const [pastedText, setPastedText] = useState('')
  const [auditName, setAuditName] = useState('')
  const [appName, setAppName] = useState('')
  const [localError, setLocalError] = useState('')
  const [readyMessage, setReadyMessage] = useState('')
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null)
  const [showPdfPreview, setShowPdfPreview] = useState(true)
  const [pdfModalOpen, setPdfModalOpen] = useState(false)

  const isSelectedPdf = Boolean(file && file.name?.toLowerCase().endsWith('.pdf'))
  const showingLibraryAudit = Boolean(
    isOpenedFromLibrary && activeLibraryEntry && !file && !pastedText.trim()
  )
  const libraryPdfFile =
    showingLibraryAudit &&
    activeLibraryEntry?.name?.toLowerCase().endsWith('.pdf') &&
    (activeLibraryEntry?.fileObject instanceof File || activeLibraryEntry?.fileObject instanceof Blob)
      ? activeLibraryEntry.fileObject
      : null
  const [libraryPdfUrl, setLibraryPdfUrl] = useState(null)

  useEffect(() => {
    if (!libraryPdfFile) {
      setLibraryPdfUrl(null)
      return
    }
    const url = URL.createObjectURL(libraryPdfFile)
    setLibraryPdfUrl(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [libraryPdfFile])

  useEffect(() => {
    if (auditCompletedToken > 0) {
      setPastedText('')
      setAuditName('')
      setAppName('')
      setLocalError('')
      setShowPdfPreview(false)
      setPdfModalOpen(false)
      setReadyMessage('Ready for another audit.')
    }
  }, [auditCompletedToken])

  useEffect(() => {
    if (!isSelectedPdf || !(file instanceof File || file instanceof Blob)) {
      setPdfPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPdfPreviewUrl(url)
    setShowPdfPreview(true)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [file, isSelectedPdf])

  useEffect(() => {
    const el = metricsColRef.current
    if (!el || typeof window === 'undefined') return undefined

    const mq = window.matchMedia('(min-width: 961px)')
    let frameId = null

    const syncHeight = () => {
      if (frameId) cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(() => {
        if (!mq.matches) {
          setDesktopRowHeight((prev) => (prev !== null ? null : prev))
          return
        }
        const h = Math.round(el.getBoundingClientRect().height)
        if (h > 0) {
          setDesktopRowHeight((prev) => (prev === null || Math.abs(prev - h) > 1 ? h : prev))
        }
      })
    }

    syncHeight()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeight) : null
    if (observer) observer.observe(el)
    mq.addEventListener('change', syncHeight)
    window.addEventListener('resize', syncHeight)

    return () => {
      if (frameId) cancelAnimationFrame(frameId)
      if (observer) observer.disconnect()
      mq.removeEventListener('change', syncHeight)
      window.removeEventListener('resize', syncHeight)
    }
  }, [])

  useEffect(() => {
    const el = pasteTextareaRef.current
    if (!el || typeof window === 'undefined') return
    const isDesktop = window.matchMedia('(min-width: 961px)').matches
    if (isDesktop && !pastedText) {
      el.style.height = ''
      return
    }
    el.style.height = 'auto'
    const nextHeight = Math.min(Math.max(el.scrollHeight, 76), 260)
    el.style.height = `${nextHeight}px`
  }, [pastedText, showingLibraryAudit])

  const summary = analysis?.compliance_summary
  const indicators = analysis?.indicators || []
  const hasAnalysis = Boolean(analysis && indicators.length > 0)

  // Drag and drop event handlers
  function handleDragOver(e) {
    e.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave(e) {
    e.preventDefault()
    setIsDragging(false)
  }

  function handleDrop(e) {
    e.preventDefault()
    setIsDragging(false)
    setLocalError('')
    setReadyMessage('')
    const droppedFile = e.dataTransfer.files?.[0]
    if (droppedFile && onSelectFile) {
      onSelectFile(droppedFile, false)
    }
  }

  function handleFileInputChange(e) {
    setLocalError('')
    setReadyMessage('')
    const selectedFile = e.target.files?.[0]
    if (selectedFile && onSelectFile) {
      onSelectFile(selectedFile, false)
    }
    e.target.value = ''
  }

  const hasFile = Boolean(file)
  const trimmedText = pastedText.trim()
  const hasText = Boolean(trimmedText)
  const pastedWordCount = trimmedText ? trimmedText.split(/\s+/).length : 0
  const isOverWordLimit = pastedWordCount > 10000
  const hasBothInputs = hasFile && hasText

  function handleStartClick() {
    setLocalError('')
    if (!hasFile && !hasText) {
      setLocalError('Please upload a policy file or paste policy text before starting the audit.')
      return
    }
    if (isOverWordLimit) {
      setLocalError('Pasted text exceeds the 10,000-word limit. Please shorten it to 10,000 words or fewer.')
      return
    }
    const cleanAppName = appName.trim()
    if (!cleanAppName) {
      setLocalError('Please enter an app name before starting the audit.')
      appNameInputRef.current?.focus()
      return
    }
    if (hasFile) {
      if (onAnalyze) {
        onAnalyze(file, hasText ? pastedText : '', cleanAppName)
      }
      return
    }
    if (onAnalyzeText) {
      onAnalyzeText(pastedText, auditName.trim() || cleanAppName, cleanAppName)
    }
  }

  function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
  }

  // Extract document metadata safely without inventing details
  const meta = analysis?.document?.metadata || {}

  function cleanMetaValue(val) {
    if (!val) return 'Not found'
    const trimmed = String(val).trim()
    const lower = trimmed.toLowerCase()
    if (!trimmed || lower === 'unknown organization' || lower === 'not specified' || lower === 'unknown' || lower === 'n/a') {
      return 'Not found'
    }
    return trimmed
  }

  const extractedController = cleanMetaValue(meta.organization)
  const extractedEffectiveDate = cleanMetaValue(meta.effective_date)
  const extractedVersion = cleanMetaValue(meta.version)

  // Main document title & user-entered app name of the completed audit
  const displayedTitle = activeDocumentName || analysis?.document?.filename || 'Privacy Policy'
  const rawAppName = activeLibraryEntry?.appName ?? meta.app_name
  const displayedAppName =
    typeof rawAppName === 'string' && rawAppName.trim() ? rawAppName.trim() : null

  // Summary Metrics (derived strictly from completed audit, preserved while a new audit runs)
  const auditReady = hasAnalysis
  const totalIndicators = summary?.total_indicators ?? indicators.length
  const matchedIndicators = summary?.matched ?? indicators.filter((ind) => ind.matched).length
  const missingIndicators = summary?.not_matched ?? (auditReady ? totalIndicators - matchedIndicators : 0)
  const coveragePercent =
    summary?.coverage !== undefined && summary?.coverage !== null
      ? `${summary.coverage}%`
      : auditReady && totalIndicators > 0
      ? `${Math.round((matchedIndicators / totalIndicators) * 100)}%`
      : null

  // Quality distribution computed from completed audit
  const qualityDist = useMemo(() => {
    if (!auditReady) return null
    if (summary?.quality_distribution) {
      return summary.quality_distribution
    }
    const counts = { Strong: 0, Medium: 0, Weak: 0, Missing: 0 }
    indicators.forEach((ind) => {
      const q = ind.evidence_quality || (ind.matched ? 'Medium' : 'Missing')
      if (counts[q] !== undefined) counts[q]++
    })
    return counts
  }, [auditReady, summary, indicators])

  const evidenceFoundCount = qualityDist
    ? (qualityDist.Strong || 0) + (qualityDist.Medium || 0) + (qualityDist.Weak || 0)
    : 0

  // Practice-based Estimated Privacy Risk (independent of TCAM, coverage, or missing counts)
  const privacyRisk = useMemo(() => {
    if (!auditReady) return null
    return estimatePrivacyRiskFromFindings(indicators)
  }, [auditReady, indicators])

  const riskReportData = useMemo(() => {
    if (!auditReady) return null
    return buildAuditRiskReportData({
      analysis,
      activeDocumentName,
      activeLibraryEntry,
      privacyRisk,
    })
  }, [auditReady, analysis, activeDocumentName, activeLibraryEntry, privacyRisk])

  // Budget distribution
  const budgetDist = summary?.tcam_budget_distribution || null

  // Group by primary indicator (A1-A7)
  const categoryStats = useMemo(() => {
    return PRIMARY_CATEGORIES.map((cat) => {
      const catIndicators = indicators.filter((ind) => ind.primary === cat.id)
      const catMatched = catIndicators.filter((ind) => ind.matched).length
      const totalCount = cat.secondaryIds?.length || 0
      return {
        ...cat,
        matched: catMatched,
        total: totalCount,
        rate: totalCount > 0 ? Math.round((catMatched / totalCount) * 100) : 0,
      }
    })
  }, [indicators])

  return (
    <div className="view-container">
      {/* Header Banner */}
      <div className="view-header no-print">
        <div>
          <div className="view-header-badge">Automated Compliance Platform</div>
          <h1 className="view-title">Privacy Compliance Intelligence</h1>
          <p className="view-subtitle">
            Multi-AI agent privacy policy compliance checking with indicator-driven RAG, TCAM adaptive routing,
            fault-isolated consensus aggregation, and PIPL legal provision mapping.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setPastedText('')
              setAuditName('')
              setAppName('')
              setLocalError('')
              setReadyMessage('')
              setShowPdfPreview(false)
              setPdfModalOpen(false)
              if (onStartNewAudit) {
                onStartNewAudit()
              } else if (onResetFile) {
                onResetFile()
              }
              auditBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              setTimeout(() => {
                dropzoneRef.current?.focus()
              }, 150)
            }}
            title="Start a fresh privacy policy audit"
          >
            <RotateCw size={15} />
            <span>Start New Audit</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => onNavigate('library')}
          >
            <BookOpen size={15} />
            <span>Policy Library</span>
          </button>
        </div>
      </div>

      {/* Two-Column Audit Workspace: Upload on Left, Metrics on Right */}
      <div className="overview-two-col no-print">
        {/* Left Side: Policy Document Audit Card */}
        <div
          ref={auditBoxRef}
          className="card overview-upload-card"
          style={
            showingLibraryAudit && desktopRowHeight
              ? { maxHeight: `${Math.max(desktopRowHeight, 360)}px` }
              : undefined
          }
        >
          <div className="overview-upload-header">
            <div>
              <h2 className="overview-upload-title">Policy Document Audit</h2>
              <p className="overview-upload-subtitle">
                Upload a privacy policy file or paste the policy text below to start an audit.
              </p>
            </div>
            {hasAnalysis && (
              <span className="badge badge--success" style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                Active Audit Loaded
              </span>
            )}
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg"
            onChange={handleFileInputChange}
            style={{ display: 'none' }}
          />

          {showingLibraryAudit ? (
            <div className="overview-library-audit-body">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-card-elevated)',
                  border: '1px solid var(--border-color)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
                  <FileText size={22} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.9rem',
                        color: 'var(--text-primary)',
                        overflowWrap: 'break-word',
                        wordBreak: 'normal',
                        lineHeight: 1.35,
                      }}
                    >
                      {formatReadableDocName(activeLibraryEntry.name)}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '4px' }}>
                      {activeLibraryEntry.appName && (
                        <span className="overview-entity-badge">
                          <Smartphone size={12} />
                          <span>{activeLibraryEntry.appName}</span>
                        </span>
                      )}
                      <span className="badge badge--neutral">
                        {activeLibraryEntry.sourceType === 'text'
                          ? 'Pasted Text'
                          : activeLibraryEntry.name?.toLowerCase().endsWith('.pdf')
                          ? 'PDF Document'
                          : (activeLibraryEntry.sourceType || 'Document').toUpperCase()}
                      </span>
                      <span className="badge badge--success">Audit Complete</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (onClearOpenedFromLibrary) onClearOpenedFromLibrary()
                  }}
                >
                  Start Another Audit
                </button>
              </div>

              {/* PDF Preview for Library PDF Audits */}
              {activeLibraryEntry.name?.toLowerCase().endsWith('.pdf') && (
                libraryPdfUrl ? (
                  <div className="overview-preview-panel">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        flexWrap: 'wrap',
                        padding: '8px 12px',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '12px',
                          fontWeight: 600,
                          flex: '1 1 180px',
                          minWidth: 0,
                          overflowWrap: 'break-word',
                          wordBreak: 'normal',
                        }}
                      >
                        <Eye size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                        <span>PDF Preview: {formatReadableDocName(activeLibraryEntry.name)}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setPdfModalOpen(true)}
                      >
                        Expand
                      </button>
                    </div>
                    <div className="overview-pdf-preview-frame-wrap">
                      <object
                        data={`${libraryPdfUrl}#page=1&view=FitH`}
                        type="application/pdf"
                        aria-label={`Preview of ${activeLibraryEntry.name}`}
                        className="overview-pdf-preview-frame"
                      >
                        <iframe
                          src={`${libraryPdfUrl}#page=1&view=FitH`}
                          title={`Preview of ${activeLibraryEntry.name}`}
                          className="overview-pdf-preview-frame"
                        />
                      </object>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-card-elevated)',
                      border: '1px solid var(--border-color)',
                      fontSize: '13px',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    The original PDF file is not available in this browser session. Saved audit results and report remain accessible below.
                  </div>
                )
              )}

              {/* Saved Text Preview for Text Audits */}
              {(activeLibraryEntry.sourceType === 'text' || Boolean(activeLibraryEntry.pastedText)) && (
                activeLibraryEntry.pastedText ? (
                  <div className="overview-preview-panel">
                    <div
                      style={{
                        padding: '8px 12px',
                        borderBottom: '1px solid var(--border-subtle)',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                      }}
                    >
                      Submitted Policy Text
                    </div>
                    <div
                      className="overview-submitted-text-body"
                      tabIndex={0}
                      role="region"
                      aria-label="Submitted Policy Text"
                    >
                      {activeLibraryEntry.pastedText}
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-card-elevated)',
                      border: '1px solid var(--border-color)',
                      fontSize: '13px',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    The original pasted text is not available. Saved audit results and report remain accessible below.
                  </div>
                )
              )}
            </div>
          ) : (
            <>
          {/* Option 1: Upload a file */}
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              1. Upload a file (optional)
            </div>
            <div
              ref={dropzoneRef}
              className={`overview-dropzone ${isDragging ? 'overview-dropzone--dragging' : ''} ${file ? 'overview-dropzone--has-file' : ''}`}
              style={{ padding: '14px' }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !file && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !file) {
                  fileInputRef.current?.click()
                }
              }}
            >
              {file ? (
                <div className="overview-file-selected">
                  <div className="overview-file-icon-wrap">
                    <FileText size={24} className="overview-file-icon" />
                  </div>
                  <div className="overview-file-info">
                    <div className="overview-file-name" title={file.name}>
                      {formatReadableDocName(file.name)}
                    </div>
                    <div className="overview-file-meta">
                      {file.size > 0 && (
                        <>
                          <span>{formatFileSize(file.size)}</span>
                          <span className="overview-file-dot">•</span>
                        </>
                      )}
                      <span style={{ color: loading ? 'var(--accent-primary)' : 'var(--color-success)', fontWeight: 600 }}>
                        {loading ? 'Analyzing' : 'Ready to audit'}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm overview-file-change-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                      title="Choose a different document"
                      disabled={loading}
                    >
                      Change
                    </button>
                    {onResetFile && (
                      <button
                        type="button"
                        className="btn btn--outline-sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setLocalError('')
                          onResetFile()
                        }}
                        title="Clear selected file"
                        disabled={loading}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="overview-dropzone-prompt">
                  <div className="overview-dropzone-icon">
                    <UploadCloud size={26} />
                  </div>
                  <div className="overview-dropzone-text">
                    <strong>Click to browse</strong> or drag &amp; drop a file
                  </div>
                  <div className="overview-dropzone-hint">
                    Supports PDF, Word (.docx), text (.txt), and image (.png, .jpg) files
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Inline PDF Preview (Edge & Chrome compatible) */}
          {isSelectedPdf && pdfPreviewUrl && (
            <div className="overview-preview-panel--inline">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderBottom: showPdfPreview ? '1px solid var(--border-subtle)' : 'none',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    flex: '1 1 180px',
                    minWidth: 0,
                    overflowWrap: 'break-word',
                    wordBreak: 'normal',
                  }}
                >
                  <Eye size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                  <span>PDF Preview: {formatReadableDocName(file.name)}</span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn--outline-sm"
                    onClick={() => setShowPdfPreview((prev) => !prev)}
                  >
                    {showPdfPreview ? 'Hide Preview' : 'Show Preview'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setPdfModalOpen(true)}
                  >
                    Expand
                  </button>
                </div>
              </div>
              {showPdfPreview && (
                <div className="overview-pdf-preview-frame-wrap">
                  <object
                    data={`${pdfPreviewUrl}#page=1&view=FitH`}
                    type="application/pdf"
                    aria-label={`Preview of ${file.name}`}
                    className="overview-pdf-preview-frame"
                  >
                    <iframe
                      src={`${pdfPreviewUrl}#page=1&view=FitH`}
                      title={`Preview of ${file.name}`}
                      className="overview-pdf-preview-frame"
                    />
                  </object>
                </div>
              )}
            </div>
          )}

          {/* Option 2: Paste policy text */}
          <div className="overview-paste-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="overview-paste-policy" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                2. Or paste policy text (optional)
              </label>
              {pastedText && (
                <button
                  type="button"
                  className="btn btn--outline-sm"
                  onClick={() => {
                    setPastedText('')
                    setLocalError('')
                  }}
                  disabled={loading}
                >
                  Clear Text
                </button>
              )}
            </div>
            <textarea
              ref={pasteTextareaRef}
              id="overview-paste-policy"
              className="overview-paste-textarea"
              value={pastedText}
              onChange={(e) => {
                setPastedText(e.target.value)
                if (localError) setLocalError('')
                if (readyMessage) setReadyMessage('')
              }}
              placeholder="Paste privacy policy text here if you don't have a file..."
              rows={3}
              disabled={loading}
              style={{
                width: '100%',
                overflowY: 'auto',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.875rem',
                lineHeight: 1.5,
                resize: 'vertical',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
              <span style={{ color: isOverWordLimit ? 'var(--color-error)' : 'var(--text-muted)', fontWeight: isOverWordLimit ? 600 : 400 }}>
                {pastedWordCount.toLocaleString()} / 10,000 words
                {isOverWordLimit ? ' — exceeds 10,000-word limit' : ''}
              </span>
              {!hasFile && hasText && (
                <span style={{ color: loading ? 'var(--accent-primary)' : 'var(--color-success)', fontWeight: 600 }}>
                  {loading ? 'Analyzing' : 'Ready to audit'}
                </span>
              )}
            </div>

            {hasText && !hasFile && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <label htmlFor="overview-audit-name" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Audit Name (optional for text-only audits)
                </label>
                <input
                  ref={auditNameInputRef}
                  id="overview-audit-name"
                  type="text"
                  value={auditName}
                  onChange={(e) => {
                    setAuditName(e.target.value)
                    if (localError) setLocalError('')
                  }}
                  placeholder={appName.trim() ? `Defaults to "${appName.trim()}"` : 'e.g., Smart Home App Privacy Policy'}
                  disabled={loading}
                  className="overview-text-input"
                />
              </div>
            )}
          </div>

          {/* Step 3: Required App Name */}
          <div className="overview-entity-field-group">
            <div className="overview-entity-label-row">
              <label htmlFor="overview-app-name" className="overview-field-label">
                3. App Name <span className="overview-field-required">* (required)</span>
              </label>
            </div>
            <input
              ref={appNameInputRef}
              id="overview-app-name"
              type="text"
              required
              className="overview-text-input"
              value={appName}
              onChange={(e) => {
                setAppName(e.target.value)
                if (localError) setLocalError('')
              }}
              placeholder="e.g., Smart Home App"
              maxLength={120}
              disabled={loading}
              aria-required="true"
              aria-describedby="overview-app-name-hint"
            />
            <div id="overview-app-name-hint" className="overview-entity-hint-row">
              <span className="overview-entity-hint-text">
                Required before starting any file upload or pasted text audit.
              </span>
            </div>
          </div>

          {/* Info note when both file and pasted text are provided */}
          {hasBothInputs && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '10px 12px',
                marginBottom: '12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-card-elevated)',
                border: '1px solid var(--border-color)',
                fontSize: '12px',
                color: 'var(--text-secondary)',
              }}
            >
              <span>
                <strong style={{ color: 'var(--text-primary)' }}>Combined audit:</strong> Both{' '}
                <strong>{file.name}</strong> and your pasted text will be analyzed together, and findings will track their source.
              </span>
              <span style={{ color: loading ? 'var(--accent-primary)' : 'var(--color-success)', fontWeight: 600 }}>
                {loading ? 'Analyzing' : 'Ready to audit'}
              </span>
            </div>
          )}

          {/* Ready for another audit banner */}
          {readyMessage && !file && !pastedText && !localError && !error && !loading && (
            <div
              style={{
                padding: '8px 12px',
                marginBottom: '10px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--color-success-bg)',
                border: '1px solid var(--color-success-border)',
                color: 'var(--color-success-text)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {readyMessage}
            </div>
          )}

          {/* Error Message Alert (if any) */}
          {(localError || error) && (
            <div className="overview-upload-error" role="alert">
              <AlertCircle size={16} />
              <span>{localError || error}</span>
            </div>
          )}

          {/* Action Row */}
          <div className="overview-upload-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleStartClick}
              disabled={(!hasFile && !hasText) || isOverWordLimit || loading}
              style={{ flex: 1 }}
            >
              {loading ? (
                <>
                  <RotateCw size={15} className="spin-animation" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Play size={15} />
                  <span>{hasAnalysis ? 'Start New Audit' : 'Start Compliance Audit'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              title="Select a PDF, Word, text, or image file"
            >
              <UploadCloud size={14} />
              <span>Load File</span>
            </button>
          </div>
            </>
          )}
        </div>

        {/* Right Side: Key Audit Metrics (Statutory Coverage, Privacy Topics Found & Estimated Privacy Risk) */}
        <div ref={metricsColRef} className="overview-metrics-col">
          {/* Statutory Coverage Card */}
          <div className="card stat-card overview-metric-card">
            <div>
              <div className="stat-label">Statutory Coverage</div>
              <div className="stat-value" style={{ color: auditReady ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                {auditReady ? coveragePercent : 'Pending'}
              </div>
              <div className="stat-desc">
                {auditReady
                  ? `Share of privacy topics covered in this policy (${matchedIndicators} of ${totalIndicators} found).`
                  : 'How much of the privacy checklist is covered. Waiting for an audit to finish.'}
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="overview-metric-progress-wrap">
              <div className="overview-metric-progress-bg">
                <div
                  className="overview-metric-progress-fill"
                  style={{
                    width: auditReady && coveragePercent ? coveragePercent : '0%',
                    backgroundColor:
                      !auditReady
                        ? 'var(--border-color)'
                        : totalIndicators > 0 && matchedIndicators / totalIndicators >= 0.8
                        ? 'var(--color-success)'
                        : totalIndicators > 0 && matchedIndicators / totalIndicators >= 0.6
                        ? 'var(--color-warning)'
                        : 'var(--color-error)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Privacy Topics Found Card */}
          <div className="card stat-card overview-metric-card">
            <div>
              <div className="stat-label">Privacy Topics Found</div>
              <div
                className="stat-value"
                style={{ color: auditReady ? 'var(--color-success)' : 'var(--text-muted)' }}
              >
                {auditReady && qualityDist ? `${evidenceFoundCount} of ${totalIndicators}` : 'Pending'}
              </div>
              <div className="stat-desc">
                {auditReady && qualityDist
                  ? `We found policy text related to ${evidenceFoundCount} of the ${totalIndicators} topics checked.`
                  : 'How many privacy topics have related policy text. Waiting for an audit to finish.'}
              </div>
            </div>

            {/* Quality Distribution Badges */}
            {auditReady && qualityDist ? (
              <div className="overview-quality-pills">
                <span className="overview-quality-pill quality-strong">
                  Strong: {qualityDist.Strong || 0}
                </span>
                <span className="overview-quality-pill quality-medium">
                  Medium: {qualityDist.Medium || 0}
                </span>
                <span className="overview-quality-pill quality-weak">
                  Weak: {qualityDist.Weak || 0}
                </span>
                <span className="overview-quality-pill quality-missing">
                  Not found: {qualityDist.Missing || 0}
                </span>
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
                Audit pending — upload or select a policy to calculate
              </div>
            )}
          </div>

          {/* Separate Estimated Privacy Risk Card (based on described data-handling practices) */}
          <div className="card stat-card overview-metric-card">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div className="stat-label">Estimated Privacy Risk</div>
                {auditReady && privacyRisk && (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {!privacyRisk.insufficient && (
                      <span className={`badge ${privacyRisk.badgeClass}`}>{privacyRisk.label}</span>
                    )}
                    <span className={`badge ${privacyRisk.confidence.badgeClass}`}>
                      {privacyRisk.confidence.label}
                    </span>
                  </div>
                )}
              </div>
              <div
                className="stat-value"
                style={{
                  color: !auditReady
                    ? 'var(--text-muted)'
                    : privacyRisk?.insufficient
                    ? 'var(--text-secondary)'
                    : privacyRisk?.color || 'var(--text-muted)',
                  fontSize: auditReady && privacyRisk?.insufficient ? '1.125rem' : undefined,
                }}
              >
                {!auditReady
                  ? 'Pending'
                  : privacyRisk?.insufficient
                  ? 'Not enough information to estimate'
                  : `${privacyRisk.score} / 100`}
              </div>
              {auditReady && privacyRisk && !privacyRisk.insufficient && privacyRisk.reasons.length > 0 && (
                <div
                  role="region"
                  aria-label="Estimated privacy risk reasons"
                  tabIndex={0}
                  style={{
                    margin: '8px 0',
                    maxHeight: '112px',
                    overflowY: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    scrollbarGutter: 'stable',
                    padding: '6px 10px 6px 6px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-elevated)',
                  }}
                >
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: '18px',
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                    }}
                  >
                    {privacyRisk.reasons.map((reason, idx) => (
                      <li key={idx} style={{ marginBottom: '4px' }}>
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {auditReady && privacyRisk && privacyRisk.totalCount - privacyRisk.supportedCount > 0 && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', marginBottom: '4px' }}>
                  Information gap: {privacyRisk.totalCount - privacyRisk.supportedCount} of {privacyRisk.totalCount} topics had no clear policy text (reduces confidence only).
                </div>
              )}
              <div className="stat-desc">
                This is an estimate based on the policy text, not a finding about the app’s actual behavior or a legal decision.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Active Policy Status Banner (When Loaded) */}
      {hasAnalysis && (
        <div className="card overview-audit-summary-card no-print" style={{ marginBottom: '24px', borderLeft: '5px solid var(--accent-primary)' }}>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span className="badge badge--success" style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                    AUDIT COMPLETE • VERIFIED EVIDENCE
                  </span>
                </div>
                {/* Filename as the main document title at the top of the audit results */}
                <h2
                  style={{
                    margin: '4px 0',
                    fontSize: '20px',
                    fontWeight: 800,
                    overflowWrap: 'break-word',
                    wordBreak: 'normal',
                    lineHeight: 1.3,
                  }}
                >
                  {formatReadableDocName(displayedTitle)}
                </h2>
                {/* App name, effective date, and version */}
                <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {displayedAppName && (
                    <span className="overview-entity-result-tag">
                      <Smartphone size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                      App Name: <strong>{displayedAppName}</strong>
                    </span>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                    Effective: <strong>{extractedEffectiveDate}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={14} style={{ color: 'var(--text-muted)' }} />
                    Version: <strong>{extractedVersion}</strong>
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
                <span className={`badge ${missingIndicators === 0 ? 'badge--success' : 'badge--warning'}`} style={{ fontSize: '13px', padding: '6px 12px' }}>
                  {missingIndicators === 0
                    ? 'Fully Compliant'
                    : matchedIndicators === 0
                    ? 'No Privacy Disclosures Found'
                    : `${missingIndicators} Statutory Gaps Identified`}
                </span>
                {riskReportData && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => window.print()}
                      title="Print Privacy Risk Audit Report"
                    >
                      <Printer size={14} />
                      <span>Print Report</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => downloadAuditRiskPdf(riskReportData)}
                      title="Download Privacy Risk Audit Report as PDF"
                    >
                      <Download size={14} />
                      <span>Download PDF Report</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
            {matchedIndicators === 0 && (
              <div
                style={{
                  marginTop: '12px',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--color-warning-bg)',
                  border: '1px solid var(--color-warning-border)',
                  color: 'var(--color-warning-text)',
                  fontSize: '13px',
                }}
              >
                No relevant privacy information was found in the analyzed text. Check that you pasted or uploaded a full privacy policy.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content: If No Analysis, Show Helper Guide */}
      {!hasAnalysis ? (
        <div className="overview-empty-state card no-print" style={{ padding: '36px 24px', textAlign: 'center' }}>
          <div className="overview-empty-icon" style={{ margin: '0 auto 14px' }}>
            <ShieldCheck size={36} style={{ color: 'var(--accent-primary)' }} />
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>
            Ready to Audit Your Privacy Policy
          </h2>
          <p style={{ maxWidth: '600px', margin: '0 auto 20px', color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: '14px' }}>
            Upload any text-based PDF privacy policy using the upload area above, or load the canonical sample policy
            to examine indicator-driven evidence retrieval, statutory compliance coverage, and multi-agent verification.
          </p>
        </div>
      ) : (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Compliance Audit Workflows */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title" style={{ margin: 0 }}>Compliance Audit Workflows</h3>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                Direct access to indicator analysis, evidence retrieval, adaptive routing, and reporting tools.
              </p>
            </div>

            <div style={{ padding: '0 20px 20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginTop: '10px' }}>
                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('indicators')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <ShieldCheck size={20} style={{ color: 'var(--accent-primary)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Indicator Explorer</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Inspect 7 primary and 40 secondary indicators, verbatim quotations, and rule matches.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('evidence')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <Search size={20} style={{ color: 'var(--accent-secondary)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Evidence Explorer</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Evaluate evidence quality (Strong, Medium, Weak, Missing) with semantic FAISS search.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('tcam')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <GitBranch size={20} style={{ color: 'var(--color-warning)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>TCAM Adaptive Routing</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Task Complexity Assessment Model allocating 1, 3, or 5 agents via complexity score θ.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('agents')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <Sparkles size={20} style={{ color: 'var(--accent-primary)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Agent Analysis</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Cross-examine clauses across live verified LLM evaluators with individual score vectors.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('aggregation')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <RotateCw size={20} style={{ color: 'var(--color-success)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Aggregation &amp; Consistency</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Consensus opinion voting, contradiction detection, and cross-indicator coherence verification.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('legal')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <BookOpen size={20} style={{ color: 'var(--accent-primary)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Legal Mapping</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Bidirectional statutory article mapping, gap identification, and rectification guidance.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ padding: '16px', cursor: 'pointer', border: '1px solid var(--border-color)', background: 'var(--bg-card-elevated)' }}
                  onClick={() => onNavigate('reports')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <FileCheck size={20} style={{ color: 'var(--color-success)' }} />
                    <ArrowRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>Audit Reports</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Structured final compliance audit report with JSON, CSV, and printable PDF export.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Role-Based Agent Workflow Roster & Execution Summary */}
          <AgentRosterSection
            analysis={analysis}
            liveStatusPayload={liveAgentStatus}
            loading={loading}
            compact={true}
            onInspectIndicator={onInspectIndicator}
            onOpenAgentsView={() => onNavigate('agents')}
          />

          {/* 7 Primary Categories Compliance Grid */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>Primary Privacy Categories Compliance (A1–A7)</h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                  Statutory coverage across the 7 high-level privacy framework categories.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onNavigate('indicators')}
              >
                <span>Full Ledger</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div style={{ padding: '0 20px 20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '10px' }}>
                {categoryStats.map((cat) => (
                  <div
                    key={cat.id}
                    style={{
                      padding: '14px',
                      borderRadius: '8px',
                      background: 'var(--bg-card-elevated)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontWeight: 700, fontSize: '13px' }}>
                        {cat.id}: {cat.shortName}
                      </span>
                      <span className={`badge ${cat.rate === 100 ? 'badge--success' : cat.rate >= 70 ? 'badge--warning' : 'badge--error'}`}>
                        {cat.rate}%
                      </span>
                    </div>

                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                      {cat.piplArticle || 'PIPL Framework'} • {cat.matched} / {cat.total} indicators verified
                    </div>

                    <div style={{ width: '100%', height: '6px', borderRadius: '3px', background: 'var(--border-color)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${cat.rate}%`,
                          height: '100%',
                          background: cat.rate === 100 ? 'var(--color-success)' : cat.rate >= 70 ? 'var(--color-warning)' : 'var(--color-error)',
                          borderRadius: '3px',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Printable Privacy Risk Audit Report (shown on browser print) */}
      {riskReportData && (
        <PrintableRiskReport reportData={riskReportData} className="print-only-report" />
      )}

      {/* Expanded PDF Preview Modal */}
      <PdfViewerModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        file={isSelectedPdf ? file : libraryPdfFile}
        filename={file?.name || activeLibraryEntry?.name || ''}
        page={1}
      />
    </div>
  )
}
