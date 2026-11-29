import { PRIMARY_CATEGORIES, SECONDARY_INDICATORS } from './indicatorsData.js'

const PRIMARY_MAP = new Map(PRIMARY_CATEGORIES.map((cat) => [cat.id, cat]))

function normalizeForMatch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenizeQuery(query) {
  return normalizeForMatch(query)
    .split(/\s+/)
    .filter(Boolean)
}

function scoreFieldMatch(fieldText, queryNorm, tokens, weight = 1) {
  const normalized = normalizeForMatch(fieldText)
  if (!normalized || !queryNorm) return 0
  if (normalized === queryNorm) return 120 * weight
  if (normalized.startsWith(queryNorm)) return 80 * weight
  if (normalized.includes(queryNorm)) return 50 * weight
  if (tokens.length > 1 && tokens.every((token) => normalized.includes(token))) {
    return 35 * weight
  }
  return 0
}

/**
 * Extract a concise excerpt centered around the matched query term.
 */
export function buildExcerptSnippet(text, query, maxLength = 145) {
  const cleanText = String(text || '').replace(/\s+/g, ' ').trim()
  if (!cleanText) return ''
  if (cleanText.length <= maxLength) return cleanText

  const lowerText = cleanText.toLowerCase()
  const lowerQuery = normalizeForMatch(query)
  const firstToken = tokenizeQuery(query)[0] || ''
  let hitIdx = lowerQuery ? lowerText.indexOf(lowerQuery) : -1
  if (hitIdx === -1 && firstToken) {
    hitIdx = lowerText.indexOf(firstToken)
  }

  if (hitIdx <= 24) {
    return `${cleanText.slice(0, maxLength - 1).trimEnd()}…`
  }

  const start = Math.max(0, hitIdx - 40)
  const slice = cleanText.slice(start, start + maxLength - 2).trim()
  return `${start > 0 ? '…' : ''}${slice}${start + maxLength - 2 < cleanText.length ? '…' : ''}`
}

function buildPolicyResults({ library, activeDocumentId, queryNorm, tokens }) {
  if (!Array.isArray(library) || library.length === 0) return []

  const scored = []
  for (const entry of library) {
    const appName = entry?.appName || entry?.analysis?.document?.metadata?.app_name || ''
    const policyTitle = entry?.analysis?.document?.metadata?.policy_name || ''
    const score =
      scoreFieldMatch(entry?.name, queryNorm, tokens, 3) +
      scoreFieldMatch(appName, queryNorm, tokens, 3) +
      scoreFieldMatch(entry?.id, queryNorm, tokens, 2) +
      scoreFieldMatch(policyTitle, queryNorm, tokens, 1.5) +
      scoreFieldMatch(entry?.sourceType, queryNorm, tokens, 1)

    if (score <= 0) continue

    const isActive = Boolean(activeDocumentId && entry?.id === activeDocumentId)
    const isComplete = Boolean(entry?.analysis?.indicators?.length)
    scored.push({
      key: `policy:${entry.id}`,
      type: 'policy',
      title: entry.name || 'Untitled Policy',
      subtitle: appName ? `${appName} · ${entry.date || 'Audited'}` : entry.date || 'Policy Document',
      badge: isActive ? 'Active' : entry.coverage || (isComplete ? 'Audited' : 'Saved'),
      badgeVariant: isActive ? 'accent' : isComplete ? 'success' : 'neutral',
      score: score + (isActive ? 5 : 0),
      entry,
    })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 4)
}

function buildIndicatorResults({ analysis, queryNorm, tokens }) {
  const analysisMap = new Map()
  if (Array.isArray(analysis?.indicators)) {
    for (const item of analysis.indicators) {
      analysisMap.set(item.id, item)
    }
  }
  const hasAnalysis = analysisMap.size > 0

  const scored = []
  for (const ind of SECONDARY_INDICATORS) {
    const primaryCat = PRIMARY_MAP.get(ind.primary)
    const primaryLabel = primaryCat ? `${ind.primary} · ${primaryCat.shortName}` : ind.primary
    const keywordsText = Array.isArray(ind.keywords) ? ind.keywords.join(' ') : ''

    const score =
      scoreFieldMatch(ind.id, queryNorm, tokens, 4) +
      scoreFieldMatch(ind.name, queryNorm, tokens, 3) +
      scoreFieldMatch(ind.piplArticle, queryNorm, tokens, 2) +
      scoreFieldMatch(primaryLabel, queryNorm, tokens, 1.5) +
      scoreFieldMatch(ind.description, queryNorm, tokens, 1.2) +
      scoreFieldMatch(keywordsText, queryNorm, tokens, 1)

    if (score <= 0) continue

    const live = analysisMap.get(ind.id)
    const badge = !hasAnalysis ? 'Framework' : live?.matched ? 'Found' : 'Not Found'
    const badgeVariant = !hasAnalysis ? 'neutral' : live?.matched ? 'success' : 'error'

    scored.push({
      key: `indicator:${ind.id}`,
      type: 'indicator',
      indicatorId: ind.id,
      title: `${ind.id} — ${ind.name}`,
      subtitle: `${primaryLabel}${ind.piplArticle ? ` · ${ind.piplArticle}` : ''}`,
      badge,
      badgeVariant,
      score,
    })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 5)
}

