import React, { useEffect, useState } from 'react';
import { Bus, Lock, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import type { AccountRole, AppAuthSession } from '../types/bus';
import { validateAccountLogin } from '../utils/bookingLogic';

interface SignInModalProps {
  initialRole?: AccountRole;
  authLoading: boolean;
  onClose: () => void;
  onPortalSignIn: (session: AppAuthSession) => void;
  onGoogleSignIn: (role: AccountRole) => Promise<void>;
}

const PORTAL_PRESETS: Record<
  AccountRole,
  {
    displayName: string;
    email: string;
    roleLabel: string;
    subtitle: string;
    uid: string;
  }
> = {
  user: {
    uid: 'portal-user-ananya',
    displayName: 'Ananya Sharma',
    email: 'user@verdantcoach.in',
    roleLabel: 'Passenger Account',
    subtitle: 'Book seats, save favorite routes, track live buses & manage alerts.',
  },
  admin: {
    uid: 'portal-admin-rajesh',
    displayName: 'Rajesh Patel',
    email: 'admin@verdantcoach.in',
    roleLabel: 'Bus Owner / Admin Account',
    subtitle: 'Open Owner Studio, upload bus photos, customize berth maps & publish routes.',
  },
};

function deriveDisplayNameFromEmail(email: string, role: AccountRole): string {
  const normalized = email.trim().toLowerCase();
  if (normalized === PORTAL_PRESETS.user.email) return PORTAL_PRESETS.user.displayName;
  if (normalized === PORTAL_PRESETS.admin.email) return PORTAL_PRESETS.admin.displayName;
  const prefix = normalized.split('@')[0] || (role === 'admin' ? 'Fleet Owner' : 'Passenger');
  return prefix
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const SignInModal: React.FC<SignInModalProps> = ({
  initialRole = 'user',
  authLoading,
  onClose,
  onPortalSignIn,
  onGoogleSignIn,
}) => {
  const [selectedRole, setSelectedRole] = useState<AccountRole>(initialRole);
  const [email, setEmail] = useState(PORTAL_PRESETS[initialRole].email);
  const [password, setPassword] = useState(initialRole === 'admin' ? 'admin123' : 'user123');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  useEffect(() => {
    setSelectedRole(initialRole);
    setEmail(PORTAL_PRESETS[initialRole].email);
    setPassword(initialRole === 'admin' ? 'admin123' : 'user123');
    setErrors({});
  }, [initialRole]);

  const handleSelectRole = (role: AccountRole) => {
    setSelectedRole(role);
    setEmail(PORTAL_PRESETS[role].email);
    setPassword(role === 'admin' ? 'admin123' : 'user123');
    setErrors({});
  };

  const handleQuickPortalSignIn = (role: AccountRole) => {
    const preset = PORTAL_PRESETS[role];
    onPortalSignIn({
      uid: preset.uid,
      displayName: preset.displayName,
      email: preset.email,
      role,
      authProvider: 'portal',
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateAccountLogin({ email, password });
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    const cleanEmail = email.trim().toLowerCase();
    onPortalSignIn({
      uid: `portal-${selectedRole}-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
      displayName: deriveDisplayNameFromEmail(cleanEmail, selectedRole),
      email: cleanEmail,
      role: selectedRole,
      authProvider: 'portal',
    });
  };

  const activePreset = PORTAL_PRESETS[selectedRole];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-in-modal-title"
    >
      <div className="bg-white border border-emerald-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-emerald-100 bg-emerald-50/50 flex items-center justify-between gap-4">
          <div>
            <h2 id="sign-in-modal-title" className="text-lg font-bold text-emerald-950">
              Sign in to Verdant Coach
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Choose Passenger (User) or Bus Owner (Admin) access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Role Switcher */}
          <div
            role="tablist"
            aria-label="Select account type"
            className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-emerald-50/70 border border-emerald-100"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'user'}
              onClick={() => handleSelectRole('user')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                selectedRole === 'user'
                  ? 'bg-white text-emerald-900 shadow-xs border border-emerald-200'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>User (Passenger)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'admin'}
              onClick={() => handleSelectRole('admin')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                selectedRole === 'admin'
                  ? 'bg-white text-emerald-900 shadow-xs border border-emerald-200'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin (Bus Owner)</span>
            </button>
          </div>

          {/* 1-Click Account Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleQuickPortalSignIn('user')}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                selectedRole === 'user'
                  ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900">User Login</span>
                <UserIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-900 mt-1">
                {PORTAL_PRESETS.user.displayName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{PORTAL_PRESETS.user.email}</p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-2">
                Quick sign in as User →
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleQuickPortalSignIn('admin')}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                selectedRole === 'admin'
                  ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900">Admin Login</span>
                <Bus className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-900 mt-1">
                {PORTAL_PRESETS.admin.displayName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{PORTAL_PRESETS.admin.email}</p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-2">
                Quick sign in as Admin →
              </p>
            </button>
          </div>

          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            <strong className="text-slate-800">{activePreset.roleLabel}:</strong>{' '}
            {activePreset.subtitle}
          </p>

          {/* Email & Password Sign-In Form */}
          <form onSubmit={handleFormSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={activePreset.email}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>
              {errors.email && (
                <p className="text-xs text-rose-600 mt-1">{errors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>
              {errors.password && (
                <p className="text-xs text-rose-600 mt-1">{errors.password}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors"
            >
              {selectedRole === 'admin'
                ? 'Sign In to Admin / Owner Studio'
                : 'Sign In as Passenger'}
            </button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
              or
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void onGoogleSignIn(selectedRole)}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-emerald-50/40 hover:border-emerald-300 text-slate-800 text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {authLoading
              ? 'Connecting Google Account...'
              : `Continue with Google (${selectedRole === 'admin' ? 'Admin' : 'User'})`}
          </button>
        </div>
      </div>
    </div>
  );
};
