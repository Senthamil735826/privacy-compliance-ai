import { useEffect, useRef, useState } from 'react'
import './App.css'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { OverviewView } from './views/OverviewView'
import { IndicatorExplorerView } from './views/IndicatorExplorerView'
import { EvidenceExplorerView } from './views/EvidenceExplorerView'
import { AgentAnalysisView } from './views/AgentAnalysisView'
import { PolicyLibraryView } from './views/PolicyLibraryView'
import { PolicyCompareView } from './views/PolicyCompareView'
import { SettingsView } from './views/SettingsView'
import { TCAMRoutingView } from './views/TCAMRoutingView'
import { AggregationConsistencyView } from './views/AggregationConsistencyView'
import { LegalMappingView } from './views/LegalMappingView'
import { AuditReportsView } from './views/AuditReportsView'
import { savePdfById, getPdfById, deletePdfById } from './data/pdfStorage'

const LOCAL_STORAGE_KEY = 'symbolon_policy_library_v1'

function formatApiError(response, data, fallback) {
  if (response?.status === 429) {
    const retryAfter = response.headers?.get?.('Retry-After')
    return (
      (typeof data?.detail === 'string' && data.detail) ||
      `Too many requests. Please wait ${retryAfter || 'a moment'} seconds before trying again.`
    )
  }
  if (response?.status === 401) {
    return (
      (typeof data?.detail === 'string' && data.detail) ||
      'Unauthorized: this API endpoint requires a valid access token.'
    )
  }
  return typeof data?.detail === 'string' ? data.detail : fallback
}

