import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PdfViewerModal } from '../components/PdfViewerModal'

describe('PdfViewerModal', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <PdfViewerModal isOpen={false} onClose={vi.fn()} file={null} filename="test.pdf" />
    )
    expect(container.firstChild).toBeNull()
  })

  it('shows clear fallback message when PDF file is unavailable in session', async () => {
    render(
      <PdfViewerModal isOpen={true} onClose={vi.fn()} file={null} filename="missing.pdf" page={2} />
    )
    expect(
      await screen.findByText(/uploaded PDF is not available in this browser session/i)
    ).toBeInTheDocument()
  })

  it('renders iframe with page hash and closes on Escape when valid PDF blob is provided', async () => {
    const onClose = vi.fn()
    const pdfBlob = new Blob(['%PDF-1.4\n'], { type: 'application/pdf' })
    const { container } = render(
      <PdfViewerModal
        isOpen={true}
        onClose={onClose}
        file={pdfBlob}
        filename="policy.pdf"
        page={3}
        evidenceText="We collect your email address."
      />
    )

    await waitFor(() => {
      const iframe = container.querySelector('iframe')
      expect(iframe).toBeInTheDocument()
      expect(iframe.getAttribute('src')).toContain('#page=3')
    })

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
