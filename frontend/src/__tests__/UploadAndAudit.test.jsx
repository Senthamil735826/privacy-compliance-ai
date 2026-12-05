import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'

vi.mock('../data/pdfStorage', () => ({
  savePdfById: vi.fn().mockResolvedValue(undefined),
  getPdfById: vi.fn().mockResolvedValue(null),
  deletePdfById: vi.fn().mockResolvedValue(undefined),
}))

describe('Upload & Audit Workflow (App)', () => {
  it('shows validation error for unsupported file types and missing app name', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'online', providers: {}, roster: [] }),
    })

    const { container } = render(<App />)
    const fileInput = container.querySelector('input[type="file"]')
    const invalidFile = new File(['abc'], 'notes.xyz', { type: 'application/octet-stream' })
    fireEvent.change(fileInput, { target: { files: [invalidFile] } })

    expect(await screen.findByText(/Unsupported file format/i)).toBeInTheDocument()

    // Pasted text without App Name triggers required error
    const textarea = screen.getByPlaceholderText(/Paste privacy policy text here/i)
    fireEvent.change(textarea, { target: { value: 'We collect your email address.' } })
    const startBtn = screen.getByRole('button', { name: /Start Compliance Audit/i })
    fireEvent.click(startBtn)
    expect(await screen.findByText(/Please enter an app name/i)).toBeInTheDocument()
  })

  it('handles failed backend upload requests gracefully and succeeds on valid response', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/health')) {
        return { ok: true, json: async () => ({ status: 'online' }) }
      }
      if (String(url).includes('/api/agents/status')) {
        return { ok: true, json: async () => ({ status: 'online', providers: {}, roster: [] }) }
      }
      if (String(url).includes('/api/policy/analyze-text')) {
        return { ok: false, json: async () => ({ detail: 'Simulated server failure 500' }) }
      }
      return { ok: true, json: async () => ({}) }
    })

    render(<App />)
    fireEvent.change(screen.getByPlaceholderText(/Paste privacy policy text here/i), {
      target: { value: 'We collect your email address solely for login.' },
    })
    fireEvent.change(screen.getByLabelText(/3\. App Name/i), {
      target: { value: 'QA Fail App' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Start Compliance Audit/i }))

    expect(await screen.findByText(/Simulated server failure 500/i)).toBeInTheDocument()

    // Now simulate successful analyze-text audit
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes('/api/policy/analyze-text')) {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            document_id: 'doc-qa-1',
            document: { filename: 'QA Success Audit', total_pages: 0, total_chunks: 1, metadata: { app_name: 'QA Success App' } },
            compliance_summary: { total_indicators: 40, matched: 5, not_matched: 35, coverage: '12.5%' },
            indicators: [
              { id: 'B7', name: 'Purpose of Processing', primary: 'A2', matched: true, evidence_quality: 'Medium', evidence: [{ text: 'We collect your email address.' }] },
            ],
            chunks: [],
          }),
        }
      }
      return { ok: true, json: async () => ({ status: 'online', providers: {}, roster: [] }) }
    })

    fireEvent.change(screen.getByLabelText(/3\. App Name/i), {
      target: { value: 'QA Success App' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Start Compliance Audit/i }))

    await waitFor(() => {
      expect(screen.getAllByText(/QA Success App/i).length).toBeGreaterThan(0)
    })
  })

  it('displays a clear rate-limit message on HTTP 429 responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/policy/analyze-text')) {
        return {
          ok: false,
          status: 429,
          headers: new Headers({ 'Retry-After': '30' }),
          json: async () => ({
            detail: 'Rate limit exceeded (10 requests per 60s). Please wait 30 seconds before trying again.',
          }),
        }
      }
      return { ok: true, json: async () => ({ status: 'online', providers: {}, roster: [] }) }
    })

    render(<App />)
    fireEvent.change(screen.getByPlaceholderText(/Paste privacy policy text here/i), {
      target: { value: 'We collect your email address solely for login.' },
    })
    fireEvent.change(screen.getByLabelText(/3\. App Name/i), {
      target: { value: 'QA Rate Limit App' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Start Compliance Audit/i }))

    expect(await screen.findByText(/Rate limit exceeded/i)).toBeInTheDocument()
  })
})
