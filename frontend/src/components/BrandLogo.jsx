export function BrandLogo({ compact = false, hideText = false, onClick }) {
  return (
    <div
      className={`symbolon-brand ${compact ? 'symbolon-brand--compact' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      aria-label={hideText ? 'Privacy Compliance Intelligence' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick()
        }
      }}
      title="Privacy AI — Compliance Intelligence"
    >
      <span className="symbolon-brand-symbol" aria-hidden="true">
        <img
          className="symbolon-brand-icon"
          src="/logo-icon.svg"
          alt=""
          width={compact ? 32 : 40}
          height={compact ? 32 : 40}
        />
      </span>

      {!hideText && (
        <span className="symbolon-brand-text">
          <span className="symbolon-brand-title">
            <span className="symbolon-brand-name">Privacy</span>
            <span className="symbolon-brand-tag">AI</span>
          </span>
          {!compact && (
            <span className="symbolon-brand-subtitle">Compliance Intelligence</span>
          )}
        </span>
      )}
    </div>
  )
}