export default function App() {
  const [currentView, setCurrentView] = useState(() => {
    const hash = window.location.hash.replace('#', '')
    if (hash === 'analyze') return 'overview'
    return hash || 'overview'
  })
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [apiOnline, setApiOnline] = useState(true)

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '')
      if (hash === 'analyze') {
        setCurrentView('overview')
        window.location.hash = '#overview'
      } else if (hash) {
        setCurrentView(hash)
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    if (window.location.hash === '#analyze') {
      window.location.hash = '#overview'
    }
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Document & Analysis State
  const [file, setFile] = useState(null)
  const [activePolicyName, setActivePolicyName] = useState('')
  const [documentId, setDocumentId] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Library of previously analyzed policies
  const [library, setLibrary] = useState(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY)
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })

  // Deep-linking context between views
  const [selectedIndicatorForEvidence, setSelectedIndicatorForEvidence] = useState('B7')
  const [targetIndicatorForAgent, setTargetIndicatorForAgent] = useState(null)
  const [highlightedPolicyRequest, setHighlightedPolicyRequest] = useState(null)
  const [highlightedIndicatorRequest, setHighlightedIndicatorRequest] = useState(null)
  const [evidenceSelectionRequest, setEvidenceSelectionRequest] = useState(null)
  const [loadingSample, setLoadingSample] = useState(false)
  const [auditCompletedToken, setAuditCompletedToken] = useState(0)
  const [openedFromLibraryId, setOpenedFromLibraryId] = useState(null)
  const [liveAgentStatus, setLiveAgentStatus] = useState(null)

  // Fetch verified provider health + role-based agent roster once for Overview/Explorer/Agents sync
  useEffect(() => {
    let active = true
    fetch('/api/agents/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setLiveAgentStatus(data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  function handleInspectIndicatorInEvidence(indicatorId) {
    if (!indicatorId) return
    setSelectedIndicatorForEvidence(indicatorId)
    setCurrentView('evidence')
  }

  function handleUpdateIndicatorAgentReview(indicatorId, evalResult) {
    if (!indicatorId || !evalResult || evalResult.is_simulated) return

    setAnalysis((prev) => {
      if (!prev || !Array.isArray(prev.indicators)) return prev
      const nextIndicators = prev.indicators.map((ind) => {
        if (ind.id !== indicatorId) return ind
        return {
          ...ind,
          agent_review: {
            is_simulated: false,
            mode: 'real_multi_agent',
            indicator_id: indicatorId,
            primary_indicator_id: evalResult.primary_indicator_id || ind.primary,
            requested_evaluators: evalResult.requested_evaluators,
            selected_evaluators: evalResult.selected_evaluators,
            evaluations: evalResult.evaluations || [],
            failed_evaluations: evalResult.failed_evaluations || [],
            aggregation: evalResult.aggregation || {},
            consensus_reached: Boolean(evalResult.aggregation?.consensus_reached),
            has_disagreement: Boolean(evalResult.aggregation?.has_disagreement),
          },
        }
      })

      const prevWorkflow = prev.agent_workflow || {}
      const prevReviewedIds = Array.isArray(prevWorkflow.reviewed_indicator_ids)
        ? prevWorkflow.reviewed_indicator_ids
        : []
      const nextReviewedIds = prevReviewedIds.includes(indicatorId)
        ? prevReviewedIds
        : [...prevReviewedIds, indicatorId]

      const nextWorkflow = {
        ...prevWorkflow,
        reviewed_indicator_ids: nextReviewedIds,
      }

      const updatedAnalysis = {
        ...prev,
        indicators: nextIndicators,
        agent_workflow: nextWorkflow,
      }

      setLibrary((libPrev) =>
        libPrev.map((entry) =>
          entry.id === (prev.document_id || documentId)
            ? { ...entry, analysis: updatedAnalysis }
            : entry
        )
      )

      return updatedAnalysis
    })
  }

  // Load canonical benchmark sample IoT policy from backend
  async function handleLoadSample() {
    setLoadingSample(true)
    setError('')
    try {
      const res = await fetch('/api/policy/sample')
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to load sample policy from backend.')
      }
      const data = await res.json()
      const docId = data.document_id || 'sample_smart_services_policy'
      setAnalysis(data)
      setDocumentId(docId)
      setActivePolicyName(data.document?.filename || 'sample_privacy_policy.pdf')

      const newEntry = {
        id: docId,
        name: data.document?.filename || 'sample_privacy_policy.pdf',
        sourceType: 'pdf',
        auditedAt: new Date().toISOString(),
        date: new Date().toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        matched: data.compliance_summary?.matched || 35,
        total: data.compliance_summary?.total_indicators || 40,
        coverage: `${data.compliance_summary?.coverage || 87.5}%`,
        analysis: data,
      }

      setLibrary((prev) => {
        const filtered = prev.filter((p) => p.name !== newEntry.name && p.id !== docId)
        return [newEntry, ...filtered]
      })
    } catch (err) {
      setError(err.message || 'Error loading canonical sample policy.')
    } finally {
      setLoadingSample(false)
    }
  }

  // Save library changes to localStorage (without binary fileObject)
  useEffect(() => {
    try {
      const serializable = library.map((entry) => {
        const copy = { ...entry }
        delete copy.fileObject
        return copy
      })
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serializable))
    } catch (e) {
      console.error('Failed to save policy library to localStorage:', e)
    }
  }, [library])

  // Periodic lightweight health ping to /api/health
  useEffect(() => {
    async function checkHealth() {
      try {
        const res = await fetch('/api/health')
        setApiOnline(res.ok)
      } catch {
        setApiOnline(false)
      }
    }
    checkHealth()
    const timer = setInterval(checkHealth, 30000)
    return () => clearInterval(timer)
  }, [])

  const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.png', '.jpg', '.jpeg']

  // File selection: validates supported formats and optionally triggers audit
  function handleSelectFile(selectedFile, autoAnalyze = true) {
    if (!selectedFile) return
    setError('')

    const lower = selectedFile.name.toLowerCase()
    if (!SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setError('Unsupported file format. Please select a PDF, Word (.docx), text (.txt), or image (.png/.jpg) file.')
      return
    }

    if (selectedFile.size === 0) {
      setError('The selected file is empty.')
      return
    }

    setFile(selectedFile)

    if (autoAnalyze) {
      handleAnalyze(selectedFile)
    }
  }

  // Upload and execute compliance analysis (requires appName; optionally includes pasted text)
  async function handleAnalyze(fileToAnalyze, additionalText = '', appName = '') {
    const targetFile = fileToAnalyze instanceof File ? fileToAnalyze : file
    if (!targetFile) {
      setError('Select a privacy policy file before starting analysis.')
      return
    }

    const cleanAppName = typeof appName === 'string' ? appName.trim() : ''
    if (!cleanAppName) {
      setError('Please enter an app name before starting the audit.')
      return
    }

    const cleanAdditional = (additionalText || '').trim()
    const additionalWords = cleanAdditional ? cleanAdditional.split(/\s+/).length : 0
    if (additionalWords > 10000) {
      setError('Pasted text exceeds the 10,000-word limit. Please shorten it to 10,000 words or fewer.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const formData = new FormData()
      formData.append('file', targetFile)
      if (cleanAdditional) {
        formData.append('additional_text', additionalText)
      }
      formData.append('app_name', cleanAppName)

      const isPdf = targetFile.name.toLowerCase().endsWith('.pdf')
      const endpoint =
        isPdf && !cleanAdditional
          ? '/api/policy/upload?enrich_tcam=true'
          : '/api/policy/upload-document?enrich_tcam=true'

      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      })

      let data
      try {
        data = await response.json()
      } catch {
        throw new Error('The server returned an invalid response. Verify that the backend is running.')
      }

      if (!response.ok) {
        throw new Error(formatApiError(response, data, 'The backend was unable to process this file.'))
      }

      if (data.status !== 'success' || !Array.isArray(data.indicators) || !data.compliance_summary) {
        throw new Error('The server returned an unexpected response format.')
      }

      const docId = data.document_id || data.document?.document_id || `doc_${Date.now()}`
      if (data.document?.metadata) {
        data.document.metadata.app_name = cleanAppName
      }
      setAnalysis(data)
      setDocumentId(docId)
      setActivePolicyName(targetFile.name)

      // Add to policy library only after extraction and auditing succeed
      const ext = targetFile.name.split('.').pop()?.toLowerCase() || 'file'
      const sourceType = cleanAdditional ? `${ext}+text` : ext
      const newEntry = {
        id: docId,
        name: targetFile.name,
        appName: cleanAppName,
        sourceType,
        auditedAt: new Date().toISOString(),
        date: new Date().toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        matched: data.compliance_summary.matched,
        total: data.compliance_summary.total_indicators || 40,
        coverage: data.compliance_summary.coverage || '0%',
        analysis: data,
        fileObject: isPdf ? targetFile : null,
        pastedText: cleanAdditional ? additionalText : null,
      }

      if (isPdf) {
        savePdfById(docId, targetFile)
      }

      setLibrary((prev) => {
        const filtered = prev.filter((p) => p.name !== targetFile.name)
        return [newEntry, ...filtered]
      })
      setFile(null)
      setOpenedFromLibraryId(null)
      setAuditCompletedToken((c) => c + 1)
    } catch (err) {
      setError(err.message || 'Unable to connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  // Execute compliance analysis on pasted policy text (requires appName)
  async function handleAnalyzeText(pastedText, customAuditName = '', appName = '') {
    const trimmed = (pastedText || '').trim()
    if (!trimmed) {
      setError('Please paste privacy policy text before starting the audit.')
      return
    }
    const cleanAppName = typeof appName === 'string' ? appName.trim() : ''
    if (!cleanAppName) {
      setError('Please enter an app name before starting the audit.')
      return
    }
    const wordCount = trimmed.split(/\s+/).length
    if (wordCount > 10000) {
      setError('Pasted text exceeds the 10,000-word limit. Please shorten it to 10,000 words or fewer.')
      return
    }
    const cleanAuditName = (customAuditName || '').trim() || cleanAppName

    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/policy/analyze-text?enrich_tcam=true', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: pastedText,
          filename: cleanAuditName,
          app_name: cleanAppName,
        }),
      })

      let data
      try {
        data = await response.json()
      } catch {
        throw new Error('The server returned an invalid response. Verify that the backend is running.')
      }

      if (!response.ok) {
        throw new Error(formatApiError(response, data, 'The backend was unable to audit the pasted text.'))
      }

      if (data.status !== 'success' || !Array.isArray(data.indicators) || !data.compliance_summary) {
        throw new Error('The server returned an unexpected response format.')
      }

      const docId = data.document_id || data.document?.document_id || `doc_${Date.now()}`
      if (data.document?.metadata) {
        data.document.metadata.app_name = cleanAppName
      }
      setFile(null)
      setAnalysis(data)
      setDocumentId(docId)
      setActivePolicyName(cleanAuditName)

      const newEntry = {
        id: docId,
        name: cleanAuditName,
        appName: cleanAppName,
        sourceType: 'text',
        auditedAt: new Date().toISOString(),
        date: new Date().toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        matched: data.compliance_summary.matched,
        total: data.compliance_summary.total_indicators || 40,
        coverage: data.compliance_summary.coverage || '0%',
        analysis: data,
        fileObject: null,
        pastedText,
      }

      setLibrary((prev) => [newEntry, ...prev.filter((p) => p.name !== cleanAuditName)])
      setOpenedFromLibraryId(null)
      setAuditCompletedToken((c) => c + 1)
    } catch (err) {
      setError(err.message || 'Unable to connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  // Reset current workspace
  function handleResetAnalysis() {
    setFile(null)
    setAnalysis(null)
    setDocumentId(null)
    setActivePolicyName('')
    setOpenedFromLibraryId(null)
    setError('')
  }

  const initialLibraryRef = useRef(library)

  // Persist library metadata in localStorage and hydrate saved PDFs from IndexedDB on mount
  useEffect(() => {
    let cancelled = false
    async function hydrateLibraryPdfs() {
      const updates = await Promise.all(
        initialLibraryRef.current.map(async (entry) => {
          if (entry.fileObject instanceof Blob || !entry.name?.toLowerCase().endsWith('.pdf')) {
            return null
          }
          const restored = await getPdfById(entry.id)
          return restored ? { id: entry.id, fileObject: restored } : null
        })
      )
      if (cancelled) return
      const restoredMap = new Map(updates.filter(Boolean).map((u) => [u.id, u.fileObject]))
      if (restoredMap.size > 0) {
        setLibrary((prev) =>
          prev.map((item) =>
            restoredMap.has(item.id) && !(item.fileObject instanceof Blob)
              ? { ...item, fileObject: restoredMap.get(item.id) }
              : item
          )
        )
      }
    }
    hydrateLibraryPdfs()
    return () => {
      cancelled = true
    }
  }, [])

  // Load a policy from library into active workspace by record ID (and restore PDF from IndexedDB if needed)
  async function handleSelectPolicyFromLibrary(entry) {
    if (!entry) return
    const matched = library.find((p) => p.id === entry.id) || entry
    setFile(null)
    setActivePolicyName(matched.name)
    setDocumentId(matched.id)
    setAnalysis(matched.analysis)
    setOpenedFromLibraryId(matched.id)
    setError('')

    if (
      matched.name?.toLowerCase().endsWith('.pdf') &&
      !(matched.fileObject instanceof Blob)
    ) {
      const restored = await getPdfById(matched.id)
      if (restored) {
        setLibrary((prev) =>
          prev.map((item) =>
            item.id === matched.id ? { ...item, fileObject: restored } : item
          )
        )
      }
    }
  }

  // Navigate and highlight when the user picks a result from header global search
  function handleSelectGlobalSearchResult(result) {
    if (!result) return
    const token = Date.now()

    if (result.type === 'policy' && result.entry) {
      handleSelectPolicyFromLibrary(result.entry)
      setHighlightedPolicyRequest({ id: result.entry.id, token })
      setCurrentView('library')
      return
    }

    if (result.type === 'indicator' && result.indicatorId) {
      setHighlightedIndicatorRequest({ id: result.indicatorId, token })
      setCurrentView('indicators')
      return
    }

    if (result.type === 'evidence') {
      const targetInd = result.indicatorId || selectedIndicatorForEvidence || 'B7'
      if (result.indicatorId) {
        setSelectedIndicatorForEvidence(result.indicatorId)
      }
      setEvidenceSelectionRequest({
        indicatorId: result.indicatorId ? targetInd : null,
        evidenceText: result.evidenceText || null,
        semanticChunkText: result.semanticChunkText || null,
        token,
      })
      setCurrentView('evidence')
    }
  }

  // Delete from library and persistent PDF storage
  function handleDeletePolicyFromLibrary(id) {
    deletePdfById(id)
    setLibrary((prev) => prev.filter((item) => item.id !== id))
    if (documentId === id) {
      handleResetAnalysis()
    }
  }

  const matchedCount = analysis?.compliance_summary?.matched || 0
  const totalCount = analysis?.compliance_summary?.total_indicators || 40

  return (
    <div className="symbolon-shell">
      {/* Fixed Left Sidebar */}
      <Sidebar
        currentView={currentView}
        onNavigate={setCurrentView}
        activeDocumentName={activePolicyName}
        matchedCount={matchedCount}
        totalCount={totalCount}
        isOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="symbolon-main-wrapper">
        <Topbar
          currentView={currentView}
          onNavigate={setCurrentView}
          onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          library={library}
          analysis={analysis}
          activeDocumentId={documentId}
          apiOnline={apiOnline}
          onSelectSearchResult={handleSelectGlobalSearchResult}
        />

        <main className="symbolon-content" id="main-content">
          {currentView === 'overview' && (
            <OverviewView
              analysis={analysis}
              activeDocumentName={activePolicyName}
              onNavigate={setCurrentView}
              onLoadSample={handleLoadSample}
              onStartNewAudit={handleResetAnalysis}
              loadingSample={loadingSample}
              file={file}
              onSelectFile={handleSelectFile}
              onAnalyze={handleAnalyze}
              onAnalyzeText={handleAnalyzeText}
              loading={loading}
              error={error}
              auditCompletedToken={auditCompletedToken}
              activeLibraryEntry={library.find((entry) => entry.id === documentId) || null}
              isOpenedFromLibrary={Boolean(openedFromLibraryId && openedFromLibraryId === documentId)}
              onClearOpenedFromLibrary={() => setOpenedFromLibraryId(null)}
              onResetFile={() => {
                setFile(null)
                setError('')
              }}
              liveAgentStatus={liveAgentStatus}
              onInspectIndicator={handleInspectIndicatorInEvidence}
            />
          )}

          {currentView === 'indicators' && (
            <IndicatorExplorerView
              analysis={analysis}
              onNavigate={setCurrentView}
              highlightedIndicatorRequest={highlightedIndicatorRequest}
              onSelectIndicatorForEvidence={(id) => setSelectedIndicatorForEvidence(id)}
              onSelectIndicatorForAgent={(ind) => setTargetIndicatorForAgent(ind)}
            />
          )}

          {currentView === 'evidence' && (
            <EvidenceExplorerView
              analysis={analysis}
              documentId={documentId}
              activePolicyName={activePolicyName}
              uploadedFile={
                library.find((entry) => entry.id === documentId)?.fileObject || null
              }
              policies={library}
              onSelectPolicy={handleSelectPolicyFromLibrary}
              selectedIndicatorId={selectedIndicatorForEvidence}
              evidenceSelectionRequest={evidenceSelectionRequest}
              onNavigate={setCurrentView}
              onSelectIndicatorForAgent={(ind) => setTargetIndicatorForAgent(ind)}
              liveAgentStatus={liveAgentStatus}
            />
          )}

          {currentView === 'tcam' && (
            <TCAMRoutingView
              analysis={analysis}
              activeDocumentName={activePolicyName}
              onNavigate={setCurrentView}
              onSelectIndicatorForAgent={(ind) => setTargetIndicatorForAgent(ind)}
            />
          )}

          {currentView === 'agents' && (
            <AgentAnalysisView
              targetIndicator={targetIndicatorForAgent}
              analysis={analysis}
              activeDocumentName={activePolicyName}
              activeAppName={
                library.find((entry) => entry.id === documentId)?.appName ||
                analysis?.document?.metadata?.app_name ||
                ''
              }
              auditLoading={loading}
              onUpdateIndicatorAgentReview={handleUpdateIndicatorAgentReview}
              onInspectIndicator={handleInspectIndicatorInEvidence}
            />
          )}

          {currentView === 'aggregation' && (
            <AggregationConsistencyView
              analysis={analysis}
              activeDocumentName={activePolicyName}
              onNavigate={setCurrentView}
              onSelectIndicatorForAgent={(ind) => setTargetIndicatorForAgent(ind)}
            />
          )}

          {currentView === 'legal' && (
            <LegalMappingView
              analysis={analysis}
              activeDocumentName={activePolicyName}
              onNavigate={setCurrentView}
              onSelectIndicatorForEvidence={(id) => setSelectedIndicatorForEvidence(id)}
            />
          )}

          {currentView === 'reports' && (
            <AuditReportsView
              analysis={analysis}
              activeDocumentName={activePolicyName}
              activeLibraryEntry={library.find((entry) => entry.id === documentId) || null}
              onNavigate={setCurrentView}
            />
          )}

          {currentView === 'library' && (
            <PolicyLibraryView
              library={library}
              activeDocumentId={documentId}
              highlightedPolicyRequest={highlightedPolicyRequest}
              onSelectPolicy={handleSelectPolicyFromLibrary}
              onDeletePolicy={handleDeletePolicyFromLibrary}
              onNavigate={setCurrentView}
            />
          )}

          {currentView === 'compare' && (
            <PolicyCompareView
              library={library}
              onNavigate={setCurrentView}
            />
          )}

          {currentView === 'settings' && (
            <SettingsView apiOnline={apiOnline} />
          )}
        </main>
      </div>
    </div>
  )
}