import {
  Activity,
  AlertTriangle,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  Moon,
  Palette,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  Upload,
  User,
  UserCheck,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import {
  AccountNotificationPreferences,
  AdminProfileData,
  LanguageCode,
  RolePermissionSet,
} from '../types/newspaper';

type ProfileSubTab = 'profile' | 'credentials' | 'preferences' | 'security';

const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'bn', label: 'Bangla', native: 'বাংলা' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ar', label: 'Arabic (RTL)', native: 'العربية' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
];

const NEWSROOM_TIMEZONES = [
  'Asia/Dhaka',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const SESSION_TTL_OPTIONS = [
  { value: 2, label: '2 hours (Strict)' },
  { value: 4, label: '4 hours (Editorial Shift)' },
  { value: 8, label: '8 hours (Standard Day)' },
  { value: 12, label: '12 hours (Extended Shift)' },
  { value: 24, label: '24 hours' },
  { value: 72, label: '72 hours' },
];

const PERMISSION_LABELS: Array<{ key: keyof RolePermissionSet; label: string }> = [
  { key: 'canAccessNewsroom', label: 'CMS Desk Access' },
  { key: 'canWriteDraft', label: 'Write Drafts' },
  { key: 'canEditAll', label: 'Edit All Posts' },
  { key: 'canProofread', label: 'Proofread Queue' },
  { key: 'canPublish', label: 'Publish Stories' },
  { key: 'canManagePages', label: 'Pages Builder' },
  { key: 'canCustomizeSite', label: 'Site Appearance' },
  { key: 'canManageSeo', label: 'SEO & AI GEO' },
  { key: 'canManageMedia', label: 'Media Library' },
  { key: 'canManageAds', label: 'Ads & Promos' },
  { key: 'canModerateComments', label: 'Moderate Comments' },
  { key: 'canViewAnalytics', label: 'View Analytics' },
  { key: 'canManageSubscribers', label: 'Subscribers & Mail' },
  { key: 'canManageAutomation', label: 'Automation Studio' },
  { key: 'canManageSocial', label: 'Social Media Hub' },
  { key: 'canViewAuditLogs', label: 'Audit Logs' },
  { key: 'canManageRoles', label: 'Roles & Staff' },
  { key: 'canConfigureSettings', label: 'System Settings' },
  { key: 'canComment', label: 'Post Comments' },
  { key: 'canBookmark', label: 'Bookmarks' },
];

function evaluatePasscodeStrength(value: string): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!value) {
    return {
      score: 0,
      label: 'No change',
      barClass: 'bg-slate-200 dark:bg-neutral-800',
      textClass: 'text-slate-400',
    };
  }
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^a-zA-Z0-9]/.test(value)) score += 1;

  if (score <= 2) {
    return {
      score: Math.max(1, score),
      label: 'Weak — add numbers & symbols',
      barClass: 'bg-rose-500',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Fair — add length or mixed case',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (score === 4) {
    return {
      score: 4,
      label: 'Good',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  return {
    score: 5,
    label: 'Strong',
    barClass: 'bg-[#7C3AED]',
    textClass: 'text-[#6D28D9] dark:text-violet-400',
  };
}

function formatExpiryRemaining(expiresAt?: number | null): string {
  if (!expiresAt) return 'Managed by Firebase Auth';
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) return 'Expired — sign in again';
  const totalMin = Math.floor(diffMs / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m remaining`;
  return `${Math.max(1, m)}m remaining`;
}

export function AdminProfilePanel() {
  const {
    accountProfile,
    accountSession,
    profileSecurityLogs,
    fetchMyProfile,
    updateMyProfile,
    updateAdminCredentials,
    resetAdminCredentialsToEnv,
    revokeOtherSessions,
    changeStaffPassword,
    uploadMediaFile,
    getLastUploadError,
    permissions,
    effectiveRole,
    adminUsername,
    staffProfile,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    openCmsWorkspace,
    pushToast,
    signOut,
  } = useNewspaper();

  const [subTab, setSubTab] = useState<ProfileSubTab>('profile');
  const [loadingRefresh, setLoadingRefresh] = useState(false);

  // Profile & Preferences Form State
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [socialX, setSocialX] = useState('');
  const [socialLinkedin, setSocialLinkedin] = useState('');
  const [socialWebsite, setSocialWebsite] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [sessionTtlHours, setSessionTtlHours] = useState<number>(8);
  const [notifications, setNotifications] = useState<AccountNotificationPreferences>({
    breakingAlerts: true,
    commentModeration: true,
    subscriberDigest: true,
    securityLogins: true,
  });

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileBanner, setProfileBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Super Admin Credential Rotation Form State
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [revokeOthersOnCredSave, setRevokeOthersOnCredSave] = useState(true);
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [credBanner, setCredBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmResetEnv, setConfirmResetEnv] = useState(false);
  const [resettingEnv, setResettingEnv] = useState(false);

  // Staff Password Form State
  const [staffCurrentPassword, setStaffCurrentPassword] = useState('');
  const [staffNewPassword, setStaffNewPassword] = useState('');
  const [staffConfirmPassword, setStaffConfirmPassword] = useState('');
  const [savingStaffPass, setSavingStaffPass] = useState(false);
  const [staffBanner, setStaffBanner] = useState<{ ok: boolean; msg: string } | null>(null);

  // Session & Logs State
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [logSearch, setLogSearch] = useState('');

  useEffect(() => {
    if (!accountProfile) {
      void fetchMyProfile();
    }
  }, [accountProfile, fetchMyProfile]);

  useEffect(() => {
    if (!accountProfile) return;
    setDisplayName(accountProfile.displayName || '');
    setEmail(accountProfile.email || '');
    setTitle(accountProfile.title || '');
    setDepartment(accountProfile.department || '');
    setLocation(accountProfile.location || '');
    setPhone(accountProfile.phone || '');
    setBio(accountProfile.bio || '');
    setAvatarUrl(accountProfile.avatarUrl || '');
    setSocialX(accountProfile.socialLinks?.x || '');
    setSocialLinkedin(accountProfile.socialLinks?.linkedin || '');
    setSocialWebsite(accountProfile.socialLinks?.website || '');
    setTimezone(accountProfile.timezone || 'Asia/Dhaka');
    setPreferredLanguage((accountProfile.preferredLanguage || language || 'en') as LanguageCode);
    setSessionTtlHours(accountProfile.sessionTtlHours || 8);
    setNotifications({
      breakingAlerts: accountProfile.notifications?.breakingAlerts !== false,
      commentModeration: accountProfile.notifications?.commentModeration !== false,
      subscriberDigest: Boolean(accountProfile.notifications?.subscriberDigest),
      securityLogins: accountProfile.notifications?.securityLogins !== false,
    });
    setNewUsername(accountProfile.username || '');
  }, [accountProfile, language]);

  const fallbackName =
    displayName || staffProfile?.name || adminUsername || 'Super Admin';
  const avatarInitial = fallbackName.trim().slice(0, 1).toUpperCase() || 'A';

  const passcodeStrength = useMemo(
    () =>
      evaluatePasscodeStrength(
        accountProfile?.accountType === 'staff' ? staffNewPassword : newPasscode
      ),
    [accountProfile?.accountType, staffNewPassword, newPasscode]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return profileSecurityLogs;
    return profileSecurityLogs.filter(
      (l) =>
        (l.action || '').toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q) ||
        (l.actorId || '').toLowerCase().includes(q)
    );
  }, [profileSecurityLogs, logSearch]);

  const authSourceLabel = useMemo(() => {
    switch (accountProfile?.authSource) {
      case 'profile_override':
        return 'Profile Override (scrypt)';
      case 'env':
        return 'Host Environment Vault';
      case 'claimed':
        return 'Claimed Admin Vault';
      case 'google':
        return 'Verified Google Super Admin';
      case 'staff':
        return 'Staff Credential Account';
      default:
        return 'Active Session';
    }
  }, [accountProfile?.authSource]);

  const buildProfilePayload = (): Partial<AdminProfileData> => ({
    displayName: displayName.trim(),
    ...(accountProfile?.accountType !== 'staff' ? { email: email.trim() } : {}),
    title: title.trim(),
    department: department.trim(),
    location: location.trim(),
    phone: phone.trim(),
    bio: bio.trim(),
    avatarUrl: avatarUrl.trim(),
    timezone: timezone.trim() || 'Asia/Dhaka',
    preferredLanguage,
    socialLinks: {
      x: socialX.trim(),
      linkedin: socialLinkedin.trim(),
      website: socialWebsite.trim(),
    },
    notifications,
    ...(accountProfile?.canEditUsernameAndPasscode ? { sessionTtlHours } : {}),
  });

  const handleSaveProfileAndPreferences = async (
    ev: React.FormEvent,
    applyUiLanguage = false
  ) => {
    ev.preventDefault();
    setProfileBanner(null);
    if (displayName.trim().length < 2) {
      setProfileBanner({ ok: false, msg: 'Display name must be at least 2 characters.' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateMyProfile(buildProfilePayload());
      if (!res.ok) {
        setProfileBanner({ ok: false, msg: res.error || 'Could not update profile.' });
      } else {
        if (applyUiLanguage && preferredLanguage !== language) {
          setLanguage(preferredLanguage);
        }
        setProfileBanner({
          ok: true,
          msg: applyUiLanguage
            ? 'Workspace preferences, timezone & notifications saved.'
            : 'Profile details, author bio & avatar saved.',
        });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|jfif|webp|gif|ico|svg|avif|bmp)$/i.test(file.name || '');
    if (!isImageFile) {
      pushToast('Invalid File', 'Please select a PNG, JPEG, WebP, GIF, or ICO image for your avatar.');
      return;
    }
    setUploadingAvatar(true);
    setProfileBanner(null);
    try {
      const uploaded = await uploadMediaFile(file, {
        title: `${fallbackName} Avatar`,
        altText: `${fallbackName} profile avatar`,
        aspectRatio: '1:1',
      });
      if (uploaded?.url) {
        setAvatarUrl(uploaded.url);
        if (displayName.trim().length >= 2) {
          const saved = await updateMyProfile({
            ...buildProfilePayload(),
            avatarUrl: uploaded.url,
          });
          if (saved.ok) {
            setProfileBanner({ ok: true, msg: 'Avatar uploaded and applied to your profile.' });
          } else {
            setProfileBanner({ ok: false, msg: saved.error || 'Avatar uploaded but failed to link to profile.' });
          }
        }
      } else {
        setProfileBanner({
          ok: false,
          msg: getLastUploadError() || 'Could not upload avatar image. Please try again.',
        });
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAdminCredSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setCredBanner(null);
    const cleanUser = newUsername.trim();
    const isGoogleAdmin = accountSession?.authMethod === 'google_firebase';

    if (!isGoogleAdmin && !currentPasscode.trim()) {
      setCredBanner({ ok: false, msg: 'Enter your current passcode to verify identity.' });
      return;
    }
    if (cleanUser && !/^[a-zA-Z0-9._@-]{2,64}$/.test(cleanUser)) {
      setCredBanner({
        ok: false,
        msg: 'Username must be 2–64 characters using letters, numbers, dots, underscores, @, or hyphens.',
      });
      return;
    }
    if (newPasscode.trim()) {
      const pass = newPasscode.trim();
      const classes = [/[a-z]/.test(pass), /[A-Z]/.test(pass), /[0-9]/.test(pass), /[^a-zA-Z0-9]/.test(pass)].filter(Boolean).length;
      if (pass.length < 8 || classes < 2) {
        setCredBanner({
          ok: false,
          msg: 'New passcode must be 8–128 characters with at least two character types (letters, numbers, or symbols).',
        });
        return;
      }
      if (pass !== confirmPasscode.trim()) {
        setCredBanner({ ok: false, msg: 'New passcode and confirmation do not match.' });
        return;
      }
    }

    setSavingCreds(true);
    try {
      const res = await updateAdminCredentials({
        ...(currentPasscode.trim() ? { currentPasscode: currentPasscode.trim() } : {}),
        ...(cleanUser ? { newUsername: cleanUser } : {}),
        ...(newPasscode.trim()
          ? { newPasscode: newPasscode.trim(), confirmPasscode: confirmPasscode.trim() }
          : {}),
        revokeOtherSessions: revokeOthersOnCredSave,
      });
      if (!res.ok) {
        setCredBanner({ ok: false, msg: res.error || 'Could not update credentials.' });
      } else {
        setCurrentPasscode('');
        setNewPasscode('');
        setConfirmPasscode('');
        setCredBanner({
          ok: true,
          msg: `Updated credentials for "${res.username || cleanUser}". Your current session has been refreshed automatically.`,
        });
      }
    } finally {
      setSavingCreds(false);
    }
  };

  const handleResetToEnv = async () => {
    setCredBanner(null);
    setResettingEnv(true);
    try {
      const res = await resetAdminCredentialsToEnv();
      setConfirmResetEnv(false);
      if (!res.ok) {
        setCredBanner({ ok: false, msg: res.error || 'Failed to revert credentials.' });
      } else {
        setCredBanner({
          ok: true,
          msg: `Reverted sign-in back to host environment username "${res.username || 'admin'}".`,
        });
      }
    } finally {
      setResettingEnv(false);
    }
  };

  const handleStaffPassSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setStaffBanner(null);
    if (!staffCurrentPassword.trim() || !staffNewPassword.trim()) {
      setStaffBanner({ ok: false, msg: 'Enter both your current and new passwords.' });
      return;
    }
    if (staffNewPassword.trim().length < 8) {
      setStaffBanner({ ok: false, msg: 'New password must be at least 8 characters.' });
      return;
    }
    if (staffNewPassword.trim() !== staffConfirmPassword.trim()) {
      setStaffBanner({ ok: false, msg: 'New password and confirmation do not match.' });
      return;
    }
    setSavingStaffPass(true);
    try {
      const res = await changeStaffPassword(staffCurrentPassword.trim(), staffNewPassword.trim());
      if (!res.ok) {
        setStaffBanner({ ok: false, msg: res.error || 'Password update failed.' });
      } else {
        setStaffCurrentPassword('');
        setStaffNewPassword('');
        setStaffConfirmPassword('');
        setStaffBanner({
          ok: true,
          msg: 'Your staff password has been updated and older sessions were invalidated.',
        });
      }
    } finally {
      setSavingStaffPass(false);
    }
  };

  const handleRevokeSessions = async () => {
    setRevokingSessions(true);
    try {
      await revokeOtherSessions();
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportProfileJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      profile: accountProfile,
      session: accountSession,
      permissions,
      recentSecurityLogs: profileSecurityLogs,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconpostbd-profile-${(accountProfile?.username || 'account').replace(/[^a-z0-9_-]/gi, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported', 'Downloaded profile & security audit snapshot.');
  };

  const handleRefresh = async () => {
    setLoadingRefresh(true);
    try {
      await fetchMyProfile();
    } finally {
      setLoadingRefresh(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Top Account Identity Banner */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div className="relative shrink-0 w-20 h-20">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fallbackName}
                className="w-20 h-20 rounded-2xl object-cover border-2 border-[#7C3AED]/30 bg-slate-100 dark:bg-neutral-800"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white font-display text-2xl font-bold flex items-center justify-center shadow-sm">
                {avatarInitial}
              </div>
            )}
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => avatarInputRef.current?.click()}
              title="Upload new avatar image"
              className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-2 border-white dark:border-[#111622] flex items-center justify-center hover:opacity-90 cursor-pointer shadow-sm disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon,image/svg+xml,.jfif,.ico,.svg"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {fallbackName}
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#F3EEFE] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-violet-300 font-bold text-[11px]">
                {effectiveRole}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>{authSourceLabel}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1 font-mono">
                <UserCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>@{accountProfile?.username || adminUsername || 'admin'}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                <span>{email || accountProfile?.email || 'admin@iconpostbd.news'}</span>
              </span>
              {(title || department) && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>
                    {[title, department].filter(Boolean).join(' · ')}
                  </span>
                </span>
              )}
              {location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{location}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(permissions.canCustomizeSite || permissions.canConfigureSettings) && (
            <button
              type="button"
              onClick={() => openCmsWorkspace('appearance', { area: 'theme' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[#7C3AED]/30 bg-[#F3EEFE]/70 dark:bg-[#7C3AED]/15 hover:border-[#7C3AED] font-semibold text-[#6D28D9] dark:text-violet-300 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Site Icon, Favicon &amp; Name</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loadingRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F8F9FD] dark:bg-neutral-900 hover:border-[#7C3AED] font-semibold text-slate-700 dark:text-neutral-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRefresh ? 'animate-spin text-[#7C3AED]' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={handleExportProfileJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-[#7C3AED] font-semibold text-slate-700 dark:text-neutral-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-1.5 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'profile', label: 'Profile & Author Bio', icon: User },
            { id: 'credentials', label: 'Username & Passcode', icon: KeyRound },
            { id: 'preferences', label: 'Preferences & Alerts', icon: Sliders },
            { id: 'security', label: 'Sessions, Roles & Security Log', icon: Shield },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`flex-1 min-w-[165px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-[#F3EEFE] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-violet-300'
                  : 'text-slate-600 dark:text-neutral-400 hover:bg-[#F8F9FD] dark:hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: PROFILE & AUTHOR BIO */}
      {subTab === 'profile' && (
        <form
          onSubmit={(ev) => void handleSaveProfileAndPreferences(ev, false)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-8 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Identity, Contact &amp; Editorial Byline
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Changes sync immediately across dashboard identity headers and audit trails.
                </p>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                ID: {accountProfile?.id || 'admin'}
              </span>
            </div>

            {profileBanner && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 ${
                  profileBanner.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                }`}
              >
                {profileBanner.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="font-semibold">{profileBanner.msg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Display Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Global Publisher"
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={email}
                  disabled={accountProfile?.accountType === 'staff'}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@iconpostbd.news"
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED] disabled:opacity-60"
                />
                {accountProfile?.accountType === 'staff' && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Staff login email is managed by Super Admin in Staff &amp; Roles.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Editorial Title / Designation
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Global Publisher & Super Admin"
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Department / Desk
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Executive & Global Desk"
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Bureau / Location
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={100}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Dhaka Newsroom"
                    className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Direct Phone / Press Line
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+880 1700-000000"
                    className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700 dark:text-neutral-200">
                  Author Bio &amp; Editorial Credentials
                </label>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  {bio.length} / 600
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={600}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Write a concise newsroom biography..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#F1F5F9] dark:border-neutral-800">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingProfile ? 'Saving Profile...' : 'Save Profile Changes'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-5">
            {/* Avatar Card */}
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#7C3AED]" />
                <span>Avatar Photo</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                Upload a square PNG/JPEG/WebP image or paste an HTTPS / local media URL.
              </p>
              <input
                type="text"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://... or /uploads/avatar.webp"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white font-mono text-[11px]"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#F8F9FD] dark:bg-neutral-900 hover:border-[#7C3AED] font-bold text-slate-700 dark:text-neutral-200 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAvatar ? 'Uploading...' : 'Upload Image'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    title="Clear avatar URL"
                    className="min-h-[38px] px-3 inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Social & Public Verification Links */}
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#7C3AED]" />
                <span>Social &amp; Byline Links</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  X / Twitter Handle or Profile
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={socialX}
                  onChange={(e) => setSocialX(e.target.value)}
                  placeholder="@iconpostbdnews"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  LinkedIn URL
                </label>
                <input
                  type="url"
                  value={socialLinkedin}
                  onChange={(e) => setSocialLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  Personal Website / Portfolio
                </label>
                <input
                  type="url"
                  value={socialWebsite}
                  onChange={(e) => setSocialWebsite(e.target.value)}
                  placeholder="https://iconpostbd.news/author/..."
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </form>
      )}

      {/* SUB-TAB 2: USERNAME & PASSCODE */}
      {subTab === 'credentials' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-5">
            {accountProfile?.canEditUsernameAndPasscode ? (
              <form onSubmit={handleAdminCredSubmit} className="space-y-4">
                <div className="border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Super Admin Username &amp; Passcode
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Update your stealth portal sign-in username, rotate your scrypt-hashed passcode, or leave New Passcode blank to update only the username.
                  </p>
                </div>

                {accountProfile.isEphemeralServerless && (
                  <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">Serverless Environment Notice</div>
                      <p className="text-[11px] leading-relaxed">
                        On Vercel Serverless, in-app credential changes apply to warm instances immediately, while cold-starts fall back to your Vercel Environment Variables (<span className="font-mono">ADMIN_USERNAME</span> &amp; <span className="font-mono">ADMIN_PASSCODE</span>). Update them in Vercel Settings too for permanent redeploys.
                      </p>
                    </div>
                  </div>
                )}

                {credBanner && (
                  <div
                    className={`p-3 rounded-xl border flex items-start gap-2 ${
                      credBanner.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {credBanner.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span className="font-semibold">{credBanner.msg}</span>
                  </div>
                )}

                {accountSession?.authMethod === 'google_firebase' ? (
                  <div className="p-3 rounded-xl bg-[#F3EEFE] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-violet-300 font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Verified via Google Super Admin ({accountSession.firebaseEmail}). Current passcode check is bypassed.
                    </span>
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                      Current Admin Passcode *
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showCurrentPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPasscode}
                        onChange={(e) => setCurrentPasscode(e.target.value)}
                        placeholder="Enter current passcode to authorize changes"
                        className="w-full min-h-[40px] pl-9 pr-10 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass((v) => !v)}
                        aria-label={showCurrentPass ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                    Admin Login Username
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="mru"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#7C3AED]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    2–64 characters: letters, numbers, dots (.), underscores (_), or hyphens (-).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                      New Passcode (optional if username only)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showNewPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        placeholder="8+ chars, mixed types"
                        className="w-full min-h-[40px] pl-9 pr-10 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass((v) => !v)}
                        aria-label={showNewPass ? 'Hide new passcode' : 'Show new passcode'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                      Confirm New Passcode
                    </label>
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      placeholder="Re-type new passcode"
                      className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                </div>

                {newPasscode && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Passcode Strength</span>
                      <span className={`font-bold ${passcodeStrength.textClass}`}>
                        {passcodeStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 h-1.5">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <div
                          key={step}
                          className={`rounded-full transition-colors ${
                            passcodeStrength.score >= step
                              ? passcodeStrength.barClass
                              : 'bg-slate-200 dark:bg-neutral-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#ECEFF5] dark:border-neutral-800 bg-[#FAFBFD] dark:bg-neutral-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={revokeOthersOnCredSave}
                    onChange={(e) => setRevokeOthersOnCredSave(e.target.checked)}
                    className="rounded border-slate-300 text-[#7C3AED] focus:ring-[#7C3AED]"
                  />
                  <div>
                    <div className="font-bold text-slate-800 dark:text-neutral-100">
                      Invalidate all other active sessions on save
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400">
                      Keeps this browser signed in with a fresh token while logging out any older tokens.
                    </div>
                  </div>
                </label>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingCreds}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:opacity-95 text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{savingCreds ? 'Updating...' : 'Update Username & Passcode'}</span>
                  </button>
                </div>
              </form>
            ) : accountProfile?.accountType === 'staff' ? (
              <form onSubmit={handleStaffPassSubmit} className="space-y-4">
                <div className="border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Change Staff Password
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Rotate your personal password. Other active sessions on old passwords are automatically invalidated.
                  </p>
                </div>

                {staffBanner && (
                  <div
                    className={`p-3 rounded-xl border flex items-start gap-2 ${
                      staffBanner.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {staffBanner.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span className="font-semibold">{staffBanner.msg}</span>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                    Current Password *
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={staffCurrentPassword}
                    onChange={(e) => setStaffCurrentPassword(e.target.value)}
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                      New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={staffNewPassword}
                      onChange={(e) => setStaffNewPassword(e.target.value)}
                      className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={staffConfirmPassword}
                      onChange={(e) => setStaffConfirmPassword(e.target.value)}
                      className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {staffNewPassword && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">Password Strength</span>
                      <span className={`font-bold ${passcodeStrength.textClass}`}>
                        {passcodeStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 h-1.5">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <div
                          key={step}
                          className={`rounded-full ${
                            passcodeStrength.score >= step
                              ? passcodeStrength.barClass
                              : 'bg-slate-200 dark:bg-neutral-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingStaffPass}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#7C3AED] hover:opacity-95 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{savingStaffPass ? 'Updating...' : 'Update Staff Password'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-[#FAFBFD] dark:bg-neutral-900 border border-[#ECEFF5] dark:border-neutral-800 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  Managed by External Identity Provider
                </div>
                <p className="text-slate-500 dark:text-neutral-400">
                  Your account authenticates through Google Sign-In. Manage your password and MFA directly inside your Google Account security settings.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Credential Vault Status</span>
              </div>
              <div className="space-y-2 text-[11px]">
                <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Active Username</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {accountProfile?.username || adminUsername || 'admin'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Credential Source</span>
                  <span className="font-semibold text-[#6D28D9] dark:text-violet-300">
                    {authSourceLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Hashing Algorithm</span>
                  <span className="font-mono text-slate-700 dark:text-neutral-200">
                    scrypt (16B salt, timingSafeEqual)
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500">Active Session Epoch</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    v{accountProfile?.credentialVersion ?? 1}
                  </span>
                </div>
              </div>
            </div>

            {accountProfile?.canEditUsernameAndPasscode &&
              accountProfile.authSource === 'profile_override' &&
              accountProfile.envConfigured && (
                <div className="bg-white dark:bg-[#111622] border border-amber-200 dark:border-amber-900/50 rounded-2xl p-5 space-y-3">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-amber-500" />
                    <span>Revert to Host Environment Credentials</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Your server currently uses a profile-updated username/passcode override. Revert anytime to restore sign-in using your host&apos;s configured <span className="font-mono">ADMIN_USERNAME</span> &amp; <span className="font-mono">ADMIN_PASSCODE</span>.
                  </p>
                  {confirmResetEnv ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={resettingEnv}
                        onClick={() => void handleResetToEnv()}
                        className="flex-1 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {resettingEnv ? 'Reverting...' : 'Confirm Revert'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetEnv(false)}
                        className="min-h-[38px] px-3 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetEnv(true)}
                      className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Revert to Environment Secrets</span>
                    </button>
                  )}
                </div>
              )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PREFERENCES & ALERTS */}
      {subTab === 'preferences' && (
        <form
          onSubmit={(ev) => void handleSaveProfileAndPreferences(ev, true)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-6 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Workspace Theme, Language &amp; Timezone
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                Customize editorial workspace localization and regional timestamps.
              </p>
            </div>

            {profileBanner && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 ${
                  profileBanner.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                }`}
              >
                {profileBanner.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="font-semibold">{profileBanner.msg}</span>
              </div>
            )}

            <div className="flex items-center justify-between p-3.5 rounded-xl border border-[#ECEFF5] dark:border-neutral-800 bg-[#FAFBFD] dark:bg-neutral-900">
              <div className="flex items-center gap-3">
                {darkMode ? (
                  <Moon className="w-4 h-4 text-[#7C3AED]" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Dashboard Color Theme
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Currently using {darkMode ? 'Dark Newsroom Mode' : 'Light Editorial Mode'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:border-[#7C3AED] font-bold text-slate-700 dark:text-neutral-200 cursor-pointer"
              >
                Switch to {darkMode ? 'Light' : 'Dark'}
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                Preferred Editorial Language
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label} ({opt.native})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                Local Timezone (for Scheduled Posts &amp; Audit Timestamps)
              </label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={NEWSROOM_TIMEZONES.includes(timezone) ? timezone : '__custom'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom') setTimezone(e.target.value);
                  }}
                  className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                >
                  {NEWSROOM_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                  {!NEWSROOM_TIMEZONES.includes(timezone) && (
                    <option value="__custom">{timezone} (Custom)</option>
                  )}
                </select>
              </div>
            </div>

            {accountProfile?.canEditUsernameAndPasscode && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-200 mb-1">
                  Default Login Session Lifetime
                </label>
                <select
                  value={sessionTtlHours}
                  onChange={(e) => setSessionTtlHours(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
                >
                  {SESSION_TTL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#F1F5F9] dark:border-neutral-800">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingProfile ? 'Saving...' : 'Save & Apply Preferences'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-[#F1F5F9] dark:border-neutral-800 pb-3 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#7C3AED]" />
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Notification &amp; Security Alert Preferences
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Control which operational alerts highlight in your newsroom workspace.
                </p>
              </div>
            </div>

            {(
              [
                {
                  key: 'breakingAlerts',
                  title: 'Breaking News & Wire Alerts',
                  desc: 'Highlight breaking wire stories and urgent desk dispatches.',
                },
                {
                  key: 'commentModeration',
                  title: 'Comment Moderation Queue',
                  desc: 'Notify when reader comments enter pending or flagged moderation states.',
                },
                {
                  key: 'subscriberDigest',
                  title: 'Subscriber & Campaign Summaries',
                  desc: 'Surface subscriber dispatch milestones and automation execution results.',
                },
                {
                  key: 'securityLogins',
                  title: 'Sign-In & Credential Security Alerts',
                  desc: 'Track login events, passcode rotations, and session revocations.',
                },
              ] as Array<{
                key: keyof AccountNotificationPreferences;
                title: string;
                desc: string;
              }>
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-[#ECEFF5] dark:border-neutral-800 bg-[#FAFBFD] dark:bg-neutral-900 cursor-pointer"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                    {item.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notifications[item.key]}
                  onChange={(e) =>
                    setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#7C3AED] focus:ring-[#7C3AED]"
                />
              </label>
            ))}
          </div>
        </form>
      )}

      {/* SUB-TAB 4: SESSIONS, PERMISSIONS & SECURITY AUDIT */}
      {subTab === 'security' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Active Session Card */}
            <div className="lg:col-span-5 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#7C3AED]" />
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Current Session Inspector
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                  Active
                </span>
              </div>

              <div className="space-y-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Auth Method</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {accountSession?.authMethod || 'admin_credentials'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Token Lifetime</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatExpiryRemaining(accountSession?.expiresAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Client IP</span>
                  <span className="font-mono text-slate-700 dark:text-neutral-200">
                    {accountSession?.clientIp || '127.0.0.1'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#F1F5F9] dark:border-neutral-800">
                  <span className="text-slate-500">Session Epoch</span>
                  <span className="font-mono font-bold text-[#6D28D9] dark:text-violet-300">
                    v{accountProfile?.credentialVersion ?? 1} ({accountProfile?.sessionTtlHours ?? 8}h TTL)
                  </span>
                </div>
                <div className="py-1.5">
                  <div className="text-slate-500 mb-1">Device / User-Agent</div>
                  <div className="font-mono text-[10px] p-2 rounded-lg bg-[#FAFBFD] dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 break-all">
                    {accountSession?.userAgent || 'Browser session'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={revokingSessions}
                onClick={() => void handleRevokeSessions()}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-bold cursor-pointer disabled:opacity-50"
              >
                <Shield className="w-4 h-4" />
                <span>
                  {revokingSessions ? 'Revoking Other Devices...' : 'Log Out All Other Sessions'}
                </span>
              </button>
            </div>

            {/* 20-Permission Matrix */}
            <div className="lg:col-span-7 bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Assigned Role Capabilities ({effectiveRole})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Enforced server-side on all CMS and API endpoints.
                  </p>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#6D28D9] dark:text-violet-300 tabular-nums">
                  {PERMISSION_LABELS.filter((p) => Boolean(permissions[p.key])).length} / 20 enabled
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {PERMISSION_LABELS.map((item) => {
                  const granted = Boolean(permissions[item.key]);
                  return (
                    <div
                      key={item.key}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-1.5 text-[11px] font-semibold ${
                        granted
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                          : 'bg-[#FAFBFD] dark:bg-neutral-900 border-[#ECEFF5] dark:border-neutral-800 text-slate-400'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          granted ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-25'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Account Security & Activity Log */}
          <div className="bg-white dark:bg-[#111622] border border-[#ECEFF5] dark:border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#7C3AED]" />
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Account Security &amp; Authentication Log
                </h3>
              </div>
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filter security events..."
                className="w-full sm:w-64 min-h-[36px] px-3 py-1.5 rounded-xl border border-[#E8ECF4] dark:border-neutral-700 bg-[#FAFBFD] dark:bg-neutral-900 text-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-neutral-800">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#F3EEFE] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-violet-300">
                        {log.action}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {log.actorId}
                      </span>
                      <span className="text-[10px] text-slate-400">({log.actorRole})</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-neutral-300">
                      {log.details}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                    {log.createdAt ? new Date(String(log.createdAt)).toLocaleString() : '—'}
                  </span>
                </div>
              ))}
              {filteredLogs.length === 0 && (
                <div className="py-8 text-center text-slate-400">
                  No security events recorded for this filter yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
