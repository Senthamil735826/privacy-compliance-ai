import React, { useMemo, useState } from 'react'
import { Copy, Check, Download, FileText, ChevronDown } from 'lucide-react'
import { PRIMARY_MAP, SECONDARY_INDICATORS } from '../data/indicatorsData'

const INDICATOR_META_MAP = Object.fromEntries(SECONDARY_INDICATORS.map((i) => [i.id, i]))

function normalizeText(str) {
  return (str || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function findChunkForEvidence(evText, chunks) {
  if (!evText || !Array.isArray(chunks) || chunks.length === 0) return null
  const needle = normalizeText(evText).slice(0, 120)
  if (!needle) return null
  for (const ch of chunks) {
    const hay = normalizeText(ch.text)
    if (hay.includes(needle)) {
      return ch
    }
  }
  return null
}

function getPlainResult(ind) {
  if (!ind.matched) {
    return { label: 'Missing', badgeClass: 'badge--error', explanation: 'No clear statement addressing this requirement was found in the policy.' }
  }
  const q = ind.evidence_quality || 'Medium'
  if (q === 'Strong') {
    return { label: 'Clear', badgeClass: 'badge--success', explanation: 'The policy includes specific text addressing this privacy requirement.' }
  }
  if (q === 'Weak') {
    return { label: 'Limited', badgeClass: 'badge--warning', explanation: 'Some related wording was found, though the details may be brief or partial.' }
  }
  return { label: 'Found', badgeClass: 'badge--success', explanation: 'Relevant policy text was found for this privacy requirement.' }
}

export function SectionAuditReport({ analysis, filename }) {
  const [copied, setCopied] = useState(false)

  const sections = useMemo(() => {
    if (!analysis?.indicators?.length) return []
    const chunks = Array.isArray(analysis.chunks) ? analysis.chunks : []
    const groupsMap = new Map()
    const missingFindings = []

    for (const ind of analysis.indicators) {
      const meta = INDICATOR_META_MAP[ind.id] || {}
      const areaName = PRIMARY_MAP[ind.primary || meta.primary]?.shortName || ind.primary || 'Privacy'
      const resultInfo = getPlainResult(ind)
      const evList = Array.isArray(ind.evidence) ? ind.evidence : []

      if (!ind.matched || evList.length === 0) {
        missingFindings.push({
          key: `${ind.id}-missing`,
          id: ind.id,
          requirement: ind.name || meta.name || ind.id,
          description: meta.description || '',
          area: areaName,
          policyText: null,
          reference: null,
          ...resultInfo,
        })
        continue
      }

      const primaryEv = evList[0]
      const matchedChunk = findChunkForEvidence(primaryEv.text, chunks)
      const chunkId = matchedChunk?.chunk_id ?? null
      const pageRef = primaryEv.page ?? matchedChunk?.page ?? null

      const refParts = []
      if (pageRef !== null && pageRef !== undefined) refParts.push(`Page ${pageRef}`)
      if (chunkId !== null && chunkId !== undefined) refParts.push(`Section ${chunkId}`)
      const reference = refParts.length > 0 ? refParts.join(' · ') : null

      const groupKey = chunkId !== null ? `section-${chunkId}` : 'section-other'
      const groupTitle = chunkId !== null ? `Policy Section ${chunkId}` : 'Matched Policy Excerpts'

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          key: groupKey,
          order: chunkId ?? 9999,
          title: groupTitle,
          reference,
          findings: [],
        })
      }

      groupsMap.get(groupKey).findings.push({
        key: `${ind.id}-${groupKey}`,
        id: ind.id,
        requirement: ind.name || meta.name || ind.id,
        description: meta.description || '',
        area: areaName,
        policyText: primaryEv.text,
        source: primaryEv.source || (Array.isArray(ind.sources) ? ind.sources.join(', ') : null),
        reference,
        ...resultInfo,
      })
    }

    const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => a.order - b.order)

    if (missingFindings.length > 0) {
      sortedGroups.push({
        key: 'section-missing',
        order: 10000,
        title: 'Unclear or Missing Requirements',
        reference: null,
        findings: missingFindings,
      })
    }

    return sortedGroups
  }, [analysis])

  const plainTextReport = useMemo(() => {
    if (!sections.length) return ''
    const docName = filename || analysis?.document?.filename || 'Privacy Policy'
    const lines = [
      `PRIVACY POLICY AUDIT REPORT`,
      `Document: ${docName}`,
      `Coverage: ${analysis?.compliance_summary?.coverage ?? 'N/A'}% (${analysis?.compliance_summary?.matched ?? 0} of ${analysis?.compliance_summary?.total_indicators ?? 40} requirements found)`,
      '',
    ]

    for (const sec of sections) {
      lines.push(`=== ${sec.title} ===`)
      for (const f of sec.findings) {
        lines.push(`- Requirement: ${f.requirement} (${f.area})`)
        lines.push(`  Result: ${f.label}`)
        if (f.source) lines.push(`  Source: ${f.source}`)
        if (f.reference) lines.push(`  Reference: ${f.reference}`)
        lines.push(`  Explanation: ${f.explanation}`)
        if (f.policyText) {
          lines.push(`  Policy Text: "${f.policyText}"`)
        }
        lines.push('')
      }
    }
    return lines.join('\n')
  }, [sections, filename, analysis])

  if (!sections.length) return null

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(plainTextReport)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard fallback ignored if blocked
    }
  }

  function handleDownload() {
    const blob = new Blob([plainTextReport], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const baseName = (filename || analysis?.document?.filename || 'privacy-policy').replace(/\.pdf$/i, '')
    a.download = `${baseName}-audit-report.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="card" style={{ marginTop: '20px' }}>
      <div
        className="card-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}
      >
        <div>
          <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={18} style={{ color: 'var(--accent-primary)' }} />
            <span>Section-by-Section Policy Report</span>
          </h3>
          <p className="card-subtitle">
            Findings grouped by policy section using actual extracted text. Click any item to expand details.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy Report'}</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleDownload}>
            <Download size={14} />
            <span>Download (.txt)</span>
          </button>
        </div>
      </div>

      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {sections.map((section) => (
          <div key={section.key}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '8px',
                paddingBottom: '6px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <strong style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>{section.title}</strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {section.findings.length} finding{section.findings.length > 1 ? 's' : ''}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {section.findings.map((finding) => (
                <details
                  key={finding.key}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-card-elevated)',
                    overflow: 'hidden',
                  }}
                >
                  <summary
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      listStyle: 'none',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '200px' }}>
                      <ChevronDown size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                      <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                        {finding.requirement}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {finding.source && (
                        <span className="badge badge--neutral">{finding.source}</span>
                      )}
                      {finding.reference && (
                        <span className="badge badge--neutral">{finding.reference}</span>
                      )}
                      <span className={`badge ${finding.badgeClass}`}>{finding.label}</span>
                    </div>
                  </summary>

                  <div
                    style={{
                      padding: '12px 14px',
                      borderTop: '1px solid var(--border-subtle)',
                      background: 'var(--bg-card)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      fontSize: '0.8125rem',
                    }}
                  >
                    {finding.description && (
                      <div style={{ color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--text-primary)' }}>Requirement:</strong> {finding.description}
                      </div>
                    )}
                    <div style={{ color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Explanation:</strong> {finding.explanation}
                    </div>
                    {finding.policyText ? (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '6px',
                          background: 'var(--bg-quote)',
                          borderLeft: '3px solid var(--accent-primary)',
                          color: 'var(--text-primary)',
                          fontStyle: 'italic',
                          lineHeight: 1.55,
                        }}
                      >
                        "{finding.policyText}"
                      </div>
                    ) : (
                      <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        No supporting text was found in the policy for this requirement.
                      </div>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

