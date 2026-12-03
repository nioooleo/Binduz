import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';

export function AdminLoginView() {
  const {
    adminToken,
    adminUsername,
    staffProfile,
    adminAuthStatus,
    effectiveRole,
    permissions,
    isStaffAuthenticated,
    loginUnified,
    claimAdminPasscode,
    signInWithGoogle,
    refreshAdminAuthStatus,
    signOut,
    setActiveView,
    goHome,
    siteSettings,
  } = useNewspaper();

  const [identifier, setIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const brandColor = siteSettings.primaryColor || '#E1262D';
  const isClaimMode = Boolean(
    adminAuthStatus.checked &&
      adminAuthStatus.apiAvailable &&
      !adminAuthStatus.envConfigured &&
      !adminAuthStatus.claimed
  );
  const apiOfflineOnDomain = Boolean(adminAuthStatus.checked && !adminAuthStatus.apiAvailable);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const existing = document.querySelector('meta[name="robots"]');
    const created = !existing;
    const meta = existing || document.createElement('meta');
    meta.setAttribute('name', 'robots');
    const prevContent = meta.getAttribute('content');
    meta.setAttribute('content', 'noindex, nofollow, noarchive');
    if (created) document.head.appendChild(meta);
    return () => {
      if (created) meta.remove();
      else if (prevContent !== null) meta.setAttribute('content', prevContent);
      else meta.removeAttribute('content');
    };
  }, []);

  const passwordStrength = (() => {
    if (passcode.length === 0) return null;
    let score = 0;
    if (passcode.length >= 8) score += 1;
    if (passcode.length >= 12) score += 1;
    if (/[A-Z]/.test(passcode) && /[a-z]/.test(passcode)) score += 1;
    if (/\d/.test(passcode) || /[^A-Za-z0-9]/.test(passcode)) score += 1;
    if (score <= 1) return { label: 'Weak', color: '#DC2626', width: '25%' };
    if (score === 2) return { label: 'Fair', color: '#D97706', width: '50%' };
    if (score === 3) return { label: 'Strong', color: '#0D47FF', width: '75%' };
    return { label: 'Excellent', color: '#16A34A', width: '100%' };
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      setError('Enter your email address or administrator username.');
      return;
    }

    if (isClaimMode) {
      if (passcode.length < 8) {
        setError('Create a password with at least 8 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await claimAdminPasscode(passcode, trimmedIdentifier);
      setBusy(false);
      if (!res.ok) {
        setError(res.error || 'Unable to initialize administrator credentials.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      setActiveView('newsroom');
      return;
    }

    if (!passcode.trim()) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    const res = await loginUnified(trimmedIdentifier, passcode);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Invalid credentials.');
      return;
    }
    setPasscode('');
    setActiveView('newsroom');
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    const res = await signInWithGoogle();
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Google sign-in failed.');
      return;
    }
    setActiveView('newsroom');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#080B12] text-neutral-900 dark:text-neutral-100 flex flex-col">
      {/* Minimal Editorial Masthead Bar */}
      <header className="border-b border-neutral-200 dark:border-neutral-800/80 bg-white dark:bg-[#0B0F17]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                goHome();
              }
            }}
            aria-label={`${siteSettings.siteName || 'BINDUZ'} Home`}
            title={`Go to ${siteSettings.siteName || 'BINDUZ'} Homepage`}
            className="flex items-center gap-3 text-left cursor-pointer group rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E1262D]"
          >
            {siteSettings.siteIconUrl ? (
              <img
                src={siteSettings.siteIconUrl}
                alt={siteSettings.siteName || 'Site Icon'}
                className="w-8 h-8 rounded-sm object-cover shrink-0 bg-neutral-100 dark:bg-neutral-800 group-hover:opacity-90 transition-opacity"
              />
            ) : (
              <span
                style={{ backgroundColor: brandColor }}
                className="w-8 h-8 text-white font-display font-black text-base flex items-center justify-center rounded-sm shrink-0 group-hover:opacity-90 transition-opacity"
              >
                {siteSettings.brandMarkText || 'B'}
              </span>
            )}
            <span className="font-display font-bold text-lg tracking-tight text-neutral-900 dark:text-white group-hover:text-[#E1262D] transition-colors whitespace-nowrap">
              {siteSettings.siteName || 'BINDUZ'}
            </span>
          </a>

          <button
            type="button"
            onClick={goHome}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Back to Publication</span>
          </button>
        </div>
      </header>

      {/* Centered Focused Editorial Auth Canvas */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-[440px]">
          <div className="bg-white dark:bg-[#0E131D] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-sm p-6 sm:p-8 space-y-6">
            {isStaffAuthenticated ? (
              <div className="space-y-6">
                <div className="space-y-2 border-b border-neutral-200 dark:border-neutral-800 pb-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Signed In</span>
                  </div>
                  <h1 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
                    {adminToken
                      ? adminUsername || 'Editorial Administrator'
                      : staffProfile?.name || 'Editorial Workspace'}
                  </h1>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    Active role: <span className="font-semibold text-neutral-900 dark:text-white">{effectiveRole}</span>
                    {staffProfile?.department ? ` · ${staffProfile.department}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
                    <div className="text-neutral-500">Publishing</div>
                    <div className="font-semibold text-neutral-900 dark:text-white mt-0.5">
                      {permissions.canPublish ? 'Enabled' : 'Draft Review'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
                    <div className="text-neutral-500">Site &amp; Builder</div>
                    <div className="font-semibold text-neutral-900 dark:text-white mt-0.5">
                      {permissions.canManagePages || permissions.canCustomizeSite ? 'Full Access' : 'Scoped'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('newsroom')}
                    style={{ backgroundColor: brandColor }}
                    className="w-full h-11 px-4 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <span>Open Editorial Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full h-11 px-4 rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                    <ShieldCheck className="w-4 h-4 text-[#E1262D]" />
                    <span>{isClaimMode ? 'Initial Workspace Setup' : 'Editorial Portal'}</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
                    {isClaimMode ? 'Set Administrator Access' : 'Sign in to Binduz CMS'}
                  </h1>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {isClaimMode
                      ? 'Create the primary administrator username and password to unlock the newsroom and site controls.'
                      : 'Enter your staff email or administrator username to access your editorial workspace.'}
                  </p>
                </div>

                {apiOfflineOnDomain && (
                  <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 leading-relaxed space-y-2">
                    <p>
                      The backend API server (<span className="font-mono font-semibold">/api/*</span>) was not reached on{' '}
                      <span className="font-mono font-semibold">
                        {typeof window !== 'undefined' ? window.location.hostname : 'this domain'}
                      </span>
                      . Full-stack username/passcode sign-in requires running <span className="font-mono font-semibold">npm start</span> on this host.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        void refreshAdminAuthStatus();
                      }}
                      className="inline-flex items-center font-semibold underline hover:opacity-80 cursor-pointer"
                    >
                      Retry backend check
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cms-login-identifier"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                    >
                      {isClaimMode ? 'Administrator Username or Email' : 'Email or Username'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="cms-login-identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={isClaimMode ? 'admin@organization.com' : 'name@organization.com'}
                        className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E1262D]/20 focus:border-[#E1262D] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cms-login-password"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                    >
                      {isClaimMode ? 'Create Password' : 'Password'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="cms-login-password"
                        type={showPasscode ? 'text' : 'password'}
                        required
                        autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter password"
                        className="w-full h-11 pl-10 pr-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E1262D]/20 focus:border-[#E1262D] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((v) => !v)}
                        aria-label={showPasscode ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                      >
                        {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {isClaimMode && passwordStrength && (
                      <div className="pt-1 space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full transition-all duration-200"
                            style={{ width: passwordStrength.width, backgroundColor: passwordStrength.color }}
                          />
                        </div>
                        <div className="text-[11px] font-medium text-neutral-500 flex justify-between">
                          <span>Minimum 8 characters</span>
                          <span style={{ color: passwordStrength.color }}>{passwordStrength.label}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {isClaimMode && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="cms-login-confirm"
                        className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                      >
                        Confirm Password
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="cms-login-confirm"
                          type={showPasscode ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={confirmPasscode}
                          onChange={(e) => setConfirmPasscode(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E1262D]/20 focus:border-[#E1262D] transition-colors"
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    style={{ backgroundColor: brandColor }}
                    className="w-full h-11 px-4 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
                  >
                    <span>
                      {busy
                        ? 'Signing in...'
                        : isClaimMode
                          ? 'Create Administrator Account'
                          : 'Sign In'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
                  <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    or
                  </span>
                  <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleLogin()}
                  className="w-full h-11 px-4 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-sm font-semibold text-neutral-800 dark:text-neutral-100 flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0D47FF] dark:text-sky-400" />
                  <span>Continue with Google Account</span>
                </button>

                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400">
                  Authorized staff permissions and roles are managed inside the editorial workspace after sign-in.
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
