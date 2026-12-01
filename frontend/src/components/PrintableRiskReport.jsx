import { buildProfileRows } from '../data/privacyRiskReportBuilder'

function getRiskBadgeStyle(level) {
  if (level === 'High') {
    return {
      color: '#b91c1c',
      backgroundColor: '#fef2f2',
      border: '1px solid #fecaca',
    }
  }
  if (level === 'Medium') {
    return {
      color: '#b45309',
      backgroundColor: '#fffbeb',
      border: '1px solid #fde68a',
    }
  }
  return {
    color: '#15803d',
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
  }
}

export function PrintableRiskReport({ reportData, className = '' }) {
  if (!reportData) return null

  const {
    auditName,
    auditDate,
    profile,
    estimatedRisk,
    riskFindings,
    agentVerification,
    conclusion,
    disclaimer,
  } = reportData

  const profileRows = buildProfileRows(profile)

  return (
    <article className={`privacy-risk-report-sheet ${className}`.trim()}>
      {/* Report Header */}
      <header className="report-sheet-header">
        <div className="report-sheet-kicker">Privacy Compliance AI • Privacy Risk Audit Report</div>
        <h2 className="report-sheet-title">{auditName}</h2>
        <div className="report-sheet-meta">
          <span>
            <strong>Audit Name:</strong> {auditName}
          </span>
          <span>
            <strong>Audit Date:</strong> {auditDate}
          </span>
        </div>
      </header>

      {/* 1. Company and App Profile */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">1. Company and App Profile</h3>
        {profileRows.length > 0 ? (
          <dl className="report-profile-grid">
            {profileRows.map((row) => (
              <div key={row.label} className="report-profile-row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="report-sheet-muted">
            No app name, document title, policy date, or version details were found in the submitted material.
          </p>
        )}
      </section>

      {/* 2. Estimated Privacy Risk */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">2. Estimated Privacy Risk</h3>
        <div className="report-risk-summary-box">
          <div className="report-risk-summary-top">
            <div>
              {estimatedRisk.insufficient ? (
                <div className="report-risk-score-text">Not enough information to estimate</div>
              ) : (
                <div className="report-risk-score-text">
                  <span>{estimatedRisk.score} / 100</span>
                  <span
                    className="report-risk-pill"
                    style={getRiskBadgeStyle(estimatedRisk.label)}
                  >
                    {estimatedRisk.label} Risk
                  </span>
                </div>
              )}
            </div>
            <span className="report-confidence-pill">
              {estimatedRisk.confidenceLabel} ({estimatedRisk.supportedCount} of {estimatedRisk.totalCount} topics)
            </span>
          </div>
          {estimatedRisk.infoGapCount > 0 && (
            <p className="report-sheet-muted" style={{ marginTop: '8px', marginBottom: 0 }}>
              Information gap: {estimatedRisk.infoGapCount} of {estimatedRisk.totalCount} topics had no clear policy text (reduces confidence only).
            </p>
          )}
        </div>
      </section>

      {/* 3. Risk Findings */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">3. Risk Findings</h3>
        {riskFindings.length > 0 ? (
          <div className="report-findings-list">
            {riskFindings.map((finding, idx) => (
              <div key={finding.id || idx} className="report-finding-item">
                <div className="report-finding-header">
                  <div className="report-finding-title">
                    {idx + 1}. {finding.topic} {finding.id ? `(${finding.id})` : ''}
                  </div>
                  <div className="report-finding-badges">
                    <span
                      className="report-risk-pill"
                      style={getRiskBadgeStyle(finding.riskLevel)}
                    >
                      {finding.riskLevel} Risk
                    </span>
                    <span className="report-metric-pill">
                      Likelihood: {finding.likelihoodLabel}
                    </span>
                    <span className="report-metric-pill">
                      Impact: {finding.impactLabel}
                    </span>
                  </div>
                </div>
                {finding.reason && (
                  <p className="report-finding-reason">{finding.reason}</p>
                )}
                {finding.excerpt && (
                  <blockquote className="report-finding-excerpt">
                    "{finding.excerpt}"
                  </blockquote>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="report-sheet-muted">
            {estimatedRisk.insufficient
              ? 'Not enough supporting policy text was found to list detailed risk findings.'
              : 'No elevated privacy risk practices were identified in the matched policy excerpts.'}
          </p>
        )}
      </section>

      {/* 4. Role-Based Agent & Evidence Verification */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">4. Role-Based Agent &amp; Evidence Verification</h3>
        <div className="report-agent-verification-box">
          <div className="report-agent-metrics">
            <span>
              <strong>Deterministic Rules:</strong> {agentVerification?.deterministicChecked ?? 40} checked
            </span>
            <span>
              <strong>Evidence Verifier:</strong> {agentVerification?.verifiedQuotes ?? 0}/{agentVerification?.totalQuotes ?? 0} quotes verified
            </span>
            <span>
              <strong>Live AI Consensus:</strong> {agentVerification?.aiReviewedCount ?? 0} indicator(s) ({(agentVerification?.aiReviewedCategories || []).length}/7 categories)
            </span>
            <span>
              <strong>Disagreements:</strong> {agentVerification?.disagreementsCount ?? 0}
            </span>
          </div>
          <p className="report-sheet-paragraph" style={{ marginTop: '6px', marginBottom: '4px' }}>
            {agentVerification?.summaryText}
          </p>
          {agentVerification?.realProvidersUsed?.length > 0 && (
            <p className="report-sheet-muted" style={{ margin: '2px 0' }}>
              <strong>Operational Providers:</strong> {agentVerification.realProvidersUsed.join(', ')}
            </p>
          )}
          {agentVerification?.unavailableProviders?.length > 0 && (
            <p className="report-sheet-muted" style={{ margin: '2px 0' }}>
              <strong>Unavailable Providers:</strong> {agentVerification.unavailableProviders.join(', ')}
            </p>
          )}
        </div>
      </section>

      {/* 5. Conclusion and Recommendation */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">5. Conclusion and Recommendation</h3>
        <p className="report-sheet-paragraph">{conclusion}</p>
      </section>

      {/* 6. Disclaimer */}
      <section className="report-sheet-section">
        <h3 className="report-sheet-heading">6. Disclaimer</h3>
        <div className="report-disclaimer-box">{disclaimer}</div>
      </section>
    </article>
  )
}
