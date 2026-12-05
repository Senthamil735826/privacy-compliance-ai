/**
 * Practice-based Estimated Privacy Risk helper.
 *
 * Assesses only supported findings (indicators with actual retrieved policy text)
 * by evaluating the likelihood and potential impact of the described data-handling
 * practices. Missing or unclear topics are kept separate and only affect the
 * confidence label, never the risk score itself.
 */

const HIGH_SENSITIVITY_PATTERN =
  /\b(biometric|health|medical|financial|credit card|bank|ssn|social security|passport|precise location|gps|geolocation|children|minor|under 14|under 13|sensitive personal)\b/i

const BROAD_SHARING_PATTERN =
  /\b(third[- ]part(?:y|ies)|share|disclose|sell|advertis|marketing|broker|affiliate|partner|cross[- ]border|transfer outside|overseas)\b/i

const TRACKING_PROFILING_PATTERN =
  /\b(track|profil|automated decision|behavio[u]?ral|cookie|beacon|device identifier|imei|mac address|analytics)\b/i

const INDEFINITE_RETENTION_PATTERN =
  /\b(indefinitely|as long as necessary|retain.*for business purposes|perpetual)\b/i

const SAFEGUARD_PATTERN =
  /\b(encrypt|anonymiz|pseudonymiz|opt[- ]out|withdraw consent|delete|erasure|do not sell|minimal|only as necessary|explicit consent)\b/i

const RATING_LABELS = {
  1: 'Low',
  2: 'Moderate',
  3: 'High',
}

function getFindingRiskLevel(scorePercent) {
  if (scorePercent >= 65) return 'High'
  if (scorePercent >= 35) return 'Medium'
  return 'Low'
}

function assessFindingPractice(ind) {
  const evidenceItems = (ind.evidence || []).filter((e) => e?.text)
  const evidenceTexts = evidenceItems.map((e) => e.text)
  const combined = evidenceTexts.join(' ')
  const topic = ind.name || ind.id

  let impact = 1 // 1 = low, 2 = moderate, 3 = high
  let likelihood = 1 // 1 = low, 2 = moderate, 3 = high
  let reason = null
  let reasonEvidencePattern = null

  if (HIGH_SENSITIVITY_PATTERN.test(combined)) {
    impact = 3
    likelihood = Math.max(likelihood, 2)
    reason = `${topic}: policy text describes collecting or handling sensitive, location, financial, or children's data.`
    reasonEvidencePattern = HIGH_SENSITIVITY_PATTERN
  }

  if (BROAD_SHARING_PATTERN.test(combined)) {
    impact = Math.max(impact, 2)
    likelihood = 3
    reason =
      reason ||
      `${topic}: policy text describes sharing or transferring personal data with third parties, partners, or across borders.`
    if (!reasonEvidencePattern) reasonEvidencePattern = BROAD_SHARING_PATTERN
  }

  if (TRACKING_PROFILING_PATTERN.test(combined)) {
    impact = Math.max(impact, 2)
    likelihood = Math.max(likelihood, 2)
    reason =
      reason ||
      `${topic}: policy text describes device tracking, cookies, analytics, or automated profiling.`
    if (!reasonEvidencePattern) reasonEvidencePattern = TRACKING_PROFILING_PATTERN
  }

  if (INDEFINITE_RETENTION_PATTERN.test(combined)) {
    impact = Math.max(impact, 2)
    likelihood = Math.max(likelihood, 2)
    reason =
      reason ||
      `${topic}: policy text describes broad or open-ended data retention.`
    if (!reasonEvidencePattern) reasonEvidencePattern = INDEFINITE_RETENTION_PATTERN
  }

  let safeguardAdjustment = 0
  if (SAFEGUARD_PATTERN.test(combined)) {
    safeguardAdjustment = 0.25
    if (!reason) {
      reason = `${topic}: policy text describes protective controls such as consent, encryption, opt-out, or deletion rights.`
    }
  }

  // Practice risk on [0, 1] from likelihood * impact minus documented safeguards
  const raw = Math.max(0, (likelihood * impact) / 9 - safeguardAdjustment)
  const scorePercent = Math.min(100, Math.max(0, Math.round(raw * 100)))
  const supportingEvidence = (reasonEvidencePattern
    ? evidenceItems.find((e) => reasonEvidencePattern.test(e.text))
    : null) || evidenceItems[0]

  return {
    id: ind.id,
    topic,
    score: raw,
    scorePercent,
    riskLevel: getFindingRiskLevel(scorePercent),
    likelihood,
    likelihoodLabel: RATING_LABELS[likelihood] || 'Low',
    impact,
    impactLabel: RATING_LABELS[impact] || 'Low',
    reason,
    excerpt: supportingEvidence?.text || '',
    sourcePage: supportingEvidence?.page || supportingEvidence?.page_number || null,
    hasRiskSignal: likelihood > 1 || impact > 1,
  }
}

export function estimatePrivacyRiskFromFindings(indicators = []) {
  const supported = indicators.filter(
    (ind) => ind.matched && Array.isArray(ind.evidence) && ind.evidence.length > 0
  )

  const totalCount = indicators.length || 40
  const supportedCount = supported.length

  const confidence =
    supportedCount >= 15
      ? { label: 'High Confidence', badgeClass: 'badge--success' }
      : supportedCount >= 6
      ? { label: 'Medium Confidence', badgeClass: 'badge--warning' }
      : { label: 'Low Confidence', badgeClass: 'badge--neutral' }

  const assessments = supported.map((ind) => assessFindingPractice(ind))
  const riskFindings = assessments.filter((a) => a.hasRiskSignal && a.reason)

  if (supportedCount < 3) {
    return {
      insufficient: true,
      score: null,
      label: null,
      badgeClass: 'badge--neutral',
      color: 'var(--text-muted)',
      confidence,
      supportedCount,
      totalCount,
      reasons: [],
      findings: riskFindings,
    }
  }

  const avgPracticeRisk =
    assessments.reduce((sum, item) => sum + item.score, 0) / assessments.length
  const score = Math.min(100, Math.max(0, Math.round(avgPracticeRisk * 100)))

  const riskReasons = riskFindings.map((a) => a.reason)
  const fallbackReasons = assessments
    .filter((a) => a.reason)
    .map((a) => a.reason)
  const reasons = (riskReasons.length > 0 ? riskReasons : fallbackReasons).slice(0, 3)
  const reportFindings = riskFindings.length > 0 ? riskFindings : assessments.filter((a) => a.reason)

  if (score >= 65) {
    return {
      insufficient: false,
      score,
      label: 'High',
      badgeClass: 'badge--error',
      color: 'var(--color-error)',
      confidence,
      supportedCount,
      totalCount,
      reasons,
      findings: reportFindings,
    }
  }
  if (score >= 35) {
    return {
      insufficient: false,
      score,
      label: 'Medium',
      badgeClass: 'badge--warning',
      color: 'var(--color-warning)',
      confidence,
      supportedCount,
      totalCount,
      reasons,
      findings: reportFindings,
    }
  }
  return {
    insufficient: false,
    score,
    label: 'Low',
    badgeClass: 'badge--success',
    color: 'var(--color-success)',
    confidence,
    supportedCount,
    totalCount,
    reasons,
    findings: reportFindings,
  }
}

