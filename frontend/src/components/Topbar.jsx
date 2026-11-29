import { Menu } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'

export function Topbar({
  onNavigate,
  onToggleMobileSidebar,
}) {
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
      </div>

      <div className="topbar-right">
        {/* Theme Toggle Pill */}
        <div className="topbar-theme-toggle-wrap">
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
