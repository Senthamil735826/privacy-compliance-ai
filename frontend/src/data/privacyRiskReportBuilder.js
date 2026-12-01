import { jsPDF } from 'jspdf'
import { estimatePrivacyRiskFromFindings } from './privacyRiskEstimator.js'

export const REPORT_DISCLAIMER =
  'This report is an automated estimate based only on the submitted policy text. It does not verify the app’s actual practices, may be incomplete or inaccurate, and is not legal advice.'

const PLACEHOLDER_VALUES = new Set([
  '',
  'unknown',
  'unknown organization',
  'not specified',
  'not found',
  'n/a',
  'na',
  'none',
  'pasted policy text',
])

function isValidMetaValue(val) {
  if (val === null || val === undefined) return false
  const trimmed = String(val).trim()
  return Boolean(trimmed) && !PLACEHOLDER_VALUES.has(trimmed.toLowerCase())
}

function cleanVersionValue(val) {
  if (!isValidMetaValue(val)) return null
  return String(val).trim().replace(/\.+$/, '')
}

function restoreCasingFromText(candidate, rawSources = []) {
  if (!isValidMetaValue(candidate)) return null
  const trimmed = String(candidate).trim()
  const lower = trimmed.toLowerCase()
  for (const src of rawSources) {
    if (!src || typeof src !== 'string') continue
    const normalizedSrc = src.replace(/\s+/g, ' ')
    const idx = normalizedSrc.toLowerCase().indexOf(lower)
    if (idx !== -1) {
      const slice = normalizedSrc.slice(idx, idx + trimmed.length).trim()
      if (slice) return slice
    }
  }
  return trimmed
}

/**
 * Extract Company and App Profile using the entered App Name verbatim (never guessed
 * from policy text) and verified document metadata without company name fields.
 */
export function extractVerifiedProfile(analysis, activeLibraryEntry = null, activeDocumentName = '') {
  const meta = analysis?.document?.metadata || {}
  const indicators = Array.isArray(analysis?.indicators) ? analysis.indicators : []

  const isTextOnly =
    activeLibraryEntry?.sourceType === 'text' ||
    analysis?.document?.filename === 'Pasted Policy Text'

  const auditName =
    activeLibraryEntry?.name ||
    activeDocumentName ||
    analysis?.document?.filename ||
    'Privacy Policy Audit'

  const casingSources = []
  if (activeLibraryEntry?.pastedText) casingSources.push(activeLibraryEntry.pastedText)
  if (Array.isArray(analysis?.chunks)) {
    analysis.chunks.forEach((c) => {
      if (typeof c === 'string') casingSources.push(c)
      else if (c?.text) casingSources.push(c.text)
    })
  }

  // App Name: strictly verbatim as entered by the user; never guessed from policy text
  const rawAppName = activeLibraryEntry?.appName ?? meta.app_name
  const appName = typeof rawAppName === 'string' && rawAppName.trim() ? rawAppName.trim() : null

  // 3. Document Name (uploaded filename, or an explicit policy title found in text)
  let documentName = null
  const docFilename = analysis?.document?.filename
  if (!isTextOnly && isValidMetaValue(docFilename)) {
    documentName = docFilename.trim()
  } else {
    const b1Ind = indicators.find((i) => i.id === 'B1' && i.matched && i.evidence?.length)
    if (b1Ind) {
      const b1Text = b1Ind.evidence[0]?.text || ''
      const m = b1Text.match(
        /(?:privacy policy name|document title|policy title|policy name)[:\s]+([^\n\r.]{2,120})/i
      )
      if (m && isValidMetaValue(m[1])) {
        documentName = restoreCasingFromText(m[1].trim(), casingSources)
      }
    }
    if (
      !documentName &&
      isValidMetaValue(meta.policy_name) &&
      meta.policy_name.trim().toLowerCase() !== auditName.trim().toLowerCase()
    ) {
      documentName = restoreCasingFromText(meta.policy_name, casingSources)
    }
  }

  // 4. Policy Date (effective date / last updated if found)
  const rawEffective = isValidMetaValue(meta.effective_date)
    ? restoreCasingFromText(meta.effective_date, casingSources)
    : null
  const rawUpdated = isValidMetaValue(meta.last_updated)
    ? restoreCasingFromText(meta.last_updated, casingSources)
    : null

  let policyDate = null
  if (rawEffective && rawUpdated && rawEffective.toLowerCase() !== rawUpdated.toLowerCase()) {
    policyDate = `Effective ${rawEffective} (Last Updated ${rawUpdated})`
  } else if (rawEffective) {
    policyDate = rawEffective
  } else if (rawUpdated) {
    policyDate = `Updated ${rawUpdated}`
  }

  // 5. Version
  const version = cleanVersionValue(meta.version)

  return {
    appName,
    documentName,
    policyDate,
    version,
  }
}

