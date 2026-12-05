import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PolicyLibraryView } from '../views/PolicyLibraryView'

const SAMPLE_LIBRARY = [
  {
    id: 'doc-1',
    name: 'smarthome_policy.pdf',
    appName: 'SmartHome App',
    sourceType: 'pdf',
    date: 'Dec 1, 2026',
    matched: 28,
    total: 40,
    coverage: '70%',
    analysis: {
      document: { filename: 'smarthome_policy.pdf', metadata: { app_name: 'SmartHome App' } },
      compliance_summary: { matched: 28, total_indicators: 40, coverage: '70%' },
      indicators: [],
    },
  },
  {
    id: 'doc-2',
    name: 'pasted_notes',
    appName: 'Notes Wallet',
    sourceType: 'text',
    date: 'Dec 2, 2026',
    matched: 12,
    total: 40,
    coverage: '30%',
    pastedText: 'We collect email addresses solely for login.',
    analysis: {
      document: { filename: 'pasted_notes', metadata: { app_name: 'Notes Wallet' } },
      compliance_summary: { matched: 12, total_indicators: 40, coverage: '30%' },
      indicators: [],
    },
  },
]

describe('PolicyLibraryView', () => {
  it('renders empty state when no audits are saved', () => {
    const onNavigate = vi.fn()
    render(<PolicyLibraryView library={[]} onNavigate={onNavigate} />)
    expect(screen.getByText(/No Policies in Library Yet/i)).toBeInTheDocument()
    const startBtn = screen.getByRole('button', { name: /Load Policy Document/i })
    fireEvent.click(startBtn)
    expect(onNavigate).toHaveBeenCalledWith('overview')
  })

  it('filters policies by app name and shows no-results state when unmatched', () => {
    render(<PolicyLibraryView library={SAMPLE_LIBRARY} activeDocumentId="doc-1" onNavigate={vi.fn()} />)
    expect(screen.getAllByText('SmartHome App').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Notes Wallet').length).toBeGreaterThan(0)

    const searchInput = screen.getByPlaceholderText(/Search policies/i)
    fireEvent.change(searchInput, { target: { value: 'Notes Wallet' } })
    expect(screen.queryByText('SmartHome App')).not.toBeInTheDocument()
    expect(screen.getAllByText('Notes Wallet').length).toBeGreaterThan(0)

    fireEvent.change(searchInput, { target: { value: 'zzznonexistent999' } })
    expect(screen.getByText(/No Policies Match Search/i)).toBeInTheDocument()
  })

  it('triggers onSelectPolicy and onDeletePolicy for a saved audit', () => {
    const onSelectPolicy = vi.fn()
    const onDeletePolicy = vi.fn()
    const onNavigate = vi.fn()
    render(
      <PolicyLibraryView
        library={SAMPLE_LIBRARY}
        activeDocumentId="doc-1"
        onSelectPolicy={onSelectPolicy}
        onDeletePolicy={onDeletePolicy}
        onNavigate={onNavigate}
      />
    )

    const openButtons = screen.getAllByRole('button', { name: /^Open$/i })
    fireEvent.click(openButtons[0])
    expect(onSelectPolicy).toHaveBeenCalledWith(SAMPLE_LIBRARY[0])
    expect(onNavigate).toHaveBeenCalledWith('overview')

    const deleteButtons = screen.getAllByTitle('Delete from library')
    fireEvent.click(deleteButtons[0])
    expect(onDeletePolicy).toHaveBeenCalledWith('doc-1')
  })
})
