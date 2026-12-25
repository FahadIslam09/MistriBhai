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
import { Plate, TextLink } from "./ui";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate("/", { replace: true });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only"
        style={{
          position: "fixed",
          left: 16,
          top: 16,
          zIndex: 60,
          background: "var(--green)",
          color: "var(--on-solid)",
          padding: "10px 16px",
          borderRadius: 10,
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        {bn.brand.skipToContent}
      </a>

      <header className="sb-header">
        <div className="sb-header-inner">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="sb-logo"
          >
            <span className="sb-logo-mark" aria-hidden="true">
              <Zap size={22} />
            </span>
            <span>{bn.brand.name}</span>
          </Link>

          {/* Desktop nav (>= 1024px): text links without icons, green underline on current page */}
          <nav aria-label="প্রধান নেভিগেশন" className="sb-nav">
            <NavLink to="/" end>
              {bn.nav.home}
            </NavLink>
            <NavLink to="/request/problem">{bn.nav.findElectrician}</NavLink>
            <NavLink to="/help">{bn.nav.help}</NavLink>

            {user ? (
              <>
                {user.role === "customer" && (
                  <NavLink to="/jobs">{bn.nav.myJobs}</NavLink>
                )}
                <NavLink to="/profile">{bn.nav.profile}</NavLink>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="sb-nav-join"
                >
                  {bn.nav.logout}
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login">{bn.nav.login}</NavLink>
                <NavLink to="/register" className="sb-nav-join">
                  {bn.nav.register}
                </NavLink>
              </>
            )}
          </nav>

          {/* Phone / tablet menu toggle (< 1024px) */}
          <button
            type="button"
            className="sb-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? bn.nav.closeMenu : bn.nav.openMenu}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <X size={24} aria-hidden="true" />
            ) : (
              <Menu size={24} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile menu plate (< 1024px): icon + word per row */}
        {menuOpen && (
          <div className="sb-mobile-menu-wrap">
            <Plate
              as="nav"
              id="mobile-nav-drawer"
              aria-label="মোবাইল নেভিগেশন"
              className="sb-menu"
            >
              <NavLink to="/" end onClick={() => setMenuOpen(false)}>
                <Home size={22} aria-hidden="true" />
                <span>{bn.nav.home}</span>
              </NavLink>
              <NavLink
                to="/request/problem"
                onClick={() => setMenuOpen(false)}
              >
                <Search size={22} aria-hidden="true" />
                <span>{bn.nav.findElectrician}</span>
              </NavLink>
              {user && user.role === "customer" && (
                <NavLink to="/jobs" onClick={() => setMenuOpen(false)}>
                  <ClipboardList size={22} aria-hidden="true" />
                  <span>{bn.nav.myJobs}</span>
                </NavLink>
              )}
              <NavLink to="/help" onClick={() => setMenuOpen(false)}>
                <HelpCircle size={22} aria-hidden="true" />
                <span>{bn.nav.help}</span>
              </NavLink>

              {user ? (
                <>
                  <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
                    <User size={22} aria-hidden="true" />
                    <span>{bn.nav.profile}</span>
                  </NavLink>
                  <button type="button" onClick={() => void handleLogout()}>
                    <LogOut size={22} aria-hidden="true" />
                    <span>{bn.nav.logout}</span>
                  </button>
                </>
              ) : (
                <>
                  <NavLink to="/login" onClick={() => setMenuOpen(false)}>
                    <LogIn size={22} aria-hidden="true" />
                    <span>{bn.nav.login}</span>
                  </NavLink>
                  <NavLink to="/register" onClick={() => setMenuOpen(false)}>
                    <UserPlus size={22} aria-hidden="true" />
                    <span>{bn.nav.register}</span>
                  </NavLink>
                </>
              )}
            </Plate>
          </div>
        )}
      </header>

      <main id="main-content" className="sb-main">
        {children}
      </main>

      <footer className="sb-footer">
        <div className="sb-footer-inner sb-between">
          <strong>{bn.brand.name}</strong>
          <TextLink to="/help">{bn.nav.help}</TextLink>
          <span>{bn.footer.note}</span>
        </div>
      </footer>
    </div>
  );
}