function formatAuditDate(activeLibraryEntry) {
  if (activeLibraryEntry?.date && String(activeLibraryEntry.date).trim()) {
    return String(activeLibraryEntry.date).trim()
  }
  const sourceDate = activeLibraryEntry?.auditedAt
    ? new Date(activeLibraryEntry.auditedAt)
    : new Date()
  if (Number.isNaN(sourceDate.getTime())) {
    return new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }
  return sourceDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * Generate one concise, evidence-grounded conclusion and recommendation paragraph.
 * Recommends whether to consider using the app, use it cautiously, or avoid sharing
 * sensitive information until concerns are clarified, without claiming it is definitely safe or unsafe.
 */
export function buildConclusionAndRecommendation(privacyRisk, riskFindings = []) {
  if (!privacyRisk || privacyRisk.insufficient) {
    const supported = privacyRisk?.supportedCount ?? 0
    const total = privacyRisk?.totalCount ?? 40
    return `Only ${supported} of ${total} privacy topics had clear supporting text in the submitted material, which is not enough information to estimate privacy risk reliably. You should avoid sharing sensitive information until these privacy practices and missing disclosures are clarified, as the submitted text alone does not establish how data is handled.`
  }

  const gapCount = Math.max(0, (privacyRisk.totalCount || 40) - (privacyRisk.supportedCount || 0))
  const topTopics = riskFindings
    .slice(0, 3)
    .map((f) => f.topic)
    .filter(Boolean)
  const topicsPhrase =
    topTopics.length > 0
      ? ` including ${topTopics.join(', ')}`
      : ''
  const gapSentence =
    gapCount > 0
      ? ` In addition, ${gapCount} of ${privacyRisk.totalCount} topics lacked clear policy text.`
      : ''

  if (privacyRisk.label === 'High') {
    return `Based on the submitted policy text, the audit produced a High estimated privacy risk (${privacyRisk.score}/100, ${privacyRisk.confidence.label}) driven by ${riskFindings.length} identified risk area${riskFindings.length === 1 ? '' : 's'}${topicsPhrase}.${gapSentence} Because of these potential exposure factors, you should avoid sharing sensitive information until concerns are clarified and review any opt-out or deletion controls carefully.`
  }

  if (privacyRisk.label === 'Medium' || privacyRisk.confidence?.label === 'Low Confidence') {
    return `Based on the submitted policy text, the audit produced a ${privacyRisk.label} estimated privacy risk (${privacyRisk.score}/100, ${privacyRisk.confidence.label})${topTopics.length > 0 ? `, with notable risk areas${topicsPhrase}` : ''}.${gapSentence} You should use the app cautiously, limit non-essential personal details, and check available privacy settings before granting broad permissions.`
  }

  return `Based on the submitted policy text, the audit produced a Low estimated privacy risk (${privacyRisk.score}/100, ${privacyRisk.confidence.label})${topTopics.length > 0 ? `, though some standard data-handling considerations remain${topicsPhrase}` : ''}.${gapSentence} You may consider using the app while maintaining normal privacy precautions and reviewing its permission controls, keeping in mind that policy text alone does not verify runtime practices.`
}

/**
 * Build non-empty display rows for the Company and App Profile section (App Name only).
 */
export function buildProfileRows(profile) {
  if (!profile) return []
  return [
    { label: 'App Name', value: profile.appName },
    { label: 'Document Name', value: profile.documentName },
    { label: 'Policy Date', value: profile.policyDate },
    { label: 'Version', value: profile.version },
  ].filter((row) => Boolean(row.value))
}

/**
 * Assemble the complete, consistent report model directly from actual audit data
 * and the existing privacyRiskEstimator result.
 */
export function buildAuditRiskReportData({
  analysis,
  activeDocumentName = '',
  activeLibraryEntry = null,
  privacyRisk: providedPrivacyRisk = null,
}) {
  if (!analysis || !Array.isArray(analysis.indicators) || analysis.indicators.length === 0) {
    return null
  }

  const privacyRisk = providedPrivacyRisk || estimatePrivacyRiskFromFindings(analysis.indicators)
  const auditName =
    activeLibraryEntry?.name ||
    activeDocumentName ||
    analysis?.document?.filename ||
    'Privacy Policy Audit'
  const auditDate = formatAuditDate(activeLibraryEntry)
  const profile = extractVerifiedProfile(analysis, activeLibraryEntry, activeDocumentName)
  const riskFindings = Array.isArray(privacyRisk.findings) ? privacyRisk.findings : []
  const infoGapCount = Math.max(0, (privacyRisk.totalCount || 40) - (privacyRisk.supportedCount || 0))
  const conclusion = buildConclusionAndRecommendation(privacyRisk, riskFindings)

  const wf = analysis.agent_workflow || null
  const readyNames = (wf?.ready_providers || []).map((p) => p.name).filter(Boolean)
  const unavailableNames = (wf?.unavailable_providers || [])
    .map((p) => `${p.name} (${p.status_label || p.status || 'Unavailable'})`)
    .filter(Boolean)
  const agentVerification = {
    hasWorkflow: Boolean(wf),
    status: wf?.status || 'not_run',
    deterministicChecked: wf?.total_deterministic_indicators ?? analysis.indicators.length,
    verifiedQuotes: wf?.evidence_verification?.verified_quotes ?? 0,
    totalQuotes: wf?.evidence_verification?.total_quotes ?? 0,
    aiReviewedCount: wf?.reviewed_indicator_ids?.length ?? 0,
    aiReviewedIndicatorIds: wf?.reviewed_indicator_ids || [],
    aiReviewedCategories: wf?.reviewed_categories || [],
    realProvidersUsed: readyNames,
    unavailableProviders: unavailableNames,
    disagreementsCount: wf?.disagreements?.length ?? 0,
    failedEvaluationsCount: wf?.failed_evaluations?.length ?? 0,
    mockAgentsUsed: Boolean(wf?.mock_agents_used),
    summaryText:
      wf?.coordination?.summary ||
      'Deterministic rule matching and Evidence Verifier checked all 40 indicators; live AI consensus was not executed for this audit.',
  }

  return {
    auditName,
    auditDate,
    profile,
    estimatedRisk: {
      insufficient: Boolean(privacyRisk.insufficient),
      score: privacyRisk.score,
      label: privacyRisk.label,
      confidenceLabel: privacyRisk.confidence?.label || 'Low Confidence',
      supportedCount: privacyRisk.supportedCount ?? 0,
      totalCount: privacyRisk.totalCount ?? analysis.indicators.length,
      infoGapCount,
      reasons: Array.isArray(privacyRisk.reasons) ? privacyRisk.reasons : [],
    },
    riskFindings,
    agentVerification,
    conclusion,
    disclaimer: REPORT_DISCLAIMER,
  }
}

/**
 * Normalize Unicode characters that standard PDF WinAnsi Helvetica fonts cannot render cleanly.
 */
export function normalizePdfText(value) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF\u25AA]/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function getRiskColors(level) {
  if (level === 'High') {
    return { text: [185, 28, 28], bg: [254, 242, 242], border: [239, 68, 68] }
  }
  if (level === 'Medium') {
    return { text: [180, 83, 9], bg: [255, 251, 235], border: [245, 158, 11] }
  }
  return { text: [21, 128, 61], bg: [240, 253, 244], border: [34, 197, 94] }
}

