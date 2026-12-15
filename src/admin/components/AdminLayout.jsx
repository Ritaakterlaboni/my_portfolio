import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getAuthErrorMessage, signOutUser } from '../../services/authService';
import {
  BarChart3,
  BriefcaseBusiness,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';

const navigationItems = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/admin/dashboard' },
  { label: 'Projects', icon: BriefcaseBusiness, to: '/admin/projects' },
  { label: 'Skills', icon: Wrench, to: '/admin/skills' },
  { label: 'Education', icon: GraduationCap, to: '/admin/education' },
  { label: 'Experience', icon: BarChart3, to: '/admin/experience' },
  { label: 'Messages', icon: MessageSquare, to: '/admin/messages', badge: '8' },
  { label: 'Settings', icon: Settings, to: '/admin/settings' },
];

function AdminSidebar({ isOpen, onClose, onLogout, isLoggingOut, logoutError }) {
  const { pathname } = useLocation();

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(82vw,280px)] flex-col border-r border-white/[0.07] bg-[#0b1020] transition-transform duration-300 lg:w-64 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/[0.07] px-5">
          <Link to="/admin/dashboard" className="flex items-center gap-3" onClick={onClose}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-indigo-950/40">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold tracking-wide text-white">
                Rita<span className="text-indigo-300">.</span>
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                Admin Studio
              </span>
            </span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">
            Workspace
          </p>
          <nav aria-label="Admin navigation">
            <ul className="space-y-1">
              {navigationItems.map(({ label, icon: Icon, to, badge }) => (
                <li key={label}>
                  <NavLink
                    to={to}
                    end
                    onClick={onClose}
                    aria-current={pathname === to ? 'page' : undefined}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        isActive
                          ? 'border border-indigo-400/15 bg-indigo-500/[0.13] font-semibold text-indigo-200'
                          : 'font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-[18px] w-[18px] transition ${
                            isActive ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        />
                        <span className="flex-1">{label}</span>
                        {badge && (
                          <span className="rounded-md border border-indigo-400/15 bg-indigo-400/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                            {badge}
                          </span>
                        )}
                        {isActive && (
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-300 shadow-[0_0_10px_rgba(165,180,252,0.8)]" />
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-auto p-4">
          <div className="mb-4 rounded-2xl border border-white/[0.07] bg-gradient-to-br from-indigo-500/[0.11] to-cyan-500/[0.04] p-4">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-indigo-200">
              <Sparkles className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-slate-200">Portfolio control center</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Keep your professional profile up to date.
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            aria-busy={isLoggingOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-rose-400/[0.08] hover:text-rose-300"
          >
            <LogOut className="h-[18px] w-[18px]" />
            <span>{isLoggingOut ? 'Signing out...' : 'Logout'}</span>
          </button>
          {logoutError && (
            <p className="mt-2 px-3 text-xs text-rose-300" role="alert">
              {logoutError}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}

function AdminTopbar({ onMenuClick }) {
  const { pathname } = useLocation();
  const currentPage = navigationItems.find(({ to }) => to === pathname)?.label || 'Dashboard';

  return (
    <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#080c18]/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onMenuClick}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-slate-300 transition hover:bg-white/[0.07] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-500">Workspace / {currentPage}</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-slate-100 sm:text-base">
            {currentPage === 'Dashboard' ? 'Admin Dashboard' : `${currentPage} Management`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 md:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]" />
          <span className="text-xs font-medium text-slate-400">All systems normal</span>
        </div>
        <div className="hidden h-8 w-px bg-white/[0.08] sm:block" />
        <button
          type="button"
          aria-label="Notifications"
          className="relative rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-slate-400 transition hover:bg-white/[0.07] hover:text-white"
        >
          <MessageSquare className="h-[18px] w-[18px]" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-indigo-400 ring-2 ring-[#080c18]" />
        </button>
        <div className="flex items-center gap-2.5 border-l border-white/[0.08] pl-3 sm:pl-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-indigo-300/20 bg-gradient-to-br from-indigo-400/25 to-cyan-400/15 text-xs font-bold text-indigo-100">
            RL
          </div>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-slate-200">Rita Laboni</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Administrator</p>
          </div>
        </div>
      </div>
    </header>
  );
}

export default function AdminLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError(null);

    try {
      await signOutUser();
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(getAuthErrorMessage(error, 'sign out'));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080c18] text-slate-100">
      <AdminSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        logoutError={logoutError}
      />
      <div className="min-h-screen lg:pl-64">
        <AdminTopbar onMenuClick={() => setIsSidebarOpen(true)} />
        <main className="mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
