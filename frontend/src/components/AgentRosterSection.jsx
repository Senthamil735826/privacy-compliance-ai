import { useState } from 'react'
import {
  Bot,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ShieldCheck,
  FileSearch,
  Scale,
  ClipboardCheck,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react'
import { PRIMARY_CATEGORIES, SECONDARY_INDICATORS } from '../data/indicatorsData'

function buildFallbackRoster() {
  const specialists = PRIMARY_CATEGORIES.map((cat) => {
    const inds = SECONDARY_INDICATORS.filter((s) => s.primary === cat.id).map((s) => s.id)
    return {
      id: `specialist_${cat.id.toLowerCase()}`,
      name: `${cat.id} ${cat.shortName} Specialist`,
      role_group: 'specialist',
      category_id: cat.id,
      category_name: cat.shortName,
      pipl_article: cat.piplArticle,
      indicator_ids: inds,
      responsibility: cat.description,
      engine_type: 'hybrid_code_and_llm',
      provider: 'IndicatorEngine + Verified Live Providers',
      model: 'Awaiting live status check',
      availability_status: 'UNAVAILABLE',
      availability_label: 'Status Pending',
      execution_status: 'not_run',
      checked_count: 0,
      matched_count: 0,
      ai_reviewed_count: 0,
      ai_reviewed_indicator_ids: [],
      has_disagreement: false,
      failed_count: 0,
      notes: `Covers ${inds.length} indicators (${inds.join(', ')}) under ${cat.piplArticle}.`,
    }
  })

  return [
    {
      id: 'policy_intake_scope',
      name: 'Policy Intake & Scope',
      role_group: 'intake',
      category_id: null,
      indicator_ids: [],
      responsibility:
        'Identifies document metadata and exact user-entered app name without guessing missing details.',
      engine_type: 'deterministic_code',
      provider: 'Deterministic Extraction Pipeline',
      model: 'pdfplumber / cleaner / metadata parser',
      availability_status: 'READY',
      availability_label: 'Ready (Code Tool)',
      execution_status: 'idle',
      notes: 'Extracts text, chunks, and verified metadata.',
    },
    ...specialists,
    {
      id: 'evidence_verifier',
      name: 'Evidence Verifier',
      role_group: 'verification',
      category_id: null,
      indicator_ids: [],
      responsibility:
        'Verifies each supporting quote appears verbatim in source text and retains page/chunk references.',
      engine_type: 'deterministic_code',
      provider: 'Deterministic Quote & Provenance Verifier',
      model: 'exact / normalized substring + chunk matcher',
      availability_status: 'READY',
      availability_label: 'Ready (Code Tool)',
      execution_status: 'idle',
      notes: 'Confirms quote provenance before reporting.',
    },
    {
      id: 'review_coordinator',
      name: 'Review Coordinator',
      role_group: 'coordination',
      category_id: null,
      indicator_ids: [],
      responsibility:
        'Uses TCAM routing, scheduler, and consensus aggregation across operational providers.',
      engine_type: 'hybrid_code_and_llm',
      provider: 'TCAM + DynamicScheduler',
      model: 'Awaiting live status check',
      availability_status: 'UNAVAILABLE',
      availability_label: 'Status Pending',
      execution_status: 'idle',
      notes: 'Allocates 1, 3, or 5 real evaluators without counting mock agents.',
    },
    {
      id: 'risk_report_reviewer',
      name: 'Risk & Report Reviewer',
      role_group: 'reporting',
      category_id: null,
      indicator_ids: [],
      responsibility:
        'Summarizes strictly verified findings and calibrated risk score without inventing details.',
      engine_type: 'deterministic_code',
      provider: 'Deterministic Risk & Gap Estimator',
      model: 'privacyRiskEstimator + buildAuditRiskReportData',
      availability_status: 'READY',
      availability_label: 'Ready (Code Tool)',
      execution_status: 'idle',
      notes: 'Produces consistent overview and downloadable reports.',
    },
  ]
}

function getRoleBadgeMeta(agent) {
  const exec = agent.execution_status || 'idle'
  const avail = agent.availability_status || 'UNAVAILABLE'

  if (exec === 'failed') {
    return {
      label: 'Failed',
      cardClass: 'agent-roster-card--failed',
      pillClass: 'health-pill--error',
      icon: XCircle,
    }
  }
  if (agent.has_disagreement) {
    return {
      label: 'Disagreement',
      cardClass: 'agent-roster-card--warning',
      pillClass: 'health-pill--warning',
      icon: AlertTriangle,
    }
  }
  if (exec === 'partial') {
    return {
      label: 'Partial Result',
      cardClass: 'agent-roster-card--warning',
      pillClass: 'health-pill--warning',
      icon: AlertTriangle,
    }
  }
  if (exec === 'completed') {
    return {
      label: 'Completed',
      cardClass: 'agent-roster-card--ready',
      pillClass: 'health-pill--ready',
      icon: CheckCircle2,
    }
  }
  if (exec === 'unavailable' || avail === 'UNAVAILABLE') {
    return {
      label: agent.availability_label || 'Unavailable',
      cardClass: 'agent-roster-card--inactive',
      pillClass: 'health-pill--muted',
      icon: XCircle,
    }
  }
  if (exec === 'not_run') {
    return {
      label: 'Rules Checked',
      cardClass: 'agent-roster-card--neutral',
      pillClass: 'health-pill--warning',
      icon: Info,
    }
  }
  if (avail === 'READY') {
    return {
      label: agent.availability_label || 'Ready',
      cardClass: 'agent-roster-card--ready',
      pillClass: 'health-pill--ready',
      icon: CheckCircle2,
    }
  }
  return {
    label: agent.availability_label || 'Degraded',
    cardClass: 'agent-roster-card--warning',
    pillClass: 'health-pill--warning',
    icon: AlertTriangle,
  }
}

function getRoleIcon(roleGroup) {
  switch (roleGroup) {
    case 'intake':
      return FileSearch
    case 'verification':
      return ShieldCheck
    case 'coordination':
      return Scale
    case 'reporting':
      return ClipboardCheck
    default:
      return Bot
  }
}

export function AgentRosterSection({
  agentWorkflow = null,
  liveRoster = null,
  loading = false,
  compact = false,
  title = 'Role-Based Compliance Agent Roster',
  onNavigate = null,
}) {
  const [showSpecialists, setShowSpecialists] = useState(!compact)

  const roster =
    (Array.isArray(agentWorkflow?.roster) && agentWorkflow.roster.length > 0 && agentWorkflow.roster) ||
    (Array.isArray(liveRoster) && liveRoster.length > 0 && liveRoster) ||
    buildFallbackRoster()

  const coreRoles = roster.filter((a) => a.role_group !== 'specialist')
  const specialistRoles = roster.filter((a) => a.role_group === 'specialist')

  const hasExecuted = Boolean(agentWorkflow?.status)
  const reviewedCount = agentWorkflow?.reviewed_indicator_ids?.length || 0
  const reviewedCategoriesCount = agentWorkflow?.reviewed_categories?.length || 0
  const totalIndicators = agentWorkflow?.total_deterministic_indicators || 40
  const disagreements = Array.isArray(agentWorkflow?.disagreements) ? agentWorkflow.disagreements : []
  const failedEvals = Array.isArray(agentWorkflow?.failed_evaluations) ? agentWorkflow.failed_evaluations : []
  const readyProviders = Array.isArray(agentWorkflow?.ready_providers) ? agentWorkflow.ready_providers : []
  const unavailableProviders = Array.isArray(agentWorkflow?.unavailable_providers)
    ? agentWorkflow.unavailable_providers
    : []

  const overallBanner = (() => {
    if (loading) {
      return {
        tone: 'info',
        headline: 'Running Role-Based Multi-Agent Audit...',
        detail:
          'Policy Intake, deterministic 40-indicator matching, verbatim Evidence Verifier, and live operational AI specialists are processing this policy.',
      }
    }
    if (!hasExecuted) {
      return null
    }
    if (agentWorkflow.status === 'unavailable') {
      return {
        tone: 'warning',
        headline: 'Deterministic Audit Completed • No Live AI Providers Available',
        detail:
          'All 40 indicators across 7 categories, metadata intake, verbatim quote verification, and calibrated risk scoring completed via code tools. Simulated agents were NOT counted as real reviewers.',
      }
    }
    if (agentWorkflow.status === 'failed') {
      return {
        tone: 'error',
        headline: 'AI Specialist Consensus Failed • Deterministic Findings Preserved',
        detail:
          'Live AI provider calls failed for candidate indicators; verified deterministic rule checks, quotes, and risk scores remain intact.',
      }
    }
    if (agentWorkflow.status === 'partial') {
      return {
        tone: 'warning',
        headline: `Partial Workflow Complete • ${reviewedCount}/${totalIndicators} Indicators Reviewed by Live AI (${reviewedCategoriesCount}/7 Categories)`,
        detail:
          failedEvals.length > 0
            ? `${failedEvals.length} provider evaluation(s) failed under fault isolation. All ${totalIndicators} indicators received deterministic rule + quote checks.`
            : `All ${totalIndicators} indicators received deterministic checks; ${reviewedCount} matched category-representative indicator(s) underwent live multi-LLM consensus.`,
      }
    }
    return {
      tone: disagreements.length > 0 ? 'warning' : 'success',
      headline: `Role-Based Workflow Complete • ${reviewedCount} Category Specialist Review(s) Across ${reviewedCategoriesCount}/7 Categories`,
      detail:
        disagreements.length > 0
          ? `${disagreements.length} indicator(s) flagged with evaluator disagreement and routed with confidence penalty.`
          : `All ${totalIndicators} indicators deterministically checked; verified live providers reached consensus across ${reviewedCategoriesCount} matched categories.`,
    }
  })()

  return (
    <section className="card agent-roster-section" aria-label={title}>
      <div className="agent-roster-header">
        <div>
          <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bot size={18} style={{ color: 'var(--accent-primary)' }} />
            <span>{title}</span>
          </h3>
          <p className="agent-roster-sub">
            11 role-based agents combining reliable code verification (Intake, 40-indicator rules, Quote Verifier, Risk Scoring) with live verified LLM consensus.
          </p>
        </div>

        <div className="agent-roster-actions">
          {compact && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setShowSpecialists((prev) => !prev)}
            >
              {showSpecialists ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{showSpecialists ? 'Hide 7 Specialists' : 'Show 7 Category Specialists'}</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate('agents')}
            >
              <span>Inspect Provider Pool</span>
            </button>
          )}
        </div>
      </div>

      {/* Loading / Execution / Failure / Disagreement State Banner */}
      {overallBanner && (
        <div className={`workflow-state-banner workflow-state-banner--${overallBanner.tone}`} role="status">
          <div className="workflow-state-banner-icon">
            {loading ? (
              <Loader2 size={18} className="spin-animation" />
            ) : overallBanner.tone === 'error' ? (
              <XCircle size={18} />
            ) : overallBanner.tone === 'warning' ? (
              <AlertTriangle size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
          </div>
          <div className="workflow-state-banner-body">
            <strong>{overallBanner.headline}</strong>
            <p>{overallBanner.detail}</p>
            {hasExecuted && (
              <div className="workflow-provider-chips">
                {readyProviders.map((p) => (
                  <span key={p.provider} className="badge badge--success" style={{ fontSize: '11px' }}>
                    Live Ready: {p.name} ({p.model})
                  </span>
                ))}
                {unavailableProviders.map((p) => (
                  <span
                    key={p.provider}
                    className="badge badge--neutral"
                    style={{ fontSize: '11px', opacity: 0.85 }}
                    title={p.error || p.status_label}
                  >
                    Unavailable: {p.name} ({p.status_label})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explicit Evaluator Disagreement Alert */}
      {disagreements.length > 0 && (
        <div className="workflow-state-banner workflow-state-banner--warning" role="alert">
          <div className="workflow-state-banner-icon">
            <AlertTriangle size={18} />
          </div>
          <div className="workflow-state-banner-body">
            <strong>Evaluator Disagreement Detected ({disagreements.length})</strong>
            <ul className="workflow-alert-list">
              {disagreements.map((d) => (
                <li key={d.indicator_id}>
                  <code>{d.indicator_id}</code> ({d.indicator_name}): final{' '}
                  <strong>{d.final_decision}</strong> ({(Number(d.final_confidence || 0) * 100).toFixed(1)}%) —{' '}
                  {(d.evaluations || [])
                    .map((ev) => `${ev.agent_name}: ${ev.decision}`)
                    .join(' | ')}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Explicit Provider Failure Alert */}
      {failedEvals.length > 0 && (
        <div className="workflow-state-banner workflow-state-banner--error" role="alert">
          <div className="workflow-state-banner-icon">
            <XCircle size={18} />
          </div>
          <div className="workflow-state-banner-body">
            <strong>Provider Fault Isolation Log ({failedEvals.length} failed call(s))</strong>
            <ul className="workflow-alert-list">
              {failedEvals.slice(0, 6).map((f, idx) => (
                <li key={`${f.indicator_id}-${f.agent_name}-${idx}`}>
                  <code>{f.indicator_id || 'workflow'}</code> • <strong>{f.agent_name}</strong> ({f.error_type || 'Error'}):{' '}
                  {f.message || f.error || 'Request failed'}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Core Audit Role Agents (Intake, Evidence Verifier, Coordinator, Risk Reviewer) */}
      <div className="agent-roster-group">
        <div className="agent-roster-group-title">Audit Pipeline Roles</div>
        <div className="agent-roster-grid">
          {coreRoles.map((agent) => {
            const meta = getRoleBadgeMeta(agent)
            const StatusIcon = meta.icon
            const RoleIcon = getRoleIcon(agent.role_group)
            return (
              <div key={agent.id} className={`card agent-roster-card ${meta.cardClass}`}>
                <div className="provider-card-top" style={{ justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                    <RoleIcon size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                    <h4 className="provider-name" style={{ margin: 0 }}>{agent.name}</h4>
                  </div>
                  <span className={`provider-health-pill ${meta.pillClass}`}>
                    <StatusIcon size={12} />
                    <span>{meta.label}</span>
                  </span>
                </div>

                <div className="agent-roster-meta-row">
                  <span><strong>Provider:</strong> {agent.provider}</span>
                </div>
                <div className="provider-model-name" title={agent.model}>
                  <code>{agent.model}</code>
                </div>
                <p className="agent-roster-resp">{agent.responsibility}</p>
                <div className="agent-roster-footer">
                  <span>{agent.notes}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 7 Privacy Category Specialists (A1-A7) */}
      {showSpecialists && (
        <div className="agent-roster-group">
          <div className="agent-roster-group-title">
            7 Privacy Category Specialists (A1–A7 • 40 Statutory Indicators)
          </div>
          <div className="agent-roster-grid agent-roster-grid--specialists">
            {specialistRoles.map((agent) => {
              const meta = getRoleBadgeMeta(agent)
              const StatusIcon = meta.icon
              const aiList = agent.ai_reviewed_indicator_ids || []
              return (
                <div key={agent.id} className={`card agent-roster-card ${meta.cardClass}`}>
                  <div className="provider-card-top" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <span className="badge badge--neutral" style={{ fontSize: '10px', fontWeight: 700 }}>
                        {agent.category_id}
                      </span>
                      <h4 className="provider-name" style={{ margin: 0 }}>{agent.name}</h4>
                    </div>
                    <span className={`provider-health-pill ${meta.pillClass}`}>
                      <StatusIcon size={12} />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <div className="agent-roster-meta-row">
                    <span>{agent.pipl_article}</span>
                    <span>•</span>
                    <span>{(agent.indicator_ids || []).join(', ')}</span>
                  </div>

                  <div className="agent-roster-meta-row">
                    <span><strong>Provider:</strong> {agent.provider}</span>
                  </div>
                  <div className="provider-model-name" title={agent.model}>
                    <code>{agent.model}</code>
                  </div>

                  <p className="agent-roster-resp">{agent.responsibility}</p>

                  <div className="agent-roster-counts">
                    <span>Rules: {agent.matched_count ?? 0}/{agent.checked_count || (agent.indicator_ids || []).length} matched</span>
                    <span>
                      AI Consensus: {aiList.length > 0 ? aiList.join(', ') : 'Not run'}
                    </span>
                  </div>

                  <div className="agent-roster-footer">
                    <span>{agent.notes}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
