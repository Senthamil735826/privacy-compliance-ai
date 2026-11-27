import React, { useState, useMemo } from 'react'
import {
  Layers,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Info,
  Clock,
  UserCheck,
  RefreshCw,
  ExternalLink,
  GitBranch,
} from 'lucide-react'
import {
  SECONDARY_INDICATORS,
  PRIMARY_MAP,
  performConsistencyVerification,
} from '../data/indicatorsData'

export function AggregationConsistencyView({
  analysis,
  activeDocumentName,
  onNavigate,
  onSelectIndicatorForAgent,
}) {
  const [activeTab, setActiveTab] = useState('consistency') // 'consistency' | 'ira'

  // Map indicators for quick lookup
  const indicatorsList = useMemo(() => {
    if (!analysis?.indicators) {
      return SECONDARY_INDICATORS.map((ind) => ({
        ...ind,
        matched: false,
        evidence: [],
      }))
    }
    return analysis.indicators
  }, [analysis])

  // Run Consistency Verification across all indicators
  const consistencyReport = useMemo(() => {
    return performConsistencyVerification(indicatorsList)
  }, [indicatorsList])

  // Calculate IRA consensus statistics
  const consensusSummary = useMemo(() => {
    const matchedCount = indicatorsList.filter((i) => i.matched).length
    const unmatchedCount = indicatorsList.length - matchedCount
    const coverage = indicatorsList.length > 0 ? ((matchedCount / indicatorsList.length) * 100).toFixed(1) : 0

    return {
      totalIndicators: indicatorsList.length,
      matchedCount,
      unmatchedCount,
      coverage,
      consistencyConflicts: consistencyReport.conflictCount,
      humanReviewRequiredCount: consistencyReport.conflictCount > 0 ? consistencyReport.conflictCount : 0,
    }
  }, [indicatorsList, consistencyReport])

  return (
    <div className="view-container">
      {/* Header Banner */}
      <div className="view-header">
        <div>
          <div className="view-header-badge">Consensus &amp; Consistency Verification</div>
          <h1 className="view-title">Aggregation &amp; Consistency Verification</h1>
          <p className="view-subtitle">
            Combines multi-agent opinion consensus with statutory cross-indicator consistency verification to detect
            contradictory clauses, unauthorized disclosures, and conflicting agent rationales.
          </p>
        </div>

        {activeDocumentName && (
          <div className="doc-pill" title={`Active Policy: ${activeDocumentName}`}>
            <span className="doc-pill-dot" />
            <span className="doc-pill-name">{activeDocumentName}</span>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'consistency' ? 'btn--primary' : 'btn--secondary'} btn--sm`}
          onClick={() => setActiveTab('consistency')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ShieldAlert size={14} />
          <span>Cross-Indicator Consistency Engine</span>
          <span className="badge badge--neutral" style={{ marginLeft: '4px' }}>
            {consistencyReport.conflictCount} Conflict{consistencyReport.conflictCount !== 1 ? 's' : ''}
          </span>
        </button>

        <button
          type="button"
          className={`btn ${activeTab === 'ira' ? 'btn--primary' : 'btn--secondary'} btn--sm`}
          onClick={() => setActiveTab('ira')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Layers size={14} />
          <span>Iterative Robust Aggregation (IRA)</span>
          <span className="badge badge--warning" style={{ marginLeft: '4px' }}>
            Phase 1 Active / IRA Roadmap
          </span>
        </button>
      </div>

      {/* Aggregate Overview Metrics */}
      <div className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">Verification Health</div>
          <div
            className="stat-value"
            style={{
              color: consistencyReport.allConsistent ? 'var(--color-success)' : 'var(--color-warning)',
            }}
          >
            {consistencyReport.passedChecks} / {consistencyReport.totalChecks}
          </div>
          <div className="stat-desc">Statutory coherence checks satisfied</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Detected Conflicts</div>
          <div
            className="stat-value"
            style={{
              color: consistencyReport.conflictCount > 0 ? 'var(--color-error)' : 'var(--color-success)',
            }}
          >
            {consistencyReport.conflictCount}
          </div>
          <div className="stat-desc">Cross-clause or statutory logical gaps</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Human Review Required</div>
          <div
            className="stat-value"
            style={{
              color: consistencyReport.conflictCount > 0 ? 'var(--color-warning)' : 'var(--color-success)',
            }}
          >
            {consistencyReport.conflictCount > 0 ? `${consistencyReport.conflictCount} Indicators` : 'None'}
          </div>
          <div className="stat-desc">Escalated due to material contradiction</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Framework Coverage</div>
          <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>
            {consensusSummary.coverage}%
          </div>
          <div className="stat-desc">{consensusSummary.matchedCount} of 40 indicators disclosed</div>
        </div>
      </div>

      {/* TAB 1: Consistency Verification View */}
      {activeTab === 'consistency' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Methodological Context Card */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Info size={18} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="card-title" style={{ margin: 0 }}>Cross-Indicator Consistency Methodology (Module G)</h3>
            </div>
            <div style={{ padding: '0 20px 20px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              In privacy policy auditing, individual clauses may appear compliant in isolation but contradict other provisions.
              The Consistency Verification Engine cross-examines dependent indicator pairs (e.g. data collection vs. purpose restriction,
              retention duration vs. security purging, third-party sharing vs. explicit consent) to flag statutory deficiencies
              before finalizing compliance ratings.
            </div>
          </div>

          {/* Consistency Checks Results List */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title" style={{ margin: 0 }}>Automated Statutory Coherence Audit Results</h3>
            </div>

            <div style={{ padding: '0 20px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {consistencyReport.results.map((check) => {
                const isPassed = check.passed
                const borderLeftColor = isPassed
                  ? 'var(--color-success)'
                  : check.severity === 'CRITICAL'
                  ? 'var(--color-error)'
                  : 'var(--color-warning)'

                return (
                  <div
                    key={check.id}
                    style={{
                      padding: '16px 20px',
                      borderRadius: '8px',
                      background: 'var(--bg-card-elevated)',
                      border: '1px solid var(--border-color)',
                      borderLeft: `5px solid ${borderLeftColor}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {isPassed ? (
                          <CheckCircle2 size={18} style={{ color: 'var(--color-success)' }} />
                        ) : (
                          <AlertTriangle size={18} style={{ color: borderLeftColor }} />
                        )}
                        <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                          {check.id}: {check.name}
                        </h4>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span className="badge badge--neutral">
                          Cross-Pair: {check.indicatorPair.join(' ↔ ')}
                        </span>
                        <span
                          className={`badge ${
                            isPassed
                              ? 'badge--success'
                              : check.severity === 'CRITICAL'
                              ? 'badge--error'
                              : 'badge--warning'
                          }`}
                        >
                          {check.status}
                        </span>
                      </div>
                    </div>

                    <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--text-muted)' }}>
                      <strong>Statutory Coherence Rule:</strong> {check.rule}
                    </div>

                    <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                      <strong>Audit Finding:</strong> {check.reason}
                    </div>

                    {check.recommendation && (
                      <div
                        style={{
                          marginTop: '12px',
                          padding: '10px 14px',
                          borderRadius: '6px',
                          background: 'var(--bg-subtle)',
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.5,
                        }}
                      >
                        <strong>Suggested Rectification:</strong> {check.recommendation}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Iterative Robust Aggregation (IRA) View */}
      {activeTab === 'ira' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Honest Status Callout */}
          <div
            className="card"
            style={{
              borderLeft: '5px solid var(--color-warning)',
              background: 'var(--bg-card-elevated)',
            }}
          >
            <div style={{ padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <AlertTriangle size={20} style={{ color: 'var(--color-warning)' }} />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  Implementation Status: Consensus Aggregator Active / Formal IRA in Development
                </h3>
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Per research guidelines, we do not misrepresent simple voting as Iterative Robust Aggregation (IRA).
                The backend currently runs our audited <strong>ConsensusAggregator</strong> with transparent failure
                isolation, contradiction detection, and tie penalization. Full multi-round iterative refinement and cross-agent
                critique protocols are in active engineering development.
              </p>
            </div>
          </div>

          {/* Active Aggregator Protocol Details */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title" style={{ margin: 0 }}>Active Consensus Protocol Specification</h3>
            </div>

            <div style={{ padding: '0 20px 20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '10px' }}>
                <div style={{ padding: '14px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>1. Fault Isolation</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Evaluator network timeouts or credit balance outages are excluded from the voting denominator and reported
                    separately with diagnostic error codes.
                  </p>
                </div>

                <div style={{ padding: '14px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>2. Contradiction Detection</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    When evaluators produce an equal split between Compliant and Non-Compliant, the finding is marked
                    <code>inconclusive</code>, confidence is penalized by 50%, and human review is flagged.
                  </p>
                </div>

                <div style={{ padding: '14px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>3. Planned IRA Refinement</h4>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Upcoming iterative passes will pass opposing agent rationales back into prompt contexts for round-2 cross-examination
                    before computing final consensus vectors.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

