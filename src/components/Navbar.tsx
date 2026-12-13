import React from 'react';
import { LogOut, Menu, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import type { AccountRole, AppAuthSession } from '../types/bus';

export type AppTab = 'explore' | 'live-map' | 'trips' | 'fleet' | 'admin';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  session: AppAuthSession | null;
  authLoading: boolean;
  onOpenSignIn: (role?: AccountRole) => void;
  onSignOut: () => void;
  tripsCount: number;
  favoritesCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  session,
  authLoading,
  onOpenSignIn,
  onSignOut,
  tripsCount,
  favoritesCount,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const navItems: { id: AppTab; label: string }[] = [
    { id: 'explore', label: 'Explore Routes' },
    { id: 'live-map', label: 'Live Map' },
    {
      id: 'trips',
      label:
        tripsCount + favoritesCount > 0
          ? `My Trips (${tripsCount + favoritesCount})`
          : 'My Trips',
    },
    { id: 'fleet', label: 'Fleet Models' },
    { id: 'admin', label: 'Owner Studio' },
  ];

  const handleNavClick = (tab: AppTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const roleShort = session?.role === 'admin' ? 'Admin' : 'User';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-emerald-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('explore')}
          className="text-xl font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          Verdant Coach
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                  isActive
                    ? 'text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:text-emerald-800'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-emerald-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account status & Sign In / Sign Out */}
        <div className="flex items-center gap-3 shrink-0">
          {session ? (
            <div className="hidden md:flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenSignIn(session.role === 'admin' ? 'user' : 'admin')}
                title="Switch between User and Admin accounts"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-emerald-900 hover:bg-emerald-50/70 border border-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {session.role === 'admin' ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                )}
                <span className="max-w-[140px] truncate">{session.displayName}</span>
                <span className="text-emerald-700 font-semibold">· {roleShort}</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => onOpenSignIn('user')}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {authLoading ? 'Connecting...' : 'Sign In'}
            </button>
          )}

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-emerald-50 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-emerald-100 bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-emerald-50 text-emerald-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            {session ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSignIn(session.role === 'admin' ? 'user' : 'admin');
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-emerald-50"
                >
                  Signed in as {session.displayName} ({roleShort}) · Switch Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSignIn('user');
                }}
                className="w-full px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800"
              >
                Sign In (User / Admin)
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

