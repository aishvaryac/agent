import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Boxes,
  Briefcase,
  ChevronRight,
  Eye,
  EyeOff,
  Factory,
  IndianRupee,
  Lock,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  User,
  Zap,
} from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import { authFetch, setStoredToken } from '../utils/api.js';

const DEMO_ACCOUNTS = [
  {
    label: 'Admin (Executive)',
    roleBadge: 'Admin',
    username: 'admin',
    password: 'Admin@123',
    dept: 'Executive',
    icon: User,
    iconBg: 'bg-violet-100 text-[#6d28d9]',
  },
  {
    label: 'Inventory Mgr',
    roleBadge: 'Manager',
    username: 'inv_mgr',
    password: 'Nexus@123',
    dept: 'Inventory',
    icon: Boxes,
    iconBg: 'bg-blue-100 text-blue-600',
  },
  {
    label: 'Procurement Mgr',
    roleBadge: 'Manager',
    username: 'proc_mgr',
    password: 'Nexus@123',
    dept: 'Procurement',
    icon: ShoppingCart,
    iconBg: 'bg-indigo-100 text-indigo-600',
  },
  {
    label: 'Transport Mgr',
    roleBadge: 'Manager',
    username: 'trans_mgr',
    password: 'Nexus@123',
    dept: 'Transport',
    icon: Truck,
    iconBg: 'bg-sky-100 text-sky-600',
  },
  {
    label: 'Finance Mgr',
    roleBadge: 'Manager',
    username: 'fin_mgr',
    password: 'Nexus@123',
    dept: 'Finance',
    icon: IndianRupee,
    iconBg: 'bg-emerald-100 text-emerald-600',
  },
  {
    label: 'Operations Mgr',
    roleBadge: 'Manager',
    username: 'ops_mgr',
    password: 'Nexus@123',
    dept: 'Operations',
    icon: Factory,
    iconBg: 'bg-purple-100 text-purple-600',
  },
  {
    label: 'Inventory Staff',
    roleBadge: 'Employee',
    username: 'rahul_inv',
    password: 'Nexus@123',
    dept: 'Inventory',
    icon: Briefcase,
    iconBg: 'bg-teal-100 text-teal-700',
  },
];

