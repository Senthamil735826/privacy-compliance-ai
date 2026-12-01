import React, { useMemo } from 'react'
import {
  FileCheck,
  Download,
  Printer,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Scale,
  GitBranch,
  ShieldAlert,
  Info,
} from 'lucide-react'
import {
  SECONDARY_INDICATORS,
  PRIMARY_CATEGORIES,
  PRIMARY_MAP,
  calculateDeterministicTCAM,
  classifyEvidenceQuality,
  performConsistencyVerification,
} from '../data/indicatorsData'
import { SectionAuditReport } from '../components/SectionAuditReport'
import { PrintableRiskReport } from '../components/PrintableRiskReport'
import { AgentRosterSection } from '../components/AgentRosterSection'
import { estimatePrivacyRiskFromFindings } from '../data/privacyRiskEstimator'
import { buildAuditRiskReportData, downloadAuditRiskPdf } from '../data/privacyRiskReportBuilder'

export function AuditReportsView({
  analysis,
  activeDocumentName,
  activeLibraryEntry = null,
  onNavigate,
}) {
  const hasAnalysis = Boolean(analysis && Array.isArray(analysis.indicators) && analysis.indicators.length > 0)

  const privacyRisk = useMemo(() => {
    if (!hasAnalysis) return null
    return estimatePrivacyRiskFromFindings(analysis.indicators)
  }, [hasAnalysis, analysis])

  const riskReportData = useMemo(() => {
    if (!hasAnalysis) return null
    return buildAuditRiskReportData({
      analysis,
      activeDocumentName,
      activeLibraryEntry,
      privacyRisk,
    })
  }, [hasAnalysis, analysis, activeDocumentName, activeLibraryEntry, privacyRisk])

  const meta = analysis?.document?.metadata || {}

  const indicatorsMap = useMemo(() => {
    if (!analysis?.indicators) return {}
    return Object.fromEntries(analysis.indicators.map((i) => [i.id, i]))
  }, [analysis])

  const fullIndicators = useMemo(() => {
    const totalChunks = analysis?.document?.total_chunks || 10
    return SECONDARY_INDICATORS.map((ind) => {
      const live = indicatorsMap[ind.id] || ind
      const tcam = live.tcam || calculateDeterministicTCAM(live, totalChunks)
      const quality = live.evidence_quality || classifyEvidenceQuality(live, tcam)
      return {
        ...ind,
        matched: live.matched ?? false,
        evidence: live.evidence || [],
        tcam,
        evidence_quality: quality,
      }
    })
  }, [indicatorsMap, analysis])

  const consistencyReport = useMemo(() => {
    return performConsistencyVerification(fullIndicators)
  }, [fullIndicators])

  // Summary Metrics
  const summary = useMemo(() => {
    const total = fullIndicators.length
    const compliant = fullIndicators.filter((i) => i.matched).length
    const gaps = total - compliant
    const coverage = total > 0 ? ((compliant / total) * 100).toFixed(1) : 0

    let strong = 0, medium = 0, weak = 0, missing = 0
    let b1 = 0, b3 = 0, b5 = 0

    fullIndicators.forEach((i) => {
      if (i.evidence_quality === 'Strong') strong++
      else if (i.evidence_quality === 'Medium') medium++
      else if (i.evidence_quality === 'Weak') weak++
      else missing++

      if (i.tcam.evaluator_count === 1) b1++
      else if (i.tcam.evaluator_count === 3) b3++
      else if (i.tcam.evaluator_count === 5) b5++
    })

    return {
      total,
      compliant,
      gaps,
      coverage,
      quality: { strong, medium, weak, missing },
      budgets: { b1, b3, b5 },
    }
  }, [fullIndicators])

  // Primary Category Scorecard
  const primaryScores = useMemo(() => {
    return PRIMARY_CATEGORIES.map((cat) => {
      const secList = fullIndicators.filter((i) => i.primary === cat.id)
      const matched = secList.filter((i) => i.matched).length
      const total = secList.length
      const pct = total > 0 ? Math.round((matched / total) * 100) : 0
      return { ...cat, matched, total, pct }
    })
  }, [fullIndicators])

  // Export JSON
  function handleExportJSON() {
    const reportData = {
      project: 'Privacy Compliance AI',
      generated_at: new Date().toISOString(),
      policy: {
        filename: activeDocumentName || 'sample_privacy_policy.pdf',
        metadata: meta,
        total_pages: analysis?.document?.total_pages || 2,
        total_chunks: analysis?.document?.total_chunks || 10,
      },
      compliance_summary: summary,
      primary_categories: primaryScores,
      secondary_indicators: fullIndicators.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.primary,
        pipl_article: i.piplArticle,
        matched: i.matched,
        evidence_quality: i.evidence_quality,
        tcam: {
          complexity_score: i.tcam.complexity_score,
          evaluator_count: i.tcam.evaluator_count,
          inherent_difficulty: i.tcam.inherent_difficulty,
          evidence_recall: i.tcam.evidence_recall,
          evidence_dispersion: i.tcam.evidence_dispersion,
          semantic_ambiguity: i.tcam.semantic_ambiguity,
        },
        evidence: i.evidence.map((e) => e.text),
      })),
      consistency_audit: consistencyReport,
    }

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `privacy_compliance_report_${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Export CSV
  function handleExportCSV() {
    const headers = [
      'Indicator_ID',
      'Indicator_Name',
      'Category_ID',
      'PIPL_Article',
      'Compliance_Status',
      'Evidence_Quality',
      'TCAM_Complexity_Theta',
      'TCAM_Budget_Agents',
      'Evidence_Text'
    ]

    const rows = fullIndicators.map((i) => {
      const evText = i.evidence?.[0]?.text ? `"${i.evidence[0].text.replace(/"/g, '""')}"` : '""'
      return [
        i.id,
        `"${i.name}"`,
        i.primary,
        `"${i.piplArticle}"`,
        i.matched ? 'Compliant' : 'Non-Compliant',
        i.evidence_quality,
        i.tcam.complexity_score,
        i.tcam.evaluator_count,
        evText
      ].join(',')
    })

    const csvContent = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `privacy_compliance_indicators_${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Native Print
  function handlePrint() {
    window.print()
  }

  function handleDownloadPdf() {
    if (riskReportData) {
      downloadAuditRiskPdf(riskReportData)
    }
  }

  if (!hasAnalysis) {
    return (
      <div className="view-container audit-report-container">
        <div className="view-header no-print">
          <div>
            <div className="view-header-badge">Statutory Audit Deliverable</div>
            <h1 className="view-title">Audit Reports</h1>
            <p className="view-subtitle">
              Generate a printable and downloadable PDF Privacy Risk Audit Report from any completed audit.
            </p>
          </div>
        </div>
        <div className="card overview-empty-state" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <div className="overview-empty-icon" style={{ margin: '0 auto 14px' }}>
            <FileCheck size={36} style={{ color: 'var(--accent-primary)' }} />
          </div>
          <h3 className="overview-empty-title">No Completed Audit Loaded</h3>
          <p className="overview-empty-desc" style={{ maxWidth: '540px', margin: '0 auto 20px' }}>
            Complete an audit in Overview or open a saved audit from Policy Library to view, print, or download its PDF report.
          </p>
          <div className="overview-empty-actions" style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--primary" onClick={() => onNavigate('overview')}>
              <span>Go to Overview</span>
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => onNavigate('library')}>
              <span>Open Policy Library</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="view-container audit-report-container">
      {/* Header Banner */}
      <div className="view-header no-print">
        <div>
          <div className="view-header-badge">Statutory Audit Deliverable</div>
          <h1 className="view-title">Privacy Risk &amp; Compliance Audit Report</h1>
          <p className="view-subtitle">
            Clean, printable, and downloadable PDF risk report plus full statutory compliance breakdown based strictly on submitted material.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportCSV}
            title="Download full indicator matrix as CSV"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportJSON}
            title="Download complete structured audit JSON"
          >
            <FileText size={14} />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handlePrint}
            title="Print Privacy Risk Audit Report"
          >
            <Printer size={14} />
            <span>Print Report</span>
          </button>

          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={handleDownloadPdf}
            title="Download clean PDF Privacy Risk Report"
          >
            <Download size={14} />
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {/* Primary Printable & Downloadable 5-Section Privacy Risk Report */}
      {riskReportData && (
        <div className="card" style={{ marginBottom: '24px', padding: '24px' }}>
          <PrintableRiskReport reportData={riskReportData} />
        </div>
      )}

      {/* Printable Report Header */}
      <div className="card report-meta-card no-print" style={{ marginBottom: '24px' }}>
        <div style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-primary)', marginBottom: '4px' }}>
                STATUTORY COMPLIANCE BREAKDOWN
              </div>
              <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 800 }}>
                {riskReportData?.auditName || activeDocumentName || 'Privacy Policy Audit'}
              </h2>
              {riskReportData?.profile?.appName && (
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  App Name: <strong>{riskReportData.profile.appName}</strong>
                </div>
              )}
            </div>

            <div style={{ textAlign: 'right' }}>
              <span className={`badge ${summary.gaps === 0 ? 'badge--success' : 'badge--warning'}`} style={{ fontSize: '14px', padding: '6px 14px' }}>
                {summary.gaps === 0 ? 'Fully Compliant' : 'Conditional — Statutory Gaps Identified'}
              </span>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                Audit Date: {riskReportData?.auditDate}
              </div>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '20px 0' }} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
            {riskReportData?.profile?.version && (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Version</div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{riskReportData.profile.version}</div>
              </div>
            )}
            {riskReportData?.profile?.policyDate && (
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Policy Date</div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{riskReportData.profile.policyDate}</div>
              </div>
            )}
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pages Extracted</div>
              <div style={{ fontSize: '14px', fontWeight: 600 }}>{analysis?.document?.total_pages ?? 0} Pages</div>
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Indexed Chunks</div>
              <div style={{ fontSize: '14px', fontWeight: 600 }}>{analysis?.document?.total_chunks ?? 0} Chunks</div>
            </div>
          </div>
        </div>
      </div>

      {/* Executive Scorecard Grid */}
      <div className="stat-grid no-print" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">Statutory Coverage</div>
          <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>{summary.coverage}%</div>
          <div className="stat-desc">{summary.compliant} of {summary.total} indicators verified</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Privacy Topics Found</div>
          <div className="stat-value" style={{ color: 'var(--color-success)' }}>
            {summary.quality.strong + summary.quality.medium + summary.quality.weak} of {summary.total}
          </div>
          <div className="stat-desc">
            We found policy text related to {summary.quality.strong + summary.quality.medium + summary.quality.weak} of the {summary.total} topics checked.
            {' '}({summary.quality.strong} Strong, {summary.quality.medium} Medium, {summary.quality.weak} Weak, {summary.quality.missing} Not found)
          </div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">TCAM Agent Budgets</div>
          <div className="stat-value" style={{ color: 'var(--color-warning)' }}>
            {summary.budgets.b1} / {summary.budgets.b3} / {summary.budgets.b5}
          </div>
          <div className="stat-desc">Allocated 1-agent / 3-agent / 5-agent evaluators</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Consistency Verification</div>
          <div
            className="stat-value"
            style={{ color: consistencyReport.allConsistent ? 'var(--color-success)' : 'var(--color-error)' }}
          >
            {consistencyReport.passedChecks} / {consistencyReport.totalChecks}
          </div>
          <div className="stat-desc">Cross-indicator coherence rules satisfied</div>
        </div>
      </div>

      {/* Role-Based Agent Workflow Summary in Audit Reports */}
      <div className="no-print" style={{ marginBottom: '24px' }}>
        <AgentRosterSection
          analysis={analysis}
          compact={true}
          onOpenAgentsView={() => onNavigate && onNavigate('agents')}
        />
      </div>

      {/* 7 Primary Categories Breakdown */}
      <div className="card no-print" style={{ marginBottom: '24px' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ margin: 0 }}>7 Primary Indicator Categories Assessment</h3>
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '10px' }}>
            {primaryScores.map((cat) => (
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
                  <span className={`badge ${cat.pct === 100 ? 'badge--success' : cat.pct >= 70 ? 'badge--warning' : 'badge--error'}`}>
                    {cat.pct}%
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  {cat.piplArticle} • {cat.matched} / {cat.total} secondary indicators satisfied
                </div>
                <div style={{ width: '100%', height: '6px', borderRadius: '3px', background: 'var(--border-color)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${cat.pct}%`,
                      height: '100%',
                      background: cat.pct === 100 ? 'var(--color-success)' : cat.pct >= 70 ? 'var(--color-warning)' : 'var(--color-error)',
                      borderRadius: '3px',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full 40-Indicator Statutory Audit Table */}
      <div className="card table-card no-print" style={{ marginBottom: '24px' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ margin: 0 }}>40 Secondary Indicators Detailed Audit Ledger</h3>
        </div>

        <div className="table-responsive">
          <table className="symbolon-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>ID</th>
                <th>Indicator Name</th>
                <th>Category</th>
                <th>PIPL Article</th>
                <th>Evidence Quality</th>
                <th>TCAM Complexity θ</th>
                <th>Assigned Budget</th>
                <th>Audit Posture</th>
              </tr>
            </thead>
            <tbody>
              {fullIndicators.map((ind) => {
                const cat = PRIMARY_MAP[ind.primary] || { shortName: ind.primary }
                const qualityBadgeClass =
                  ind.evidence_quality === 'Strong'
                    ? 'badge--success'
                    : ind.evidence_quality === 'Medium'
                    ? 'badge--neutral'
                    : ind.evidence_quality === 'Weak'
                    ? 'badge--warning'
                    : 'badge--error'

                return (
                  <tr key={ind.id}>
                    <td>
                      <code style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{ind.id}</code>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ind.name}</div>
                    </td>
                    <td>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {ind.primary} {cat.shortName}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge--neutral" style={{ fontSize: '11px' }}>
                        {ind.piplArticle}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${qualityBadgeClass}`}>{ind.evidence_quality}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>{ind.tcam.complexity_score.toFixed(4)}</span>
                    </td>
                    <td>
                      <span className="badge badge--neutral">
                        {ind.tcam.evaluator_count} Agent{ind.tcam.evaluator_count > 1 ? 's' : ''}
                      </span>
                    </td>
                    <td>
                      {ind.matched ? (
                        <span className="badge badge--success">Disclosed</span>
                      ) : (
                        <span className="badge badge--error">Gap Identified</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rectification & Risk Roadmap */}
      <div className="card no-print" style={{ marginBottom: '24px' }}>
        <div className="card-header">
          <h3 className="card-title" style={{ margin: 0 }}>Statutory Gap Rectification Roadmap</h3>
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '10px' }}>
            {fullIndicators
              .filter((i) => !i.matched)
              .map((gap) => (
                <div
                  key={gap.id}
                  style={{
                    padding: '12px 16px',
                    borderRadius: '6px',
                    background: 'var(--bg-card-elevated)',
                    border: '1px solid var(--color-error-border)',
                    borderLeft: '4px solid var(--color-error)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: '14px' }}>
                      {gap.id}: {gap.name}
                    </span>
                    <span className="badge badge--error">{gap.piplArticle}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {gap.legalRequirement}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '6px' }}>
                    <strong>Recommended Rectification:</strong> {gap.rectification}
                  </div>
                </div>
              ))}

            {fullIndicators.filter((i) => !i.matched).length === 0 && (
              <div style={{ padding: '16px', color: 'var(--color-success)', textAlign: 'center' }}>
                <CheckCircle2 size={24} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }} />
                All 40 statutory indicators contain verified policy evidence disclosures.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section-by-Section Policy Report */}
      {analysis?.indicators?.length > 0 && (
        <div className="no-print">
          <SectionAuditReport analysis={analysis} filename={activeDocumentName} />
        </div>
      )}
    </div>
  )
}

