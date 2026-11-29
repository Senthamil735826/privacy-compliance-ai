import React, { useRef, useState } from 'react'
import {
  UploadCloud,
  FileText,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Trash2,
  Search,
  Sparkles,
} from 'lucide-react'
import { StatusBadge } from '../components/StatusBadge'
import { SectionAuditReport } from '../components/SectionAuditReport'
import { PRIMARY_CATEGORIES } from '../data/indicatorsData'

export function AnalyzePolicyView({
  file,
  onSelectFile,
  onAnalyze,
  loading,
  error,
  analysis,
  onNavigate,
  onReset,
}) {
  const fileInputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

  const summary = analysis?.compliance_summary
  const hasAnalysis = Boolean(analysis && summary)

  const displayFilename = file?.name || analysis?.document?.filename || 'Uploaded Privacy Policy'
  const isSameAnalyzedDoc =
    !file?.name || !analysis?.document?.filename || file.name === analysis.document.filename
  const docMeta = isSameAnalyzedDoc ? (analysis?.document?.metadata || {}) : {}

  function getExtractedValue(val) {
    if (!val || typeof val !== 'string') return null
    const trimmed = val.trim()
    if (!trimmed || trimmed === 'Not Specified' || trimmed === 'Unknown Organization') {
      return null
    }
    return trimmed
  }

  const controllerName = getExtractedValue(docMeta.organization)
  const effectiveDate = getExtractedValue(docMeta.effective_date)
  const policyVersion = getExtractedValue(docMeta.version)

  const auditReady = hasAnalysis && !loading && isSameAnalyzedDoc
  const totalIndicators = summary?.total_indicators ?? analysis?.indicators?.length ?? 0
  const matchedCount = summary?.matched ?? 0
  const notMatchedCount = summary?.not_matched ?? 0
  const coverageDisplay =
    auditReady && summary?.coverage !== undefined && summary?.coverage !== null
      ? `${summary.coverage}%`
      : null

  const qualityDist = (() => {
    if (!auditReady) return null
    if (summary?.quality_distribution) return summary.quality_distribution
    const counts = { Strong: 0, Medium: 0, Weak: 0, Missing: 0 }
    for (const ind of analysis?.indicators || []) {
      const q = ind.evidence_quality || (ind.matched ? 'Medium' : 'Missing')
      if (counts[q] !== undefined) counts[q]++
    }
    return counts
  })()

  const evidenceFoundCount = qualityDist
    ? (qualityDist.Strong || 0) + (qualityDist.Medium || 0) + (qualityDist.Weak || 0)
    : 0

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
    const droppedFile = e.dataTransfer.files?.[0]
    if (droppedFile) {
      onSelectFile(droppedFile)
    }
  }

  function handleFileInputChange(e) {
    const selectedFile = e.target.files?.[0]
    e.target.value = ''
    if (selectedFile) {
      onSelectFile(selectedFile)
    }
  }

  function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
  }

  return (
    <div className="view-container">
      {/* Header */}
      <div className="page-header">
        <div className="page-header-content">
          <div className="page-badge">Privacy Policy Check</div>
          <h1 className="page-title">Analyze a Privacy Policy</h1>
          <p className="page-subtitle">
            This app checks a mobile app’s privacy policy. It shows what personal information the app collects, how it
            uses or shares it, and what information may be unclear or missing.
          </p>
        </div>
      </div>

      {/* Error alert if any */}
      {error && (
        <div className="alert-banner alert-banner--error" role="alert">
          <AlertCircle size={18} className="alert-banner-icon" />
          <div className="alert-banner-body">
            <strong>Analysis Interrupted:</strong> {error}
          </div>
        </div>
      )}

      {/* Shared Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        onChange={handleFileInputChange}
      />

      {/* Main Upload / Results Card */}
      {!hasAnalysis ? (
        <div className="card upload-card">
          <div
            className={`upload-dropzone ${isDragging ? 'upload-dropzone--dragging' : ''} ${
              file ? 'upload-dropzone--has-file' : ''
            }`}
            style={{ padding: '24px 20px' }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => {
              if (!file && fileInputRef.current) {
                fileInputRef.current.click()
              }
            }}
          >

            {!file ? (
              <div className="dropzone-content">
                <div className="dropzone-icon" aria-hidden="true">
                  <UploadCloud size={44} />
                </div>
                <h3 className="dropzone-heading">Drop your privacy policy PDF here</h3>
                <p className="dropzone-subheading">
                  Drag and drop a PDF file here, or{' '}
                  <button
                    type="button"
                    className="dropzone-browse-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      fileInputRef.current?.click()
                    }}
                  >
                    browse files
                  </button>
                </p>
                <div className="dropzone-hint">
                  Supports PDF privacy policy files up to 25MB.
                </div>
              </div>
            ) : (
              <div className="dropzone-file-selected" onClick={(e) => e.stopPropagation()}>
                <div className="file-preview-icon" aria-hidden="true">
                  <FileText size={32} />
                </div>
                <div className="file-preview-info">
                  <div className="file-preview-name" title={file.name}>
                    {file.name}
                  </div>
                  <div className="file-preview-meta">
                    <span>{formatFileSize(file.size)}</span>
                    <span className="meta-separator">•</span>
                    <span>Ready for evaluation</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--icon-danger"
                  onClick={onReset}
                  title="Remove selected file"
                  aria-label="Remove selected file"
                  disabled={loading}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="upload-actions-bar">
            <div className="upload-disclaimer">
              <ShieldAlert size={15} />
              <span>
                Your file is checked against 40 privacy topics to highlight what is clear and what may be missing.
              </span>
            </div>

            <div className="upload-cta-group">
              {file && !loading && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  Change File
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary btn--lg"
                onClick={onAnalyze}
                disabled={!file || loading}
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="spin-animation" />
                    <span>Checking Privacy Policy...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={18} />
                    <span>Check Privacy Policy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Analysis Complete Banner & Quick Inspection Hub */
        <div className="analysis-complete-container">
          <div className="card analysis-success-card">
            <div className="analysis-success-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div className="analysis-success-badge">
                {loading ? <Loader2 size={16} className="spin-animation" /> : <CheckCircle2 size={18} />}
                <span>{loading ? 'Updating Audit...' : 'Analysis Complete'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  <UploadCloud size={14} />
                  <span>{loading ? 'Checking...' : 'Select New PDF'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn--outline-sm"
                  onClick={onReset}
                  disabled={loading}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="analysis-summary-content">
              <div className="analysis-doc-title-row">
                <FileText size={24} className="doc-icon" />
                <div>
                  <h2 className="analysis-doc-name">{displayFilename}</h2>
                  {(effectiveDate || policyVersion) && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginTop: '6px',
                        marginBottom: '4px',
                      }}
                    >
                      {effectiveDate && (
                        <span className="badge badge--neutral">
                          Effective: {effectiveDate}
                        </span>
                      )}
                      {policyVersion && (
                        <span className="badge badge--neutral">
                          Version: {policyVersion}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="analysis-doc-caption">
                    Checked {summary?.total_indicators || 40} privacy topics in this policy.
                  </p>
                </div>
              </div>

              {/* Coverage & Evidence Quality summary */}
              <div className="analysis-stat-row">
                <div className="analysis-stat-item">
                  <span className="stat-label">Statutory Coverage</span>
                  <span
                    className={`stat-value ${auditReady ? 'stat-value--highlight' : ''}`}
                    style={!auditReady ? { color: 'var(--text-muted)' } : undefined}
                  >
                    {auditReady && coverageDisplay ? coverageDisplay : 'Pending'}
                  </span>
                  <span className="stat-note">
                    {auditReady
                      ? `Share of privacy rules covered (${matchedCount} of ${totalIndicators} found)`
                      : 'Waiting for audit to finish'}
                  </span>
                </div>
                <div className="analysis-stat-item">
                  <span className="stat-label">Privacy Topics Found</span>
                  <span
                    className={`stat-value ${auditReady ? 'stat-value--success' : ''}`}
                    style={!auditReady ? { color: 'var(--text-muted)' } : undefined}
                  >
                    {auditReady && qualityDist ? `${evidenceFoundCount} of ${totalIndicators}` : 'Pending'}
                  </span>
                  <span className="stat-note">
                    {auditReady && qualityDist
                      ? `We found policy text related to ${evidenceFoundCount} of the ${totalIndicators} topics checked. (${qualityDist.Strong || 0} Strong, ${qualityDist.Medium || 0} Medium, ${qualityDist.Weak || 0} Weak, ${qualityDist.Missing || 0} Not found)`
                      : 'Waiting for audit to finish'}
                  </span>
                </div>
                <div className="analysis-stat-item">
                  <span className="stat-label">Found in Policy</span>
                  <span
                    className={`stat-value ${auditReady ? 'stat-value--success' : ''}`}
                    style={!auditReady ? { color: 'var(--text-muted)' } : undefined}
                  >
                    {auditReady ? matchedCount : 'Pending'}
                  </span>
                  <span className="stat-note">Topics with details</span>
                </div>
                <div className="analysis-stat-item">
                  <span className="stat-label">Unclear or Missing</span>
                  <span
                    className={`stat-value ${auditReady ? 'stat-value--warning' : ''}`}
                    style={!auditReady ? { color: 'var(--text-muted)' } : undefined}
                  >
                    {auditReady ? notMatchedCount : 'Pending'}
                  </span>
                  <span className="stat-note">Topics not clearly stated</span>
                </div>
              </div>
            </div>

            {/* Direct Workflow Navigation */}
            <div className="analysis-next-steps">
              <h3 className="next-steps-title">Recommended Review Next Steps</h3>
              <div className="next-steps-grid">
                <div
                  className="next-step-card"
                  onClick={() => onNavigate('indicators')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="next-step-icon">
                    <CheckCircle2 size={20} />
                  </div>
                  <div className="next-step-body">
                    <h4 className="next-step-name">Indicator Explorer</h4>
                    <p className="next-step-desc">
                      Review all 40 indicators, inspect detected clauses vs missing requirements.
                    </p>
                  </div>
                  <ArrowRight size={16} className="next-step-arrow" />
                </div>

                <div
                  className="next-step-card"
                  onClick={() => onNavigate('evidence')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="next-step-icon next-step-icon--violet">
                    <Search size={20} />
                  </div>
                  <div className="next-step-body">
                    <h4 className="next-step-name">Evidence Explorer</h4>
                    <p className="next-step-desc">
                      Examine verbatim policy excerpts and run semantic search across chunks.
                    </p>
                  </div>
                  <ArrowRight size={16} className="next-step-arrow" />
                </div>

                <div
                  className="next-step-card"
                  onClick={() => onNavigate('agents')}
                  role="button"
                  tabIndex={0}
                >
                  <div className="next-step-icon next-step-icon--indigo">
                    <Sparkles size={20} />
                  </div>
                  <div className="next-step-body">
                    <h4 className="next-step-name">Multi-Agent Verification</h4>
                    <p className="next-step-desc">
                      Cross-examine provisions with Gemini, Groq, OpenRouter, and consensus aggregation.
                    </p>
                  </div>
                  <ArrowRight size={16} className="next-step-arrow" />
                </div>
              </div>
            </div>
          </div>

          {/* Section-by-Section Policy Report */}
          {auditReady && (
            <SectionAuditReport analysis={analysis} filename={displayFilename} />
          )}
        </div>
      )}

      {/* Collapsed Technical Details for Demonstration */}
      <details className="tcam-how-it-works card" style={{ marginTop: '20px' }}>
        <summary className="tcam-how-it-works-summary">
          <div className="tcam-how-it-works-title">
            <span>Technical details</span>
          </div>
          <span className="tcam-how-it-works-toggle">Show framework categories</span>
        </summary>
        <div className="tcam-how-it-works-body">
          <p className="guidelines-desc">
            Privacy Compliance AI audits uploaded policies against the A1–A7 statutory indicator framework ({analysis?.chunks?.length || 0} parsed chunks):
          </p>
          <div className="guidelines-grid">
            {PRIMARY_CATEGORIES.map((cat) => (
              <div key={cat.id} className="guideline-item">
                <span className="guideline-tag">{cat.id}</span>
                <strong>{cat.name}:</strong> {cat.description}
              </div>
            ))}
          </div>
        </div>
      </details>
    </div>
  )
}
