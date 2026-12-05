import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Topbar } from '../components/Topbar'
import { ThemeProvider } from '../context/ThemeContext'

const SAMPLE_LIBRARY = [
  {
    id: 'doc-1',
    name: 'smarthome_policy.pdf',
    appName: 'SmartHome App',
    matched: 28,
    total: 40,
  },
]

const SAMPLE_ANALYSIS = {
  document_id: 'doc-1',
  document: { filename: 'smarthome_policy.pdf', metadata: { app_name: 'SmartHome App' } },
  indicators: [
    {
      id: 'B7',
      name: 'Purpose of Processing',
      primary: 'A2',
      matched: true,
      evidence: [{ text: 'We collect your email address for login.', page: 1 }],
    },
  ],
}

function renderTopbar(props = {}) {
  return render(
    <ThemeProvider>
      <Topbar
        library={SAMPLE_LIBRARY}
        analysis={SAMPLE_ANALYSIS}
        activeDocumentId="doc-1"
        apiOnline={false}
        onNavigate={vi.fn()}
        onToggleMobileSidebar={vi.fn()}
        onSelectSearchResult={vi.fn()}
        {...props}
      />
    </ThemeProvider>
  )
}

describe('Topbar global search', () => {
  it('finds policy, indicator, and evidence matches and handles selection, Escape, and clear', () => {
    const onSelectSearchResult = vi.fn()
    renderTopbar({ onSelectSearchResult })

    const input = screen.getByPlaceholderText(/Search policies, indicators, evidence/i)
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'SmartHome' } })
    expect(screen.getAllByText(/SmartHome App/i).length).toBeGreaterThan(0)

    // Keyboard ArrowDown + Enter selects first result
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSelectSearchResult).toHaveBeenCalledTimes(1)

    // Search indicator B7
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'B7' } })
    expect(screen.getAllByText(/Purpose of Processing/i).length).toBeGreaterThan(0)

    // Escape closes dropdown
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    // No-results state
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'zzznomatch999' } })
    expect(screen.getByText(/No results found/i)).toBeInTheDocument()

    // Clear button resets query
    const clearBtn = screen.getByRole('button', { name: /Clear search/i })
    fireEvent.click(clearBtn)
    expect(input.value).toBe('')
  })
})
