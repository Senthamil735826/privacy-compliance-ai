import React, { useState, useMemo } from 'react'
import {
  GitBranch,
  Info,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowRight,
  ExternalLink,
  Search,
  Sparkles,
  ShieldCheck,
  Cpu,
} from 'lucide-react'
import {
  SECONDARY_INDICATORS,
  PRIMARY_CATEGORIES,
  PRIMARY_MAP,
  CALIBRATED_INHERENT_DIFFICULTY,
  calculateDeterministicTCAM,
} from '../data/indicatorsData'

export function TCAMRoutingView({
  analysis,
  activeDocumentName,
  onNavigate,
  onSelectIndicatorForAgent,
}) {
  const [selectedPrimary, setSelectedPrimary] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('B7')

  // Interactive Simulator State
  const [simH, setSimH] = useState(0.40)
  const [simR, setSimR] = useState(0.65)
  const [simD, setSimD] = useState(0.20)
  const [simA, setSimA] = useState(0.25)

  // Map analysis indicators for quick lookup
  const hasAnalysis = Boolean(analysis?.indicators?.length)
  const analysisIndicatorsMap = useMemo(() => {
    if (!analysis?.indicators) return {}
    return Object.fromEntries(analysis.indicators.map((i) => [i.id, i]))
  }, [analysis])

  // Compute TCAM metrics across all 40 indicators
  const indicatorsWithTCAM = useMemo(() => {
    const totalChunks = analysis?.document?.total_chunks || 10
    return SECONDARY_INDICATORS.map((ind) => {
      const liveInd = analysisIndicatorsMap[ind.id] || ind
      // If backend already computed TCAM, prefer it; otherwise compute deterministically
      const tcam = liveInd.tcam || calculateDeterministicTCAM(liveInd, totalChunks)
      return {
        ...ind,
        matched: liveInd.matched ?? false,
        evidence: liveInd.evidence || [],
        evidence_quality: liveInd.evidence_quality || (liveInd.matched ? 'Medium' : 'Missing'),
        tcam,
      }
    })
  }, [analysisIndicatorsMap, analysis])

  // Filtered indicators for the table
  const filteredIndicators = useMemo(() => {
    return indicatorsWithTCAM.filter((ind) => {
      if (selectedPrimary !== 'ALL' && ind.primary !== selectedPrimary) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          ind.id.toLowerCase().includes(q) ||
          ind.name.toLowerCase().includes(q) ||
          ind.description.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [indicatorsWithTCAM, selectedPrimary, searchQuery])

  // Aggregate budget distribution
  const budgetStats = useMemo(() => {
    let oneAgent = 0
    let threeAgents = 0
    let fiveAgents = 0
    let totalTheta = 0

    indicatorsWithTCAM.forEach((ind) => {
      const count = ind.tcam.evaluator_count
      totalTheta += ind.tcam.complexity_score
      if (count === 1) oneAgent++
      else if (count === 3) threeAgents++
      else if (count === 5) fiveAgents++
    })

    const avgTheta = indicatorsWithTCAM.length > 0 ? (totalTheta / indicatorsWithTCAM.length).toFixed(3) : 0
    return { oneAgent, threeAgents, fiveAgents, avgTheta }
  }, [indicatorsWithTCAM])

  // Interactive Simulator Computation (Paper Eq. 18: beta = [0.4, 0.3, 0.3])
  const simScarcity = useMemo(() => {
    return Math.min(1.0, Math.max(0.0, 1.0 - (
      0.4 * simR +
      0.3 * (1.0 - simD) +
      0.3 * (1.0 - simA)
    )))
  }, [simR, simD, simA])

  const simComplexity = useMemo(() => {
    return Math.min(1.0, Math.max(0.0, 0.5 * simH + 0.5 * simScarcity))
  }, [simH, simScarcity])

  const simBudget = useMemo(() => {
    if (simComplexity >= 0.70) return { count: 5, level: 'High', color: 'var(--color-error)' }
    if (simComplexity >= 0.40) return { count: 3, level: 'Medium', color: 'var(--color-warning)' }
    return { count: 1, level: 'Low', color: 'var(--color-success)' }
  }, [simComplexity])

  const activeSelectedIndicator = indicatorsWithTCAM.find((i) => i.id === selectedIndicatorId) || indicatorsWithTCAM[0]

  return (
    <div className="view-container">
      {/* Header Banner */}
      <div className="view-header">
        <div>
          <div className="view-header-badge">Privacy Policy Check</div>
          <h1 className="view-title">Privacy Check Results</h1>
          <p className="view-subtitle">
            See which privacy topics are clearly explained, which ones may be unclear or missing, and read the policy text behind each finding.
          </p>
        </div>

        {activeDocumentName && (
          <div className="doc-pill" title={`Active Policy: ${activeDocumentName}`}>
            <span className="doc-pill-dot" />
            <span className="doc-pill-name">{activeDocumentName}</span>
          </div>
        )}
      </div>

      {/* Plain-Language Summary Overview */}
      <div className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">Clear</div>
          <div className="stat-value" style={{ color: 'var(--color-success)' }}>{budgetStats.oneAgent}</div>
          <div className="stat-desc">Topics clearly explained in the policy</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Needs Closer Review</div>
          <div className="stat-value" style={{ color: 'var(--color-warning)' }}>{budgetStats.threeAgents}</div>
          <div className="stat-desc">Topics with partial or scattered details</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Unclear or Missing</div>
          <div className="stat-value" style={{ color: 'var(--color-error)' }}>{budgetStats.fiveAgents}</div>
          <div className="stat-desc">Topics missing or hard to verify</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Topics Checked</div>
          <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>{indicatorsWithTCAM.length}</div>
          <div className="stat-desc">Total privacy topics reviewed</div>
        </div>
      </div>

      {/* Main Privacy Topics Table */}
      <div className="card table-card">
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
            <h3 className="card-title" style={{ margin: 0 }}>Privacy Topics &amp; Findings</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Click any row to read the supporting policy text below.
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
                placeholder="Search privacy topics..."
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
              <option value="ALL">All Privacy Areas</option>
              {PRIMARY_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="symbolon-table">
            <thead>
              <tr>
                <th>Privacy Topic</th>
                <th>Area</th>
                <th>Policy Text</th>
                <th>Clarity</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIndicators.map((ind) => {
                const isSelected = ind.id === selectedIndicatorId
                const cat = PRIMARY_MAP[ind.primary] || { shortName: ind.primary }
                const tcam = ind.tcam
                const budgetBadgeClass =
                  tcam.evaluator_count === 1
                    ? 'badge--success'
                    : tcam.evaluator_count === 3
                    ? 'badge--warning'
                    : 'badge--error'
                const clarityLabel =
                  tcam.evaluator_count === 1
                    ? 'Clear'
                    : tcam.evaluator_count === 3
                    ? 'Needs Review'
                    : 'Unclear / Missing'

                return (
                  <tr
                    key={ind.id}
                    onClick={() => setSelectedIndicatorId(ind.id)}
                    style={{
                      cursor: 'pointer',
                      background: isSelected ? 'var(--accent-primary-light)' : undefined,
                    }}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{ind.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {ind.description}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--neutral" style={{ fontSize: '11px' }}>
                        {cat.shortName}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '13px', color: !hasAnalysis ? 'var(--text-muted)' : ind.matched ? 'var(--color-success)' : 'var(--text-muted)', fontWeight: 600 }}>
                        {!hasAnalysis ? 'Pending' : ind.matched ? 'Found' : 'Not found'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${budgetBadgeClass}`}>
                        {clarityLabel}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        title="Check this topic in detail"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onSelectIndicatorForAgent) onSelectIndicatorForAgent(ind)
                          onNavigate('agents')
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Sparkles size={12} />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Topic Detail & Supporting Policy Text */}
      {activeSelectedIndicator && (
        <div className="card" style={{ marginTop: '24px' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Layers size={18} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="card-title" style={{ margin: 0 }}>
                {activeSelectedIndicator.name}
              </h3>
            </div>
            <span className="badge badge--primary">
              {activeSelectedIndicator.tcam.evaluator_count === 1
                ? 'Clear'
                : activeSelectedIndicator.tcam.evaluator_count === 3
                ? 'Needs Review'
                : 'Unclear / Missing'}
            </span>
          </div>

          <div style={{ padding: '0 20px 20px' }}>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                What This Checks
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                {activeSelectedIndicator.description}
              </div>
            </div>

            {/* Supporting Policy Text */}
            <div style={{ marginTop: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                Supporting Policy Text
              </div>
              {activeSelectedIndicator.evidence?.[0]?.text ? (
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
                  "{activeSelectedIndicator.evidence[0].text}"
                </div>
              ) : (
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '6px',
                    background: 'var(--color-warning-bg)',
                    border: '1px solid var(--color-warning-border)',
                    fontSize: '13px',
                    color: 'var(--color-warning-text)',
                  }}
                >
                  No matching text was found in this privacy policy for this topic.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  if (onSelectIndicatorForAgent) onSelectIndicatorForAgent(activeSelectedIndicator)
                  onNavigate('agents')
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <span>Check with AI Reviewers</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TCAM SIMULATOR & ABOUT THIS PROJECT SECTION
          ==================================================================== */}
      <div className="tcam-simulator-wrapper" style={{ marginTop: '28px' }}>
        {/* Compact Collapsible "About this project" Section */}
        <details className="tcam-about-card card" style={{ marginBottom: '16px' }}>
          <summary className="tcam-about-summary">
            <div className="tcam-about-title">
              <Info size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
              <span style={{ fontWeight: 600 }}>About this project</span>
              <span className="badge badge--neutral tcam-about-badge">
                Mobile IoT Privacy &amp; TCAM
              </span>
            </div>
            <span className="tcam-about-toggle">How it works</span>
          </summary>
          <div className="tcam-about-body">
            <div className="tcam-about-grid">
              {/* Pillar 1: Purpose & Evidence Grounding */}
              <div className="tcam-about-col">
                <div className="tcam-about-col-header">
                  <ShieldCheck size={15} style={{ color: 'var(--color-success)', flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>Compliance Gaps &amp; Policy Evidence</span>
                </div>
                <p className="tcam-about-p">
                  This application checks mobile IoT privacy policies for statutory compliance gaps across essential privacy disclosures. To ensure rigorous, verifiable audits, findings are directly grounded in extracted policy evidence clauses rather than ungrounded assumptions.
                </p>
              </div>

              {/* Pillar 2: TCAM Complexity Estimation */}
              <div className="tcam-about-col">
                <div className="tcam-about-col-header">
                  <GitBranch size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>Task Complexity Assessment (TCAM)</span>
                </div>
                <p className="tcam-about-p" style={{ marginBottom: '8px' }}>
                  The Task Complexity Assessment Model evaluates four empirical dimensions for each privacy indicator:
                </p>
                <div className="tcam-dim-grid">
                  <div className="tcam-dim-item">
                    <span className="tcam-dim-key">H</span>
                    <div>
                      <span className="tcam-dim-name">Inherent Difficulty:</span>
                      <span className="tcam-dim-desc"> Baseline legal &amp; technical complexity of the requirement.</span>
                    </div>
                  </div>
                  <div className="tcam-dim-item">
                    <span className="tcam-dim-key">R</span>
                    <div>
                      <span className="tcam-dim-name">Evidence Recall:</span>
                      <span className="tcam-dim-desc"> Completeness of retrieved evidence text from the policy.</span>
                    </div>
                  </div>
                  <div className="tcam-dim-item">
                    <span className="tcam-dim-key">D</span>
                    <div>
                      <span className="tcam-dim-name">Dispersion:</span>
                      <span className="tcam-dim-desc"> Spatial spread of relevant evidence across document chunks.</span>
                    </div>
                  </div>
                  <div className="tcam-dim-item">
                    <span className="tcam-dim-key">A</span>
                    <div>
                      <span className="tcam-dim-name">Semantic Ambiguity:</span>
                      <span className="tcam-dim-desc"> Vague, conditional, or hedging terminology in disclosures.</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 3: Adaptive Agent Routing */}
              <div className="tcam-about-col tcam-about-col--full">
                <div className="tcam-about-col-header">
                  <Cpu size={15} style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>Adaptive Evaluator Agent Routing</span>
                </div>
                <p className="tcam-about-p">
                  TCAM synthesizes these dimensions into a task complexity score (θ). Audits are dynamically routed to 1, 3, or 5 evaluator agents based on complexity thresholds:
                </p>
                <div className="tcam-routing-cards">
                  <div className="tcam-routing-card tcam-routing-card--low">
                    <div className="tcam-routing-agent">1 Evaluator Agent</div>
                    <div className="tcam-routing-rule">θ &lt; 0.40</div>
                    <div className="tcam-routing-sub">Low complexity — clear, concise policy disclosures</div>
                  </div>
                  <div className="tcam-routing-card tcam-routing-card--med">
                    <div className="tcam-routing-agent">3 Evaluator Agents</div>
                    <div className="tcam-routing-rule">0.40 ≤ θ &lt; 0.70</div>
                    <div className="tcam-routing-sub">Medium complexity — multi-agent voting cross-check</div>
                  </div>
                  <div className="tcam-routing-card tcam-routing-card--high">
                    <div className="tcam-routing-agent">5 Evaluator Agents</div>
                    <div className="tcam-routing-rule">θ ≥ 0.70</div>
                    <div className="tcam-routing-sub">High complexity — full committee verification &amp; consensus</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </details>

        {/* Interactive TCAM Simulator Card */}
        <div className="card tcam-simulator-card">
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sliders size={18} style={{ color: 'var(--accent-primary)' }} />
                <h3 className="card-title" style={{ margin: 0 }}>Interactive TCAM Simulator</h3>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                Simulate how H, R, D, and A affect task complexity score θ and agent budget routing.
              </p>
            </div>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setSimH(0.40)
                setSimR(0.65)
                setSimD(0.20)
                setSimA(0.25)
              }}
            >
              Reset Defaults
            </button>
          </div>

          <div style={{ padding: '0 20px 20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <label style={{ fontWeight: 600 }}>Inherent Difficulty (H)</label>
                  <code style={{ color: 'var(--accent-primary)' }}>{simH.toFixed(2)}</code>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={simH}
                  onChange={(e) => setSimH(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <label style={{ fontWeight: 600 }}>Evidence Recall (R)</label>
                  <code style={{ color: 'var(--accent-primary)' }}>{simR.toFixed(2)}</code>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={simR}
                  onChange={(e) => setSimR(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <label style={{ fontWeight: 600 }}>Dispersion (D)</label>
                  <code style={{ color: 'var(--accent-primary)' }}>{simD.toFixed(2)}</code>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={simD}
                  onChange={(e) => setSimD(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <label style={{ fontWeight: 600 }}>Semantic Ambiguity (A)</label>
                  <code style={{ color: 'var(--accent-primary)' }}>{simA.toFixed(2)}</code>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={simA}
                  onChange={(e) => setSimA(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                />
              </div>
            </div>

            {/* Simulated Output Display */}
            <div
              style={{
                marginTop: '16px',
                padding: '14px 18px',
                borderRadius: '8px',
                background: 'var(--bg-card-elevated)',
                border: `1px solid ${simBudget.color}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                  Simulated Output
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginTop: '4px' }}>
                  <span style={{ fontSize: '20px', fontWeight: 800, color: simBudget.color }}>
                    θ = {simComplexity.toFixed(4)}
                  </span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Scarcity S = {simScarcity.toFixed(4)}
                  </span>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Allocated Budget</div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: simBudget.color }}>
                  {simBudget.count} Evaluator Agent{simBudget.count > 1 ? 's' : ''} ({simBudget.level})
                </div>
              </div>
            </div>

            {/* Selected Indicator TCAM Metrics (if available) */}
            {activeSelectedIndicator && (
              <div style={{ marginTop: '16px', padding: '12px 16px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
                  Selected Indicator ({activeSelectedIndicator.id}) TCAM Metrics
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                  H={activeSelectedIndicator.tcam.inherent_difficulty?.toFixed(2) ?? '—'} | R={activeSelectedIndicator.tcam.evidence_recall?.toFixed(2) ?? '—'} | D={activeSelectedIndicator.tcam.evidence_dispersion?.toFixed(2) ?? '—'} | A={activeSelectedIndicator.tcam.semantic_ambiguity?.toFixed(2) ?? '—'} | S={activeSelectedIndicator.tcam.evidence_scarcity?.toFixed(2) ?? '—'} | θ={activeSelectedIndicator.tcam.complexity_score?.toFixed(4) ?? '—'} ({activeSelectedIndicator.tcam.evaluator_count} evaluator{activeSelectedIndicator.tcam.evaluator_count > 1 ? 's' : ''})
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                  {activeSelectedIndicator.tcam.explanation?.rationale ||
                   activeSelectedIndicator.tcam.rationale ||
                   `Complexity score θ=${activeSelectedIndicator.tcam.complexity_score.toFixed(4)} falls in the ${activeSelectedIndicator.tcam.complexity_level} band.`}
                </div>
              </div>
            )}

            {/* Expandable Mathematical Formulations and Thresholds */}
            <details className="tcam-how-it-works" style={{ marginTop: '16px', marginBottom: 0 }}>
              <summary className="tcam-how-it-works-summary">
                <div className="tcam-how-it-works-title">
                  <Layers size={14} style={{ color: 'var(--accent-primary)' }} />
                  <span>Mathematical Formulations &amp; Thresholds</span>
                </div>
                <span className="tcam-how-it-works-toggle">Formula Details</span>
              </summary>
              <div className="tcam-how-it-works-body">
                <div className="tcam-formula-grid">
                  <div className="tcam-formula-card">
                    <div className="tcam-formula-label">Task Complexity Formulation</div>
                    <div className="tcam-formula-math">θ_i = w_h · H_i + w_s · S_i</div>
                    <div className="tcam-formula-desc">
                      Weights: <code>w_h = 0.5</code> (Inherent Difficulty), <code>w_s = 0.5</code> (Evidence Scarcity). Average θ̄ = <code>{budgetStats.avgTheta}</code>.
                    </div>
                  </div>

                  <div className="tcam-formula-card">
                    <div className="tcam-formula-label">Evidence Scarcity Formulation</div>
                    <div className="tcam-formula-math">S_i = 1 - [β_1·R + β_2·(1-D) + β_3·(1-A)]</div>
                    <div className="tcam-formula-desc">
                      Weights: <code>β_1 = 0.4</code> (Recall proxy), <code>β_2 = 0.3</code> (Dispersion), <code>β_3 = 0.3</code> (Ambiguity).
                    </div>
                  </div>

                  <div className="tcam-formula-card">
                    <div className="tcam-formula-label">Deterministic Routing Thresholds</div>
                    <div className="tcam-threshold-list">
                      <span style={{ color: 'var(--color-success)' }}>• θ &lt; 0.40 ➔ 1 Evaluator ({budgetStats.oneAgent} indicators)</span>
                      <span style={{ color: 'var(--color-warning)' }}>• 0.40 ≤ θ &lt; 0.70 ➔ 3 Evaluators ({budgetStats.threeAgents} indicators)</span>
                      <span style={{ color: 'var(--color-error)' }}>• θ ≥ 0.70 ➔ 5 Evaluators ({budgetStats.fiveAgents} indicators)</span>
                    </div>
                  </div>
                </div>
              </div>
            </details>
          </div>
        </div>
      </div>
    </div>
  )
}