function findMatchingIndicatorForPassage(passageText, indicators) {
  const normPassage = normalizeForMatch(passageText)
  if (!normPassage || !Array.isArray(indicators)) return null

  const snippetProbe = normPassage.slice(0, 90)
  for (const ind of indicators) {
    const evList = Array.isArray(ind?.evidence) ? ind.evidence : []
    for (const ev of evList) {
      const evText = normalizeForMatch(typeof ev === 'string' ? ev : ev?.text)
      if (!evText) continue
      const evProbe = evText.slice(0, 90)
      if (normPassage.includes(evProbe) || evText.includes(snippetProbe)) {
        return ind
      }
    }
  }
  return null
}

function buildEvidenceResults({ analysis, semanticResults, query, queryNorm, tokens }) {
  const indicators = Array.isArray(analysis?.indicators) ? analysis.indicators : []
  const metaMap = new Map(SECONDARY_INDICATORS.map((item) => [item.id, item]))
  const results = []
  const seenNormalized = new Set()

  // 1. Direct text/keyword matches across current policy's extracted indicator evidence
  for (const ind of indicators) {
    const evList = Array.isArray(ind?.evidence) ? ind.evidence : []
    const indMeta = metaMap.get(ind.id)
    const indTitle = ind.name || indMeta?.name || ind.id

    evList.forEach((ev, idx) => {
      const text = typeof ev === 'string' ? ev : ev?.text || ''
      if (!text) return
      const matches = Array.isArray(ev?.matches) ? ev.matches.join(' ') : ''
      const source = ev?.source || ''

      const score =
        scoreFieldMatch(text, queryNorm, tokens, 2.5) +
        scoreFieldMatch(matches, queryNorm, tokens, 2) +
        scoreFieldMatch(ind.id, queryNorm, tokens, 1.5) +
        scoreFieldMatch(indTitle, queryNorm, tokens, 1.2) +
        scoreFieldMatch(source, queryNorm, tokens, 1)

      if (score <= 0) return

      const normKey = normalizeForMatch(text).slice(0, 160)
      if (seenNormalized.has(normKey)) return
      seenNormalized.add(normKey)

      const pageNum = ev?.page || ev?.page_number
      results.push({
        key: `evidence:${ind.id}:${idx}`,
        type: 'evidence',
        indicatorId: ind.id,
        evidenceText: text,
        title: `${ind.id} · ${indTitle}`,
        subtitle: buildExcerptSnippet(text, query),
        badge: pageNum ? `Page ${pageNum}` : 'Verified Quote',
        badgeVariant: 'warning',
        score,
      })
    })
  }

  // 2. Real semantic search hits returned by POST /api/policy/search (deduplicated)
  if (Array.isArray(semanticResults) && semanticResults.length > 0) {
    for (const chunk of semanticResults) {
      const text = String(chunk?.text || '').trim()
      if (!text) continue

      const normKey = normalizeForMatch(text).slice(0, 160)
      if (seenNormalized.has(normKey)) continue
      seenNormalized.add(normKey)

      const linkedIndicator = findMatchingIndicatorForPassage(text, indicators)
      const simPct =
        typeof chunk?.similarity === 'number' && Number.isFinite(chunk.similarity)
          ? `${Math.max(0, Math.min(100, Math.round(chunk.similarity * 100)))}% match`
          : 'Policy Passage'

      results.push({
        key: `semantic:${chunk?.chunk_id ?? seenNormalized.size}`,
        type: 'evidence',
        indicatorId: linkedIndicator?.id || null,
        evidenceText: linkedIndicator ? text : null,
        semanticChunkText: text,
        title: linkedIndicator
          ? `${linkedIndicator.id} · ${linkedIndicator.name}`
          : 'Semantic Policy Passage',
        subtitle: buildExcerptSnippet(text, query),
        badge: simPct,
        badgeVariant: 'accent',
        score: 25 + (typeof chunk?.similarity === 'number' ? chunk.similarity * 20 : 0),
      })
    }
  }

  results.sort((a, b) => b.score - a.score)
  return results.slice(0, 5)
}

/**
 * Group matching policy documents, privacy indicators, and supporting evidence for global search.
 */
export function buildGlobalSearchGroups({
  query,
  library = [],
  activeDocumentId = null,
  analysis = null,
  semanticResults = [],
}) {
  const trimmed = String(query || '').trim()
  if (!trimmed) {
    return { groups: [], flatResults: [] }
  }

  const queryNorm = normalizeForMatch(trimmed)
  const tokens = tokenizeQuery(trimmed)

  const policyItems = buildPolicyResults({ library, activeDocumentId, queryNorm, tokens })
  const indicatorItems = buildIndicatorResults({ analysis, queryNorm, tokens })
  const evidenceItems = buildEvidenceResults({
    analysis,
    semanticResults,
    query: trimmed,
    queryNorm,
    tokens,
  })

  let optionIndex = 0
  const groups = []
  for (const [id, label, rawItems] of [
    ['policy', 'Policy Documents', policyItems],
    ['indicator', 'Privacy Indicators', indicatorItems],
    ['evidence', 'Supporting Evidence', evidenceItems],
  ]) {
    if (rawItems.length === 0) continue
    const items = rawItems.map((item) => {
      const idx = optionIndex
      optionIndex += 1
      return { ...item, optionIndex: idx }
    })
    groups.push({ id, label, items })
  }

  const flatResults = groups.flatMap((group) => group.items)
  return { groups, flatResults }
}
