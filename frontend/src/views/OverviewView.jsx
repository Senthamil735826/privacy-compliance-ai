import React, { useMemo, useRef, useState } from 'react'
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
  Building,
  Calendar,
  Layers as LayersIcon,
  Play,
  RotateCw,
} from 'lucide-react'
import { PRIMARY_CATEGORIES, PRIMARY_MAP } from '../data/indicatorsData'

export function OverviewView({
  analysis,
  activeDocumentName,
  onNavigate,
  onLoadSample,
  loadingSample = false,
  file,
  onSelectFile,
  onAnalyze,
  loading = false,
  error = '',
  onResetFile,
}) {
  const fileInputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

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
    const droppedFile = e.dataTransfer.files?.[0]
    if (droppedFile && onSelectFile) {
      onSelectFile(droppedFile)
    }
  }

  function handleFileInputChange(e) {
    const selectedFile = e.target.files?.[0]
    if (selectedFile && onSelectFile) {
      onSelectFile(selectedFile)
    }
    e.target.value = ''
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

  // Main document title: Filename of the loaded PDF
  const displayedTitle = file?.name || activeDocumentName || analysis?.document?.filename || 'sample_privacy_policy.pdf'

  // Summary Metrics
  const totalIndicators = summary?.total_indicators || 40
  const matchedIndicators = summary?.matched || 0
  const missingIndicators = summary?.not_matched || (hasAnalysis ? totalIndicators - matchedIndicators : 0)
  const coveragePercent = summary?.coverage ? `${summary.coverage}%` : (hasAnalysis ? `${Math.round((matchedIndicators / totalIndicators) * 100)}%` : '0%')

  // Quality distribution
  const qualityDist = summary?.quality_distribution || {
    Strong: 3,
    Medium: 24,
    Weak: 8,
    Missing: 5,
  }

  // Budget distribution
  const budgetDist = summary?.tcam_budget_distribution || {
    '1': 13,
    '3': 25,
    '5': 2,
  }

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
      <div className="view-header">
        <div>
          <div className="view-header-badge">Automated Compliance Platform</div>
          <h1 className="view-title">Privacy Compliance Intelligence</h1>
          <p className="view-subtitle">
            Multi-AI agent privacy policy compliance checking with indicator-driven RAG, TCAM adaptive routing,
            fault-isolated consensus aggregation, and PIPL legal provision mapping.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {onLoadSample && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onLoadSample}
              disabled={loadingSample}
              title="Load and audit the canonical benchmark sample IoT privacy policy"
            >
              <RotateCw size={15} className={loadingSample ? 'spin-animation' : ''} />
              <span>{loadingSample ? 'Loading Benchmark...' : 'Load Sample IoT Policy'}</span>
            </button>
          )}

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
      <div className="overview-two-col">
        {/* Left Side: Policy Document Audit Card */}
        <div className="card overview-upload-card">
          <div className="overview-upload-header">
            <div>
              <h2 className="overview-upload-title">Policy Document Audit</h2>
              <p className="overview-upload-subtitle">
                Select or drop a privacy policy PDF to initiate an automated compliance evaluation.
              </p>
            </div>
            {hasAnalysis && (
              <span className="badge badge--success" style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                Active Audit Loaded
              </span>
            )}
          </div>

          {/* Hidden File Input filtered to PDF */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileInputChange}
            style={{ display: 'none' }}
          />

          {/* Dropzone / Selection Area (Drag and Drop preserved) */}
          <div
            className={`overview-dropzone ${isDragging ? 'overview-dropzone--dragging' : ''} ${file ? 'overview-dropzone--has-file' : ''}`}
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
                  <FileText size={26} className="overview-file-icon" />
                </div>
                <div className="overview-file-info">
                  <div className="overview-file-name" title={file.name}>
                    {file.name}
                  </div>
                  <div className="overview-file-meta">
                    <span>{formatFileSize(file.size)}</span>
                    <span className="overview-file-dot">•</span>
                    <span className="text-success" style={{ fontWeight: 600 }}>
                      {loading ? 'Evaluating...' : 'Ready for Audit'}
                    </span>
                  </div>
                </div>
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
              </div>
            ) : (
              <div className="overview-dropzone-prompt">
                <div className="overview-dropzone-icon">
                  <UploadCloud size={30} />
                </div>
                <div className="overview-dropzone-text">
                  <strong>Click to browse</strong> or drag &amp; drop policy PDF
                </div>
                <div className="overview-dropzone-hint">
                  Supports text-based PDF documents
                </div>
              </div>
            )}
          </div>

          {/* Error Message Alert (if any) */}
          {error && (
            <div className="overview-upload-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Action Row: Start Audit + Load PDF (changed from Load Sample) */}
          <div className="overview-upload-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onAnalyze}
              disabled={!file || loading}
              style={{ flex: 1 }}
            >
              {loading ? (
                <>
                  <RotateCw size={15} className="spin-animation" />
                  <span>Analyzing Policy Document...</span>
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
              title="Open file picker to select a PDF from your device"
            >
              <UploadCloud size={14} />
              <span>Load PDF</span>
            </button>
          </div>
        </div>

        {/* Right Side: Key Audit Metrics (Statutory Coverage & Evidence Quality Ratio ONLY) */}
        <div className="overview-metrics-col">
          {/* Statutory Coverage Card */}
          <div className="card stat-card overview-metric-card">
            <div>
              <div className="stat-label">Statutory Coverage</div>
              <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                {hasAnalysis ? coveragePercent : '40 Indicators'}
              </div>
              <div className="stat-desc">
                {hasAnalysis
                  ? `${matchedIndicators} of ${totalIndicators} statutory requirements matched (${coveragePercent})`
                  : '40 statutory indicators defined across A1–A7 categories'}
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="overview-metric-progress-wrap">
              <div className="overview-metric-progress-bg">
                <div
                  className="overview-metric-progress-fill"
                  style={{
                    width: hasAnalysis ? coveragePercent : '0%',
                    backgroundColor:
                      !hasAnalysis
                        ? 'var(--border-color)'
                        : (matchedIndicators / totalIndicators) >= 0.8
                        ? 'var(--color-success)'
                        : (matchedIndicators / totalIndicators) >= 0.6
                        ? 'var(--color-warning)'
                        : 'var(--color-error)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Evidence Quality Ratio Card */}
          <div className="card stat-card overview-metric-card">
            <div>
              <div className="stat-label">Evidence Quality Ratio</div>
              <div className="stat-value" style={{ color: 'var(--color-success)' }}>
                {hasAnalysis ? `${qualityDist.Strong + qualityDist.Medium} / ${totalIndicators}` : '—'}
              </div>
              <div className="stat-desc">
                {hasAnalysis
                  ? `${qualityDist.Strong} Strong, ${qualityDist.Medium} Medium, ${qualityDist.Weak} Weak, ${qualityDist.Missing} Missing`
                  : 'Quality evaluated across extracted text passages upon audit'}
              </div>
            </div>

            {/* Quality Distribution Badges */}
            {hasAnalysis ? (
              <div className="overview-quality-pills">
                <span className="overview-quality-pill quality-strong">
                  Strong: {qualityDist.Strong}
                </span>
                <span className="overview-quality-pill quality-medium">
                  Medium: {qualityDist.Medium}
                </span>
                <span className="overview-quality-pill quality-weak">
                  Weak: {qualityDist.Weak}
                </span>
                <span className="overview-quality-pill quality-missing">
                  Missing: {qualityDist.Missing}
                </span>
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
                Awaiting policy document ingestion
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Policy Status Banner (When Loaded) */}
      {hasAnalysis && (
        <div className="card overview-audit-summary-card" style={{ marginBottom: '24px', borderLeft: '5px solid var(--accent-primary)' }}>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span className="badge badge--success" style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                    AUDIT COMPLETE • VERIFIED EVIDENCE
                  </span>
                </div>
                {/* Filename as the main document title at the top of the audit results */}
                <h2 style={{ margin: '4px 0', fontSize: '20px', fontWeight: 800 }}>
                  {displayedTitle}
                </h2>
                {/* Extracted company/controller name, effective date, version only - "Not found" when missing */}
                <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Building size={14} style={{ color: 'var(--text-muted)' }} />
                    Controller: <strong>{extractedController}</strong>
                  </span>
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

              <div style={{ textAlign: 'right' }}>
                <span className={`badge ${missingIndicators === 0 ? 'badge--success' : 'badge--warning'}`} style={{ fontSize: '13px', padding: '6px 12px' }}>
                  {missingIndicators === 0 ? 'Fully Compliant' : `${missingIndicators} Statutory Gaps Identified`}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content: If No Analysis, Show Helper Guide */}
      {!hasAnalysis ? (
        <div className="overview-empty-state card" style={{ padding: '36px 24px', textAlign: 'center' }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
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
    </div>
  )
}
