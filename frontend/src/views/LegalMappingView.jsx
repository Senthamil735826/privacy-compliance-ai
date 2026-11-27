import React, { useState, useMemo } from 'react'
import {
  Scale,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Info,
  BookOpen,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import {
  SECONDARY_INDICATORS,
  PRIMARY_CATEGORIES,
  PRIMARY_MAP,
} from '../data/indicatorsData'

export function LegalMappingView({
  analysis,
  activeDocumentName,
  onNavigate,
  onSelectIndicatorForEvidence,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPrimary, setSelectedPrimary] = useState('ALL')
  const [selectedArticleFilter, setSelectedArticleFilter] = useState('ALL')
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('B7')

  // Map analysis indicators for quick lookup
  const analysisIndicatorsMap = useMemo(() => {
    if (!analysis?.indicators) return {}
    return Object.fromEntries(analysis.indicators.map((i) => [i.id, i]))
  }, [analysis])

  // Merge statutory reference data with policy analysis results
  const legalMappingData = useMemo(() => {
    return SECONDARY_INDICATORS.map((ind) => {
      const liveInd = analysisIndicatorsMap[ind.id] || ind
      const isMatched = liveInd.matched ?? false
      const evidence = liveInd.evidence || []
      const evText = evidence.length > 0 ? evidence[0].text : ''

      let complianceStatus = 'GAP_IDENTIFIED'
      if (isMatched && evText) {
        complianceStatus = liveInd.evidence_quality === 'Strong' ? 'COMPLIANT' : 'PARTIALLY_COMPLIANT'
      }

      return {
        ...ind,
        matched: isMatched,
        evidenceText: evText,
        evidenceQuality: liveInd.evidence_quality || (isMatched ? 'Medium' : 'Missing'),
        complianceStatus,
      }
    })
  }, [analysisIndicatorsMap])

  // Filtered mapping items
  const filteredData = useMemo(() => {
    return legalMappingData.filter((item) => {
      if (selectedPrimary !== 'ALL' && item.primary !== selectedPrimary) return false
      if (selectedArticleFilter !== 'ALL' && !item.piplArticle.includes(selectedArticleFilter)) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          item.id.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.piplArticle.toLowerCase().includes(q) ||
          item.piplTitle.toLowerCase().includes(q) ||
          item.legalRequirement.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [legalMappingData, selectedPrimary, selectedArticleFilter, searchQuery])

  // Statistics
  const stats = useMemo(() => {
    let compliant = 0
    let partial = 0
    let gaps = 0

    legalMappingData.forEach((item) => {
      if (item.complianceStatus === 'COMPLIANT') compliant++
      else if (item.complianceStatus === 'PARTIALLY_COMPLIANT') partial++
      else gaps++
    })

    return { compliant, partial, gaps, total: legalMappingData.length }
  }, [legalMappingData])

  const activeSelected = legalMappingData.find((i) => i.id === selectedIndicatorId) || legalMappingData[0]

  return (
    <div className="view-container">
      {/* Header Banner */}
      <div className="view-header">
        <div>
          <div className="view-header-badge">Statutory Traceability</div>
          <h1 className="view-title">Statutory Legal Provision Mapping</h1>
          <p className="view-subtitle">
            Establishes bidirectional legal traceability between privacy policy disclosures and statutory provisions
            of the Personal Information Protection Law (PIPL) across all 40 compliance indicators.
          </p>
        </div>

        {activeDocumentName && (
          <div className="doc-pill" title={`Active Policy: ${activeDocumentName}`}>
            <span className="doc-pill-dot" />
            <span className="doc-pill-name">{activeDocumentName}</span>
          </div>
        )}
      </div>

      {/* Mandatory Statutory Disclaimer Banner */}
      <div
        className="card"
        style={{
          borderLeft: '5px solid var(--accent-primary)',
          background: 'var(--bg-card-elevated)',
          marginBottom: '24px',
        }}
      >
        <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Info size={20} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong>Regulatory Auditing Assistance Notice:</strong> This mapping correlates technical policy disclosures with
            statutory requirements of the PIPL for research and compliance auditing purposes. It does not constitute formal legal
            counsel or definitive regulatory certification.
          </div>
        </div>
      </div>

      {/* Aggregate Statistics */}
      <div className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">Full Statutory Compliance</div>
          <div className="stat-value" style={{ color: 'var(--color-success)' }}>{stats.compliant}</div>
          <div className="stat-desc">Strong disclosures meeting all statutory criteria</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Partial Disclosures</div>
          <div className="stat-value" style={{ color: 'var(--color-warning)' }}>{stats.partial}</div>
          <div className="stat-desc">Disclosed but with medium or weak detail</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Statutory Compliance Gaps</div>
          <div className="stat-value" style={{ color: 'var(--color-error)' }}>{stats.gaps}</div>
          <div className="stat-desc">Missing statutory disclosure elements</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Audited Provisions</div>
          <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>{stats.total}</div>
          <div className="stat-desc">40 secondary indicators mapped to PIPL articles</div>
        </div>
      </div>

      {/* Legal Mapping Table */}
      <div className="card table-card" style={{ marginBottom: '24px' }}>
        <div
          className="card-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h3 className="card-title" style={{ margin: 0 }}>PIPL Statutory Traceability Matrix</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Select any row to inspect statutory requirements, evidence quotations, and suggested rectification.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                placeholder="Search article, indicator..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  padding: '6px 12px 6px 30px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                }}
              />
            </div>

            <select
              value={selectedPrimary}
              onChange={(e) => setSelectedPrimary(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '13px',
              }}
            >
              <option value="ALL">All Categories (A1–A7)</option>
              {PRIMARY_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.id} — {cat.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="symbolon-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>ID</th>
                <th>Indicator Name</th>
                <th>Statutory Article</th>
                <th>Category</th>
                <th>Statutory Requirement</th>
                <th>Policy Evidence Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((item) => {
                const isSelected = item.id === selectedIndicatorId
                const cat = PRIMARY_MAP[item.primary] || { shortName: item.primary }
                const statusBadge =
                  item.complianceStatus === 'COMPLIANT' ? (
                    <span className="badge badge--success">Compliant</span>
                  ) : item.complianceStatus === 'PARTIALLY_COMPLIANT' ? (
                    <span className="badge badge--warning">Partial</span>
                  ) : (
                    <span className="badge badge--error">Statutory Gap</span>
                  )

                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedIndicatorId(item.id)}
                    style={{
                      cursor: 'pointer',
                      background: isSelected ? 'var(--accent-primary-light)' : undefined,
                    }}
                  >
                    <td>
                      <code style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{item.id}</code>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                    </td>
                    <td>
                      <span className="badge badge--neutral" style={{ fontWeight: 600 }}>
                        {item.piplArticle}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {item.primary} {cat.shortName}
                      </span>
                    </td>
                    <td style={{ maxWidth: '320px' }}>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={item.legalRequirement}
                      >
                        {item.legalRequirement}
                      </div>
                    </td>
                    <td>{statusBadge}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onSelectIndicatorForEvidence) onSelectIndicatorForEvidence(item.id)
                          onNavigate('evidence')
                        }}
                      >
                        Evidence
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Indicator Legal Traceability Detail */}
      {activeSelected && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Scale size={18} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="card-title" style={{ margin: 0 }}>
                Traceability Audit Detail: {activeSelected.id} — {activeSelected.name}
              </h3>
            </div>
            <span className="badge badge--neutral" style={{ fontSize: '13px', fontWeight: 600 }}>
              {activeSelected.piplArticle}: {activeSelected.piplTitle}
            </span>
          </div>

          <div style={{ padding: '0 20px 20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Statutory Legal Requirement (PIPL)
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginTop: '6px', lineHeight: 1.5 }}>
                  {activeSelected.legalRequirement}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Suggested Rectification Action
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    color: 'var(--text-secondary)',
                    marginTop: '6px',
                    lineHeight: 1.5,
                    padding: '10px 14px',
                    borderRadius: '6px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  {activeSelected.rectification}
                </div>
              </div>
            </div>

            {/* Verbatim Policy Citation */}
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                Extracted Verbatim Policy Evidence
              </div>
              {activeSelected.evidenceText ? (
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '6px',
                    background: 'var(--bg-quote)',
                    borderLeft: '4px solid var(--accent-primary)',
                    fontSize: '13px',
                    lineHeight: 1.6,
                    color: 'var(--text-primary)',
                    fontStyle: 'italic',
                  }}
                >
                  "{activeSelected.evidenceText}"
                </div>
              ) : (
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '6px',
                    background: 'var(--color-error-bg)',
                    border: '1px solid var(--color-error-border)',
                    fontSize: '13px',
                    color: 'var(--color-error-text)',
                  }}
                >
                  <strong>Statutory Compliance Gap:</strong> No verbatim evidence addressing {activeSelected.piplArticle} was
                  identified in the uploaded policy text.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

