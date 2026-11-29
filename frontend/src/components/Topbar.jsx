import { useEffect, useMemo, useRef, useState } from 'react'
import { Menu, Search, X, FileText, ShieldCheck, Quote } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'
import { buildGlobalSearchGroups } from '../data/globalSearch'

const GROUP_ICONS = {
  policy: FileText,
  indicator: ShieldCheck,
  evidence: Quote,
}

/**
 * Render global topbar with accessible grouped search across policies, indicators, and evidence.
 */
export function Topbar({
  onNavigate,
  onToggleMobileSidebar,
  library = [],
  analysis = null,
  activeDocumentId = null,
  apiOnline = false,
  onSelectSearchResult,
}) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [semanticState, setSemanticState] = useState({
    key: '',
    results: [],
    loading: false,
  })

  const wrapperRef = useRef(null)
  const inputRef = useRef(null)
  const optionRefs = useRef([])

  const trimmedQuery = query.trim()
  const semanticKey =
    isOpen && apiOnline && activeDocumentId && trimmedQuery.length >= 2
      ? `${activeDocumentId}:${trimmedQuery}`
      : ''

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutsideMouseDown(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleOutsideMouseDown)
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown)
  }, [])

  // Query backend semantic search (/api/policy/search) when an active document is indexed
  useEffect(() => {
    if (!semanticKey) return undefined

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSemanticState({ key: semanticKey, results: [], loading: true })
      try {
        const res = await fetch('/api/policy/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            document_id: activeDocumentId,
            query: trimmedQuery,
            top_k: 5,
          }),
        })
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setSemanticState({ key: semanticKey, results: [], loading: false })
          }
          return
        }
        const data = await res.json()
        if (!controller.signal.aborted) {
          setSemanticState({
            key: semanticKey,
            results: Array.isArray(data?.results) ? data.results : [],
            loading: false,
          })
        }
      } catch (err) {
        if (!controller.signal.aborted && err?.name !== 'AbortError') {
          setSemanticState({ key: semanticKey, results: [], loading: false })
        }
      }
    }, 220)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [semanticKey, activeDocumentId, trimmedQuery])

  const semanticLoading = Boolean(semanticKey && semanticState.key === semanticKey && semanticState.loading)

  const { groups, flatResults } = useMemo(() => {
    const semanticResults =
      semanticKey && semanticState.key === semanticKey ? semanticState.results : []
    return buildGlobalSearchGroups({
      query,
      library,
      activeDocumentId,
      analysis,
      semanticResults,
    })
  }, [query, library, activeDocumentId, analysis, semanticKey, semanticState])

  // Keep active keyboard highlight index within bounds of current results
  const clampedActiveIndex =
    flatResults.length === 0
      ? -1
      : activeIndex >= 0 && activeIndex < flatResults.length
        ? activeIndex
        : -1

  useEffect(() => {
    if (clampedActiveIndex >= 0 && optionRefs.current[clampedActiveIndex]) {
      optionRefs.current[clampedActiveIndex].scrollIntoView({ block: 'nearest' })
    }
  }, [clampedActiveIndex])

  function handleSelectItem(item) {
    if (!item) return
    setIsOpen(false)
    setActiveIndex(-1)
    if (onSelectSearchResult) {
      onSelectSearchResult(item)
    }
  }

  function handleClear() {
    setQuery('')
    setSemanticState({ key: '', results: [], loading: false })
    setActiveIndex(-1)
    setIsOpen(false)
    inputRef.current?.focus()
  }

  function handleInputKeyDown(event) {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault()
        setIsOpen(false)
        setActiveIndex(-1)
      }
      return
    }

    if (event.key === 'ArrowDown') {
      if (!isOpen && trimmedQuery) {
        setIsOpen(true)
      }
      if (flatResults.length > 0) {
        event.preventDefault()
        setActiveIndex((prev) => (prev + 1) % flatResults.length)
      }
      return
    }

    if (event.key === 'ArrowUp') {
      if (flatResults.length > 0) {
        event.preventDefault()
        setActiveIndex((prev) => (prev <= 0 ? flatResults.length - 1 : prev - 1))
      }
      return
    }

    if (event.key === 'Enter' && trimmedQuery) {
      const target = clampedActiveIndex >= 0 ? flatResults[clampedActiveIndex] : flatResults[0]
      if (target) {
        event.preventDefault()
        handleSelectItem(target)
      } else {
        setIsOpen(true)
      }
    }
  }

  const showDropdown = isOpen && trimmedQuery.length > 0
  const activeDescendantId =
    showDropdown && clampedActiveIndex >= 0 ? `global-search-option-${clampedActiveIndex}` : undefined

  return (
    <header className="symbolon-topbar">
      <div className="topbar-left">
        {/* Mobile menu trigger */}
        <button
          type="button"
          className="topbar-mobile-trigger"
          onClick={onToggleMobileSidebar}
          aria-label="Toggle navigation drawer"
          title="Open menu"
        >
          <Menu size={20} />
        </button>

        {/* Mobile brand symbol + wordmark */}
        <div className="topbar-mobile-brand">
          <BrandLogo compact onClick={() => onNavigate('overview')} />
        </div>

        {/* Global Search Input + Grouped Dropdown */}
        <div className="topbar-search-wrapper" ref={wrapperRef}>
          <div className="topbar-search-field">
            <Search size={15} className="topbar-search-icon" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              className="topbar-search-input"
              placeholder="Search policies, indicators, evidence..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setIsOpen(Boolean(e.target.value.trim()))
                setActiveIndex(-1)
              }}
              onFocus={() => {
                if (trimmedQuery) {
                  setIsOpen(true)
                }
              }}
              onKeyDown={handleInputKeyDown}
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls="topbar-global-search-listbox"
              aria-autocomplete="list"
              aria-activedescendant={activeDescendantId}
              aria-label="Search policies, privacy indicators, and supporting evidence"
            />
            {query && (
              <button
                type="button"
                className="topbar-search-clear-btn"
                onClick={handleClear}
                aria-label="Clear search"
                title="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          {showDropdown && (
            <div
              id="topbar-global-search-listbox"
              className="topbar-search-dropdown"
              role="listbox"
              aria-label="Global search results"
            >
              {flatResults.length === 0 ? (
                <div className="topbar-search-empty" role="status" aria-live="polite">
                  <p className="topbar-search-empty-title">
                    {semanticLoading
                      ? 'Searching active policy passages…'
                      : `No results found for “${trimmedQuery}”`}
                  </p>
                  <p className="topbar-search-empty-hint">
                    {analysis?.indicators?.length
                      ? 'Try searching by policy filename, app name, indicator ID (e.g., B7), or quote keywords.'
                      : 'Try searching by indicator ID or keyword (e.g., B7, consent, cookies). Audit or load a policy to search its evidence.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="topbar-search-groups">
                    {groups.map((group) => {
                      const GroupIcon = GROUP_ICONS[group.id] || Search
                      return (
                        <div key={group.id} className="topbar-search-group" role="group" aria-label={group.label}>
                          <div className="topbar-search-group-header">
                            <GroupIcon size={12} aria-hidden="true" />
                            <span>{group.label}</span>
                          </div>
                          {group.items.map((item) => {
                            const optionIndex = item.optionIndex
                            const isSelected = optionIndex === clampedActiveIndex
                            return (
                              <button
                                key={item.key}
                                id={`global-search-option-${optionIndex}`}
                                ref={(el) => {
                                  optionRefs.current[optionIndex] = el
                                }}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`topbar-search-item ${
                                  isSelected ? 'topbar-search-item--active' : ''
                                }`}
                                onMouseEnter={() => setActiveIndex(optionIndex)}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleSelectItem(item)}
                              >
                                <div className="topbar-search-item-main">
                                  <span className="topbar-search-item-title">{item.title}</span>
                                  {item.subtitle && (
                                    <span className="topbar-search-item-subtitle">{item.subtitle}</span>
                                  )}
                                </div>
                                {item.badge && (
                                  <span
                                    className={`topbar-search-badge topbar-search-badge--${
                                      item.badgeVariant || 'neutral'
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                  <div className="topbar-search-footer">
                    <span>Enter to open best match</span>
                    <span>Esc to close</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <div className="topbar-theme-toggle-wrap">
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
