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
          <div className="view-header-badge">Adaptive Evaluator Allocation</div>
          <h1 className="view-title">Task Complexity Assessment Model (TCAM)</h1>
          <p className="view-subtitle">
            Deterministically evaluates evidence quality metrics to dynamically allocate LLM evaluation budgets
            (1, 3, or 5 agents) based on calibrated difficulty, evidence recall, dispersion, and semantic ambiguity.
          </p>
        </div>

        {activeDocumentName && (
          <div className="doc-pill" title={`Active Policy: ${activeDocumentName}`}>
            <span className="doc-pill-dot" />
            <span className="doc-pill-name">{activeDocumentName}</span>
          </div>
        )}
      </div>

      {/* Expandable "How TCAM Works" Area */}
      <details className="tcam-how-it-works card" style={{ marginBottom: '20px' }}>
        <summary className="tcam-how-it-works-summary">
          <div className="tcam-how-it-works-title">
            <Info size={16} style={{ color: 'var(--accent-primary)' }} />
            <span>How TCAM Complexity &amp; Routing Works</span>
          </div>
          <span className="tcam-how-it-works-toggle">View Equations &amp; Thresholds</span>
        </summary>
        <div className="tcam-how-it-works-body">
          <div className="tcam-formula-grid">
            <div className="tcam-formula-card">
              <div className="tcam-formula-label">Task Complexity Formulation</div>
              <div className="tcam-formula-math">θ_i = w_h · H_i + w_s · S_i</div>
              <div className="tcam-formula-desc">
                Weights: <code>w_h = 0.5</code> (Inherent Difficulty), <code>w_s = 0.5</code> (Evidence Scarcity).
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
                <span style={{ color: 'var(--color-success)' }}>• θ &lt; 0.40 ➔ 1 Evaluator (Low Complexity)</span>
                <span style={{ color: 'var(--color-warning)' }}>• 0.40 ≤ θ &lt; 0.70 ➔ 3 Evaluators (Medium Complexity)</span>
                <span style={{ color: 'var(--color-error)' }}>• θ ≥ 0.70 ➔ 5 Evaluators (High Complexity)</span>
              </div>
            </div>
          </div>
        </div>
      </details>

      {/* Aggregate Statistics Overview */}
      <div className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="card stat-card">
          <div className="stat-label">1-Agent Evaluator Budget</div>
          <div className="stat-value" style={{ color: 'var(--color-success)' }}>{budgetStats.oneAgent}</div>
          <div className="stat-desc">Low complexity indicators (θ &lt; 0.40)</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">3-Agent Evaluator Budget</div>
          <div className="stat-value" style={{ color: 'var(--color-warning)' }}>{budgetStats.threeAgents}</div>
          <div className="stat-desc">Moderate complexity (0.40 ≤ θ &lt; 0.70)</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">5-Agent Evaluator Budget</div>
          <div className="stat-value" style={{ color: 'var(--color-error)' }}>{budgetStats.fiveAgents}</div>
          <div className="stat-desc">High complexity or missing evidence (θ ≥ 0.70)</div>
        </div>

        <div className="card stat-card">
          <div className="stat-label">Average Complexity θ̄</div>
          <div className="stat-value" style={{ color: 'var(--accent-primary)' }}>{budgetStats.avgTheta}</div>
          <div className="stat-desc">Calculated across all 40 framework indicators</div>
        </div>
      </div>

      {/* Interactive TCAM Simulator Sandbox */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sliders size={18} style={{ color: 'var(--accent-primary)' }} />
            <h3 className="card-title" style={{ margin: 0 }}>Interactive TCAM What-If Simulator</h3>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Empirical Sensitivity Modeling</span>
        </div>

        <div style={{ padding: '0 20px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginTop: '10px' }}>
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
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Benchmark rule complexity calibration (0.15 - 0.80)
              </div>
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
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Coverage proxy of extracted statutory disclosures
              </div>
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
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Spatial chunk spread across document sections
              </div>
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
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Linguistic hedging and similarity margin flatness
              </div>
            </div>
          </div>

          {/* Simulator Output Result */}
          <div
            style={{
              marginTop: '20px',
              padding: '16px',
              borderRadius: '8px',
              background: 'var(--bg-card-elevated)',
              border: `1px solid ${simBudget.color}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
            }}
          >
            <div>
              <div style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                Simulated Output
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginTop: '4px' }}>
                <span style={{ fontSize: '24px', fontWeight: 800, color: simBudget.color }}>
                  θ = {simComplexity.toFixed(4)}
                </span>
                <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                  Scarcity S = {simScarcity.toFixed(4)}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Allocated Budget</div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: simBudget.color }}>
                  {simBudget.count} Evaluator Agent{simBudget.count > 1 ? 's' : ''} ({simBudget.level})
                </div>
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
          </div>
        </div>
      </div>

      {/* Main 40-Indicator TCAM Routing Matrix Table */}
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
            <h3 className="card-title" style={{ margin: 0 }}>40-Indicator Adaptive Routing Matrix</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Deterministic evaluation results for all indicators under the current policy.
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
                placeholder="Search indicator..."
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
                <th>Category</th>
                <th title="Inherent statutory difficulty">Difficulty (H)</th>
                <th title="Evidence recall proxy">Recall (R)</th>
                <th title="Evidence dispersion across chunks">Dispersion (D)</th>
                <th title="Linguistic ambiguity and hedging">Ambiguity (A)</th>
                <th title="Evidence scarcity">Scarcity (S)</th>
                <th title="Calculated task complexity score θ">Complexity θ</th>
                <th>Routing Budget</th>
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
                      <code style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{ind.id}</code>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ind.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Quality: <span style={{ fontWeight: 600 }}>{ind.evidence_quality}</span>
                        {ind.matched ? ' (Evidence Found)' : ' (No Disclosure)'}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--neutral" style={{ fontSize: '11px' }}>
                        {ind.primary} {cat.shortName}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'monospace' }}>{tcam.inherent_difficulty?.toFixed(2) ?? '—'}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'monospace' }}>{tcam.evidence_recall?.toFixed(2) ?? '—'}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'monospace' }}>{tcam.evidence_dispersion?.toFixed(2) ?? '—'}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'monospace' }}>{tcam.semantic_ambiguity?.toFixed(2) ?? '—'}</span>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'monospace' }}>{tcam.evidence_scarcity?.toFixed(2) ?? '—'}</span>
                    </td>
                    <td>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color:
                            tcam.complexity_score >= 0.70
                              ? 'var(--color-error)'
                              : tcam.complexity_score >= 0.40
                              ? 'var(--color-warning)'
                              : 'var(--color-success)',
                        }}
                      >
                        {tcam.complexity_score?.toFixed(4) ?? '—'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${budgetBadgeClass}`}>
                        {tcam.evaluator_count} Agent{tcam.evaluator_count > 1 ? 's' : ''}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        title="Audit this indicator with Multi-Agent Consensus"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onSelectIndicatorForAgent) onSelectIndicatorForAgent(ind)
                          onNavigate('agents')
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Sparkles size={12} />
                        <span>Audit</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Indicator Detail Callout */}
      {activeSelectedIndicator && (
        <div className="card" style={{ marginTop: '24px' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Layers size={18} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="card-title" style={{ margin: 0 }}>
                Selected Indicator Detail: {activeSelectedIndicator.id} — {activeSelectedIndicator.name}
              </h3>
            </div>
            <span className="badge badge--primary">
              Budget: {activeSelectedIndicator.tcam.evaluator_count} Evaluator{activeSelectedIndicator.tcam.evaluator_count > 1 ? 's' : ''}
            </span>
          </div>

          <div style={{ padding: '0 20px 20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Statutory Criterion Summary
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                  {activeSelectedIndicator.description}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  TCAM Routing Rationale
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.5 }}>
                  {activeSelectedIndicator.tcam.explanation?.rationale ||
                   activeSelectedIndicator.tcam.rationale ||
                   `Complexity score θ=${activeSelectedIndicator.tcam.complexity_score.toFixed(4)} falls in the ${activeSelectedIndicator.tcam.complexity_level} band.`}
                </div>
              </div>
            </div>

            {/* Evidence Passage */}
            <div style={{ marginTop: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                Retrieved Policy Evidence Passage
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
                  No statutory disclosure was retrieved from the policy for this indicator. Inherent Scarcity S=1.00 is applied.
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
                <span>Proceed to Multi-Agent Consensus Evaluation</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