export const AuthView = ({ onLoginSuccess, onBackHome }) => {
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [presetSearch, setPresetSearch] = useState('');

  const filteredAccounts = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    if (!q) return DEMO_ACCOUNTS;
    return DEMO_ACCOUNTS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q) ||
        a.roleBadge.toLowerCase().includes(q) ||
        a.dept.toLowerCase().includes(q)
    );
  }, [presetSearch]);

  const selectedAccount =
    DEMO_ACCOUNTS.find((a) => a.username === identifier.trim().toLowerCase()) || DEMO_ACCOUNTS[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please enter your username/email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await authFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      setStoredToken(data.token);
      onLoginSuccess(data.user);
    } catch {
      setError('Unable to reach Python Flask authentication server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="nexus-page-bg min-h-screen text-[#091138] flex flex-col justify-between px-4 sm:px-8 py-5 relative overflow-hidden">
      {/* Subtle luminous background wave accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-20 h-[420px] w-[420px] rounded-full bg-sky-400/20 blur-3xl"
      />

      {/* Top Floating Search & Status Bar (matching reference login layout) */}
      <header className="relative z-10 mx-auto w-full max-w-[1160px] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px] max-w-md">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-2 text-xs font-bold text-[#312e81] shadow-sm hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </button>

          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-400" />
            <input
              type="text"
              value={presetSearch}
              onChange={(e) => setPresetSearch(e.target.value)}
              placeholder="Search accounts, roles..."
              className="w-full rounded-full border border-white bg-white/90 pl-10 pr-4 py-2 text-xs text-[#091138] placeholder:text-slate-400 shadow-[0_6px_18px_rgba(79,70,229,0.08)] focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white/90 px-3 py-1.5 text-[11.5px] font-bold text-emerald-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Python Flask + MongoDB Online
          </span>
          <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white bg-white/90 text-[#4f46e5] shadow-sm">
            <Bell className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              6
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white bg-white/90 pl-1.5 pr-3.5 py-1 shadow-sm">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#091138] text-xs font-bold text-white">
              {selectedAccount.roleBadge.slice(0, 1)}
            </span>
            <span className="text-xs font-bold text-[#091138]">{selectedAccount.roleBadge}</span>
          </div>
        </div>
      </header>

      {/* Center 2-Column Glassmorphic Auth Workspace */}
      <main className="relative z-10 mx-auto my-6 w-full max-w-[1160px] grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Card: Sign In + Control Tower Visual */}
        <div className="lg:col-span-7 nexus-glass-card rounded-[30px] p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden">
          {/* Decorative Tower Artwork Corner */}
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <NexusLogoMark className="h-11 w-12 shrink-0" />
                  <div>
                    <div className="font-display text-2xl font-extrabold tracking-tight text-[#091138]">
                      NEXUS OPS
                    </div>
                    <div className="text-[11.5px] font-semibold text-[#475580]">
                      Automate &bull; Coordinate &bull; Optimize
                    </div>
                  </div>
                </div>

                <h1 className="mt-7 font-display text-3xl sm:text-[38px] font-extrabold leading-[1.08] tracking-tight text-[#091138]">
                  Sign in to
                  <br />
                  <span className="bg-gradient-to-r from-[#7c3aed] via-[#4f46e5] to-[#0ea5e9] bg-clip-text text-transparent">
                    Control Tower
                  </span>
                </h1>
                <p className="mt-2.5 max-w-sm text-xs sm:text-[13.5px] leading-relaxed text-[#475580]">
                  Authenticated with <strong className="text-[#091138]">bcrypt + JWT</strong>. Every
                  session and 6-agent action is audited in MongoDB.
                </p>
              </div>

              {/* Futuristic Isometric Control Tower Visual */}
              <div className="hidden sm:flex relative w-44 h-44 shrink-0 rounded-2xl overflow-hidden border border-indigo-200/80 shadow-[0_14px_34px_rgba(79,70,229,0.22)]">
                <img
                  src="/assets/hero-hq-scene.png"
                  alt="NEXUS OPS Control Tower"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#091138]/80 via-indigo-900/25 to-transparent" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-white">
                  <span className="rounded-md bg-white/20 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold">
                    6 AI Agents
                  </span>
                  <span className="rounded-md bg-sky-500/80 px-2 py-0.5 text-[10px] font-bold">
                    Live Sync
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <label className="block text-[11.5px] font-bold text-[#36416c] mb-1.5">
                  Username or Work Email
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-[#5b46f6]">
                    <User className="h-4 w-4" />
                  </span>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. admin or inventory@nexusops.ai"
                    className="w-full rounded-2xl border border-indigo-200/90 bg-white/95 pl-13 pr-4 py-3 text-sm font-semibold text-[#091138] placeholder:text-slate-400 shadow-sm focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-bold text-[#36416c] mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-[#5b46f6]">
                    <Lock className="h-4 w-4" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-2xl border border-indigo-200/90 bg-white/95 pl-13 pr-11 py-3 text-sm font-semibold text-[#091138] placeholder:text-slate-400 shadow-sm focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#4f46e5] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#7c3aed] via-[#4f46e5] to-[#0ea5e9] py-3.5 text-sm font-bold text-white shadow-[0_12px_28px_rgba(79,70,229,0.36)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-55 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Verifying Credentials...' : 'Sign In Securely'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-indigo-100/80 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#36416c]">
            <span className="inline-flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              Secure &bull; Encrypted &bull; Trusted
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              RBAC + Lockout Protection Active
            </span>
          </div>
        </div>

        {/* Right Card: Quick Role Test Presets */}
        <div className="lg:col-span-5 nexus-glass-card rounded-[30px] overflow-hidden flex flex-col justify-between">
          <div>
            <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-6 py-5 text-white flex items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-md">
                  <Zap className="h-5 w-5 text-sky-200" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-extrabold leading-tight">
                    Quick Role Test Presets
                  </h2>
                  <p className="mt-1 text-[11.5px] text-indigo-100/90 leading-snug">
                    Click any account to fill credentials, then Sign In to access the Admin Console
                    or 6-Agent Control Tower.
                  </p>
                </div>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-2.5">
              {filteredAccounts.length === 0 ? (
                <div className="rounded-2xl border border-indigo-100 bg-white/80 p-5 text-center text-xs text-slate-500">
                  No preset accounts match &ldquo;{presetSearch}&rdquo;.
                </div>
              ) : (
                filteredAccounts.map((acc) => {
                  const Icon = acc.icon;
                  const selected = identifier.trim().toLowerCase() === acc.username;
                  return (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setIdentifier(acc.username);
                        setPassword(acc.password);
                        setError('');
                      }}
                      className={`w-full flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#6366f1] bg-indigo-50/95 shadow-[0_6px_18px_rgba(99,102,241,0.16)]'
                          : 'border-indigo-100/90 bg-white/90 hover:border-indigo-200 hover:bg-indigo-50/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${acc.iconBg}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="truncate">
                          <div className="text-xs font-extrabold text-[#091138] truncate">
                            {acc.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {acc.username} / {acc.password}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                            acc.roleBadge === 'Admin'
                              ? 'bg-violet-100 text-[#6d28d9] border-violet-200'
                              : acc.roleBadge === 'Manager'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {acc.roleBadge}
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="mx-4 sm:mx-5 mb-4 sm:mb-5 rounded-2xl border border-indigo-100 bg-indigo-50/75 px-4 py-3 flex items-center gap-2.5 text-[11.5px] text-[#36416c]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#5b46f6]" />
            <span>
              Passwords are secured with salted{' '}
              <strong className="text-[#091138]">bcrypt</strong> hashes in MongoDB.
            </span>
          </div>
        </div>
      </main>

      {/* Bottom Footer Strip */}
      <footer className="relative z-10 mx-auto w-full max-w-[1160px] flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-semibold text-[#36416c]">
        <div className="inline-flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#5b46f6]" />
          <span>Build. Monitor. Optimize.</span>
        </div>
        <div className="text-[11.5px] text-slate-500">
          &copy; {new Date().getFullYear()} NEXUS OPS. All rights reserved.
        </div>
      </footer>
    </div>
  );
};