/**
 * Build a clean, readable multi-page jsPDF document for the given report model.
 */
export function createAuditRiskPdfDocument(reportData) {
  if (!reportData) return null

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 16
  const marginTop = 18
  const marginBottom = 18
  const contentWidth = pageWidth - marginX * 2
  const maxY = pageHeight - marginBottom

  let y = marginTop

  function addNewPage() {
    doc.addPage()
    y = marginTop
  }

  function ensureSpace(heightNeeded) {
    if (y + heightNeeded > maxY) {
      addNewPage()
      return true
    }
    return false
  }

  function drawSectionHeading(number, title) {
    ensureSpace(16)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12.5)
    doc.setTextColor(30, 41, 59)
    doc.text(normalizePdfText(`${number}. ${title}`), marginX, y)
    y += 2.5
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.35)
    doc.line(marginX, y, pageWidth - marginX, y)
    y += 5.5
  }

  function drawWrappedText(text, { fontSize = 10, style = 'normal', color = [51, 65, 85], x = marginX, width = contentWidth, lineHeight = 4.8 } = {}) {
    const clean = normalizePdfText(text)
    if (!clean) return
    doc.setFont('helvetica', style)
    doc.setFontSize(fontSize)
    doc.setTextColor(...color)
    const lines = doc.splitTextToSize(clean, width)
    for (const line of lines) {
      if (y + lineHeight > maxY) {
        addNewPage()
        doc.setFont('helvetica', style)
        doc.setFontSize(fontSize)
        doc.setTextColor(...color)
      }
      doc.text(line, x, y)
      y += lineHeight
    }
  }

  // ---- Report Title Banner ----
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.4)

  const titleLines = doc.splitTextToSize(normalizePdfText(reportData.auditName), contentWidth - 10)
  const bannerHeight = 16 + titleLines.length * 6
  doc.roundedRect(marginX, y - 4, contentWidth, bannerHeight, 2, 2, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(79, 70, 229)
  doc.text('PRIVACY COMPLIANCE AI - PRIVACY RISK AUDIT REPORT', marginX + 5, y + 1.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(15, 23, 42)
  let titleY = y + 8.5
  for (const line of titleLines) {
    doc.text(line, marginX + 5, titleY)
    titleY += 6
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(71, 85, 105)
  doc.text(normalizePdfText(`Audit Date: ${reportData.auditDate}`), marginX + 5, titleY + 1)
  y = y - 4 + bannerHeight + 8

  // ---- 1. Company and App Profile ----
  drawSectionHeading(1, 'Company and App Profile')

  const profileRows = buildProfileRows(reportData.profile)

  if (profileRows.length === 0) {
    drawWrappedText(
      'No app name, document title, policy date, or version details were found in the submitted material.',
      { fontSize: 9.5, style: 'italic', color: [100, 116, 139] }
    )
    y += 3
  } else {
    for (const row of profileRows) {
      const valLines = doc.splitTextToSize(normalizePdfText(row.value), contentWidth - 40)
      const needed = Math.max(5.5, valLines.length * 4.8)
      ensureSpace(needed + 1)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(71, 85, 105)
      doc.text(`${row.label}:`, marginX, y)

      doc.setFont('helvetica', 'normal')
      doc.setTextColor(15, 23, 42)
      let rowY = y
      for (const line of valLines) {
        doc.text(line, marginX + 38, rowY)
        rowY += 4.8
      }
      y = rowY + 1
    }
    y += 3
  }

  // ---- 2. Estimated Privacy Risk ----
  drawSectionHeading(2, 'Estimated Privacy Risk')

  const er = reportData.estimatedRisk
  const riskColors = getRiskColors(er.insufficient ? 'Medium' : er.label)
  const riskBoxHeight = er.infoGapCount > 0 ? 27 : 20
  ensureSpace(riskBoxHeight + 4)

  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(...(er.insufficient ? [148, 163, 184] : riskColors.border))
  doc.setLineWidth(0.45)
  doc.roundedRect(marginX, y - 2, contentWidth, riskBoxHeight, 2, 2, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...(er.insufficient ? [71, 85, 105] : riskColors.text))
  const scoreHeadline = er.insufficient
    ? 'Not enough information to estimate'
    : `Score: ${er.score} / 100  |  Rating: ${er.label}`
  doc.text(normalizePdfText(scoreHeadline), marginX + 5, y + 4.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(51, 65, 85)
  doc.text(
    normalizePdfText(`Confidence Level: ${er.confidenceLabel} (${er.supportedCount} of ${er.totalCount} topics with supporting policy text)`),
    marginX + 5,
    y + 11.5
  )

  if (er.infoGapCount > 0) {
    doc.setFontSize(8.8)
    doc.setTextColor(100, 116, 139)
    doc.text(
      normalizePdfText(`Information gap: ${er.infoGapCount} of ${er.totalCount} topics had no clear policy text (reduces confidence only).`),
      marginX + 5,
      y + 18
    )
  }

  y += riskBoxHeight + 5

  // ---- 3. Risk Findings ----
  drawSectionHeading(3, 'Risk Findings')

  if (reportData.riskFindings.length === 0) {
    drawWrappedText(
      er.insufficient
        ? 'Not enough supporting policy text was found to list detailed risk findings.'
        : 'No elevated privacy risk practices were identified in the matched policy excerpts.',
      { fontSize: 9.5, style: 'italic', color: [100, 116, 139] }
    )
    y += 4
  } else {
    for (let i = 0; i < reportData.riskFindings.length; i++) {
      const finding = reportData.riskFindings[i]
      const fColors = getRiskColors(finding.riskLevel)

      const titleText = normalizePdfText(`${i + 1}. ${finding.topic}${finding.id ? ` (${finding.id})` : ''}`)
      const metaText = normalizePdfText(
        `Risk Level: ${finding.riskLevel}   |   Likelihood: ${finding.likelihoodLabel}   |   Impact: ${finding.impactLabel}`
      )
      const reasonText = normalizePdfText(finding.reason || '')
      const excerptText = normalizePdfText(finding.excerpt ? `"${finding.excerpt}"` : '')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      const titleLines = doc.splitTextToSize(titleText, contentWidth - 8)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.2)
      const reasonLines = reasonText ? doc.splitTextToSize(reasonText, contentWidth - 8) : []
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8.8)
      const excerptLines = excerptText ? doc.splitTextToSize(excerptText, contentWidth - 14) : []

      const cardHeight =
        6 +
        titleLines.length * 4.6 +
        5 +
        reasonLines.length * 4.4 +
        (excerptLines.length > 0 ? excerptLines.length * 4.2 + 5 : 0) +
        4

      // Keep intact on a page when it fits on one page; otherwise allow natural flow
      if (cardHeight < maxY - marginTop && y + cardHeight > maxY) {
        addNewPage()
      } else {
        ensureSpace(18)
      }

      // Draw card header + left accent bar
      const startY = y
      doc.setFillColor(...fColors.bg)
      doc.setDrawColor(...fColors.border)
      doc.setLineWidth(0.35)
      if (y + cardHeight <= maxY) {
        doc.roundedRect(marginX, y - 2, contentWidth, cardHeight - 2, 1.5, 1.5, 'FD')
      }

      let curY = y + 3
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(15, 23, 42)
      for (const line of titleLines) {
        if (curY + 4.6 > maxY) {
          addNewPage()
          curY = y
        }
        doc.text(line, marginX + 4, curY)
        curY += 4.6
      }

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.8)
      doc.setTextColor(...fColors.text)
      if (curY + 5 > maxY) {
        addNewPage()
        curY = y
      }
      doc.text(metaText, marginX + 4, curY + 0.5)
      curY += 5.5

      if (reasonLines.length > 0) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9.2)
        doc.setTextColor(51, 65, 85)
        for (const line of reasonLines) {
          if (curY + 4.4 > maxY) {
            addNewPage()
            curY = y
          }
          doc.text(line, marginX + 4, curY)
          curY += 4.4
        }
      }

      if (excerptLines.length > 0) {
        curY += 1.5
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(8.8)
        doc.setTextColor(71, 85, 105)
        for (const line of excerptLines) {
          if (curY + 4.2 > maxY) {
            addNewPage()
            curY = y
          }
          doc.setDrawColor(99, 102, 241)
          doc.setLineWidth(0.7)
          doc.line(marginX + 5, curY - 3, marginX + 5, curY + 1)
          doc.text(line, marginX + 8.5, curY)
          curY += 4.2
        }
      }

      y = Math.max(startY + cardHeight + 2, curY + 5)
    }
  }

  // ---- 4. Role-Based Agent & Evidence Verification ----
  const av = reportData.agentVerification || {}
  drawSectionHeading(4, 'Role-Based Agent & Evidence Verification')
  drawWrappedText(
    `Deterministic Scope: ${av.deterministicChecked ?? 40} indicators checked | ` +
      `Evidence Verifier: ${av.verifiedQuotes ?? 0}/${av.totalQuotes ?? 0} quotes verified | ` +
      `Live AI Specialist Consensus: ${av.aiReviewedCount ?? 0} indicator(s) across ${(av.aiReviewedCategories || []).length}/7 categories | ` +
      `Disagreements: ${av.disagreementsCount ?? 0} | Failed Calls: ${av.failedEvaluationsCount ?? 0}`,
    {
      fontSize: 9.2,
      style: 'bold',
      color: [30, 41, 59],
      lineHeight: 4.8,
    }
  )
  drawWrappedText(av.summaryText || '', {
    fontSize: 9.2,
    style: 'normal',
    color: [51, 65, 85],
    lineHeight: 4.6,
  })
  if (Array.isArray(av.realProvidersUsed) && av.realProvidersUsed.length > 0) {
    drawWrappedText(`Operational Real Providers Used: ${av.realProvidersUsed.join(', ')}`, {
      fontSize: 9.0,
      style: 'normal',
      color: [21, 128, 61],
      lineHeight: 4.5,
    })
  }
  if (Array.isArray(av.unavailableProviders) && av.unavailableProviders.length > 0) {
    drawWrappedText(`Unavailable Providers: ${av.unavailableProviders.join(', ')}`, {
      fontSize: 8.8,
      style: 'normal',
      color: [100, 116, 139],
      lineHeight: 4.4,
    })
  }
  y += 4

  // ---- 5. Conclusion and Recommendation ----
  drawSectionHeading(5, 'Conclusion and Recommendation')
  drawWrappedText(reportData.conclusion, {
    fontSize: 9.8,
    style: 'normal',
    color: [30, 41, 59],
    lineHeight: 5.0,
  })
  y += 5

  // ---- 6. Disclaimer ----
  drawSectionHeading(6, 'Disclaimer')
  const disclaimerText = normalizePdfText(reportData.disclaimer)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  const discLines = doc.splitTextToSize(disclaimerText, contentWidth - 8)
  const discHeight = discLines.length * 4.6 + 6
  ensureSpace(discHeight + 2)
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.35)
  doc.roundedRect(marginX, y - 2, contentWidth, discHeight, 1.5, 1.5, 'FD')
  doc.setTextColor(71, 85, 105)
  let discY = y + 3
  for (const line of discLines) {
    doc.text(line, marginX + 4, discY)
    discY += 4.6
  }

  // ---- Page Footer ----
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(
      normalizePdfText(`Privacy Compliance AI  |  ${reportData.auditName}`),
      marginX,
      pageHeight - 8
    )
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    )
  }

  return doc
}

/**
 * Generate and download a clean, readable multi-page PDF report using jsPDF.
 */
export function downloadAuditRiskPdf(reportData) {
  const doc = createAuditRiskPdfDocument(reportData)
  if (!doc) return
  const safeBase = normalizePdfText(reportData.auditName)
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'privacy-audit'
  doc.save(`${safeBase}-privacy-risk-report.pdf`)
}
