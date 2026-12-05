import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const mockSave = vi.fn()
const mockText = vi.fn()
const mockRect = vi.fn()
const mockRoundedRect = vi.fn()
const mockLine = vi.fn()
const mockAddPage = vi.fn()

vi.mock('jspdf', () => ({
  jsPDF: vi.fn().mockImplementation(function MockJsPDF() {
    return {
      internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
      setFont: vi.fn(),
      setFontSize: vi.fn(),
      setTextColor: vi.fn(),
      setFillColor: vi.fn(),
      setDrawColor: vi.fn(),
      setLineWidth: vi.fn(),
      splitTextToSize: (t) => [String(t)],
      text: mockText,
      rect: mockRect,
      roundedRect: mockRoundedRect,
      line: mockLine,
      addPage: mockAddPage,
      getNumberOfPages: () => 1,
      setPage: vi.fn(),
      save: mockSave,
    }
  }),
}))

import { AuditReportsView } from '../views/AuditReportsView'

const SAMPLE_ANALYSIS = {
  document_id: 'doc-1',
  document: {
    filename: 'smarthome.pdf',
    total_pages: 2,
    total_chunks: 4,
    metadata: { app_name: 'QA SmartHome App', organization: 'SmartHome Labs', version: '2.0' },
  },
  compliance_summary: {
    total_indicators: 40,
    matched: 20,
    not_matched: 20,
    coverage: '50%',
  },
  indicators: [
    {
      id: 'B7',
      name: 'Purpose of Processing',
      primary: 'A2',
      matched: true,
      evidence_quality: 'Medium',
      evidence: [{ text: 'We collect your email address and precise location for analytics.', page: 1 }],
    },
  ],
}

describe('AuditReportsView & PDF Report Download', () => {
  it('renders empty state when no analysis is active', () => {
    render(<AuditReportsView analysis={null} activeDocumentName="" onNavigate={vi.fn()} />)
    expect(screen.getByText(/No Completed Audit Loaded/i)).toBeInTheDocument()
  })

  it('renders app name and triggers jsPDF download with sanitized filename', () => {
    mockSave.mockClear()
    render(
      <AuditReportsView
        analysis={SAMPLE_ANALYSIS}
        activeDocumentName="smarthome.pdf"
        activeLibraryEntry={{ id: 'doc-1', appName: 'QA SmartHome App', auditedAt: '2026-12-01T10:00:00Z' }}
        onNavigate={vi.fn()}
      />
    )

    expect(screen.getAllByText(/QA SmartHome App/i).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Role-Based Agent & Evidence Verification/i)).not.toBeInTheDocument()
    expect(screen.getByText(/4\. Recommendation/i)).toBeInTheDocument()
    expect(screen.getByText(/5\. Scope and Limitations/i)).toBeInTheDocument()
    const downloadBtn = screen.getByRole('button', { name: /Download PDF Report/i })
    fireEvent.click(downloadBtn)
    expect(mockSave).toHaveBeenCalledTimes(1)
    expect(mockSave.mock.calls[0][0]).toContain('-privacy-risk-report.pdf')
  })
})
