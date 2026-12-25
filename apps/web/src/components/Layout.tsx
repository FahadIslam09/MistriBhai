import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ClipboardList,
  HelpCircle,
  Home,
  LogIn,
  LogOut,
  Menu,
  Search,
  User,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { bn } from "../i18n/bn";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-base font-medium transition-colors ${
      isActive
        ? "bg-[var(--brand-tint)] text-[var(--brand-primary)]"
        : "text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
    }`;

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-white"
      >
        {bn.brand.skipToContent}
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="flex items-center gap-2.5 text-xl font-bold text-[var(--ink-primary)]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-amber-300">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{bn.brand.name}</span>
          </Link>

          <nav aria-label="প্রধান নেভিগেশন" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>{bn.nav.home}</span>
            </NavLink>
            <NavLink to="/request/problem" className={navLinkClass}>
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{bn.nav.findElectrician}</span>
            </NavLink>
            <NavLink to="/help" className={navLinkClass}>
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              <span>{bn.nav.help}</span>
            </NavLink>

            {user ? (
              <>
                {user.role === "customer" && (
                  <NavLink to="/jobs" className={navLinkClass}>
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.nav.myJobs}</span>
                  </NavLink>
                )}
                <NavLink to="/profile" className={navLinkClass}>
                  <User className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.nav.profile}</span>
                </NavLink>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-base font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.nav.logout}</span>
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.nav.login}</span>
                </NavLink>
                <NavLink
                  to="/register"
                  className="ml-1 inline-flex items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-base font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{bn.nav.register}</span>
                </NavLink>
              </>
            )}
          </nav>

          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? bn.nav.closeMenu : bn.nav.openMenu}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {menuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="মোবাইল নেভিগেশন"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              <NavLink
                to="/"
                end
                className={navLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>{bn.nav.home}</span>
              </NavLink>
              <NavLink
                to="/request/problem"
                className={navLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{bn.nav.findElectrician}</span>
              </NavLink>
              <NavLink
                to="/help"
                className={navLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                <span>{bn.nav.help}</span>
              </NavLink>

              {user ? (
                <>
                  {user.role === "customer" && (
                    <NavLink
                      to="/jobs"
                      className={navLinkClass}
                      onClick={() => setMenuOpen(false)}
                    >
                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                      <span>{bn.nav.myJobs}</span>
                    </NavLink>
                  )}
                  <NavLink
                    to="/profile"
                    className={navLinkClass}
                    onClick={() => setMenuOpen(false)}
                  >
                    <User className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.nav.profile}</span>
                  </NavLink>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-left text-base font-medium text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.nav.logout}</span>
                  </button>
                </>
              ) : (
                <>
                  <NavLink
                    to="/login"
                    className={navLinkClass}
                    onClick={() => setMenuOpen(false)}
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.nav.login}</span>
                  </NavLink>
                  <NavLink
                    to="/register"
                    className={navLinkClass}
                    onClick={() => setMenuOpen(false)}
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>{bn.nav.register}</span>
                  </NavLink>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-sm text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium text-[var(--ink-primary)]">{bn.brand.name}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/help" className="hover:text-[var(--brand-primary)] hover:underline">
              {bn.nav.help}
            </Link>
            <p>{bn.footer.note}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
