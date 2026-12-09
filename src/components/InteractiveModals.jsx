import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowRight,
  CheckCircle2,
  Search,
  Play,
  Cpu,
  Network,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CORE_CAPABILITIES,
  PROJECT_HIGHLIGHTS,
} from '../data/nexusData.js';
import { CapabilityGlossIcon } from './NexusIcons.jsx';

export function CapabilityDetailModal({
  capability,
  onClose,
  onRequestConsultation,
  onOpenDashboardPage,
}) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (capability) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capability, onClose]);

  if (!capability) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capability-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nexus-cta-dark-card relative px-7 py-6 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white shadow-lg">
              <CapabilityGlossIcon type={capability.iconKey} className="h-11 w-11" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-indigo-300">
                {capability.tagline}
              </p>
              <h3 id="capability-modal-title" className="font-display text-2xl font-bold">
                {capability.title}
              </h3>
            </div>
          </div>
        </div>

        <div className="p-7">
          <p className="text-[15px] leading-relaxed text-slate-600">
            {capability.overview}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3">
            {capability.metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-2xl border border-indigo-100 bg-[#f5f7ff] px-4 py-3 text-center"
              >
                <div className="font-display text-lg font-bold text-[#4f46e5] tabular-nums">
                  {metric.value}
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-500">
                  {metric.label}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 space-y-2.5">
            {capability.highlights.map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6366f1]" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => {
                const title = capability.title;
                onClose();
                onRequestConsultation(title);
              }}
              className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Request Demo
            </button>
            <button
              type="button"
              onClick={() => {
                const target = capability.dashboardPage;
                onClose();
                onOpenDashboardPage(target);
              }}
              className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <span>Open in Live Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContactModal({ open, initialTopic = '', onClose }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [topic, setTopic] = useState(initialTopic || 'Unified Enterprise Management');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (initialTopic) setTopic(initialTopic);
  }, [initialTopic]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!name.trim() || !trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter your name and a valid work email address.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  const resetAndClose = () => {
    setSubmitted(false);
    setName('');
    setEmail('');
    setCompany('');
    setMessage('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
      onClick={resetAndClose}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nexus-cta-dark-card px-7 py-5 text-white">
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close contact dialog"
            className="absolute right-5 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <h3 id="contact-modal-title" className="font-display text-2xl font-bold">
            Get in Touch With NEXUS OPS
          </h3>
          <p className="mt-1 text-sm text-indigo-100/85">
            Schedule a live multi-agent AI walkthrough tailored to your enterprise.
          </p>
        </div>

        <div className="p-7">
          {submitted ? (
            <div className="py-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-100 text-[#4f46e5]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h4 className="mt-4 font-display text-xl font-bold text-[#091138]">
                Request Confirmed
              </h4>
              <p className="mt-2 text-sm text-slate-600">
                Thank you, <span className="font-semibold text-[#091138]">{name}</span>. Our
                solutions team will email{' '}
                <span className="font-semibold text-[#091138]">{email}</span> regarding{' '}
                <span className="font-semibold text-[#4f46e5]">{topic}</span> shortly.
              </p>
              <button
                type="button"
                onClick={resetAndClose}
                className="nexus-purple-btn mt-6 rounded-full px-7 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Back to Homepage
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@company.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Company
                  </label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Apex Global Ltd"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Area of Interest
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="Get in Touch with NEXUS OPS">Platform Walkthrough</option>
                    {CORE_CAPABILITIES.map((c) => (
                      <option key={c.id} value={c.title}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Operational Goals
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share which departments (inventory, finance, procurement, ERP) you want to connect..."
                  className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  <span>Send Message</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function WatchDemoModal({ open, onClose, onStartTrial }) {
  const [activeTab, setActiveTab] = useState('agents');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const demos = {
    agents: {
      title: '6 Specialized Department AI Agents',
      subtitle: 'Coordinating Inventory, Finance, Procurement, Sales, Logistics & Support in real time.',
      steps: [
        { name: 'Inventory Agent Detects Low Stock', stat: 'SKU-402 < 14% buffer', icon: Cpu },
        { name: 'Procurement & Finance Negotiate PO', stat: 'Margin impact +2.1%', icon: Network },
        { name: 'Automated Approval & Dispatch', stat: '2.3 sec response', icon: CheckCircle2 },
      ],
    },
    simulator: {
      title: 'AI What-If Scenario Simulator',
      subtitle: 'Forecast demand spikes, supplier delays, and working capital shifts before executing.',
      steps: [
        { name: 'Load Live ERP & Order Graph', stat: '1,248 active orders', icon: Cpu },
        { name: 'Simulate +25% Q4 Surge', stat: '96.7% On-Time SLA', icon: Sparkles },
        { name: 'Publish Winning Playbook', stat: '1-click rollout', icon: CheckCircle2 },
      ],
    },
    debate: {
      title: 'Agent Debate & Evidence System',
      subtitle: 'Agents weigh competing strategies with cited data before recommending action.',
      steps: [
        { name: 'Compare 3 Supplier Routes', stat: 'Cost vs. lead time', icon: Network },
        { name: 'Risk & Compliance Verification', stat: 'Zero policy conflict', icon: ShieldCheck },
        { name: 'Evidence-Backed Decision Card', stat: '100% auditable', icon: CheckCircle2 },
      ],
    },
  };

  const current = demos[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl overflow-hidden rounded-3xl border border-indigo-400/30 bg-[#070e36] text-white shadow-[0_32px_90px_rgba(4,8,30,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-[#7c3aed] to-[#2563eb]">
              <Play className="ml-0.5 h-3.5 w-3.5 fill-white text-white" />
            </div>
            <h3 id="demo-modal-title" className="font-display text-lg font-bold">
              NEXUS OPS Multi-Agent Platform Demo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'agents', label: 'Multi-Agent Collab' },
              { id: 'simulator', label: 'AI What-If Simulator' },
              { id: 'debate', label: 'Agent Debate System' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-[#7c3aed] to-[#2563eb] text-white shadow-md'
                    : 'border border-white/15 bg-white/5 text-indigo-100/80 hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-2xl border border-indigo-400/20 bg-[#0d1852]/80 p-6">
            <h4 className="font-display text-xl font-bold text-white">{current.title}</h4>
            <p className="mt-1 text-sm text-indigo-200/80">{current.subtitle}</p>

            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {current.steps.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.name}
                    className="rounded-2xl border border-indigo-300/25 bg-white/[0.05] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-300 tabular-nums">
                        0{idx + 1}
                      </span>
                      <Icon className="h-5 w-5 text-indigo-300" />
                    </div>
                    <div className="mt-3 text-sm font-semibold text-white">{step.name}</div>
                    <div className="mt-1.5 text-xs font-medium text-sky-300 tabular-nums">
                      {step.stat}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-indigo-200/75">
              See NEXUS OPS running live on your enterprise data.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTrial();
              }}
              className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <span>Book Live Demo</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const QUICK_MODULES = [
  { page: 'overview', title: 'Live Dashboard Overview', subtitle: 'KPIs, Live Operations Map & AI What-If Simulator' },
  { page: 'orders', title: 'Orders & BOM Planner', subtitle: 'Choose from 5 product types & place customer orders' },
  { page: 'inventory', title: 'Inventory Management', subtitle: 'Stock levels, reserved units & shortage alerts' },
  { page: 'procurement', title: 'Procurement & Vendors', subtitle: 'Supplier comparison & purchase orders' },
  { page: 'transport', title: 'Transport & Fleet', subtitle: 'Vehicle sizing, freight cost & delay simulator' },
  { page: 'finance', title: 'Finance & Invoice Audit', subtitle: 'Duplicate, overcharge & overdue invoice detection' },
  { page: 'operations', title: 'Operations Control', subtitle: '7-stage manufacturing & dispatch tracker' },
  { page: 'approvals', title: 'Human Approval Queue', subtitle: 'Approve, reject or swap vendors on high-risk POs' },
];

export function SearchModal({ open, onClose, onSelectCapability, onOpenDashboardPage }) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const normalized = query.trim().toLowerCase();
  const matchedModules = QUICK_MODULES.filter(
    (m) =>
      !normalized ||
      m.title.toLowerCase().includes(normalized) ||
      m.subtitle.toLowerCase().includes(normalized) ||
      m.page.toLowerCase().includes(normalized)
  );
  const matchedCaps = CORE_CAPABILITIES.filter(
    (c) =>
      !normalized ||
      c.title.toLowerCase().includes(normalized) ||
      c.description.toLowerCase().includes(normalized) ||
      c.tagline.toLowerCase().includes(normalized)
  );
  const matchedHighlights = PROJECT_HIGHLIGHTS.filter(
    (h) =>
      !normalized ||
      h.title.toLowerCase().includes(normalized) ||
      h.summary.toLowerCase().includes(normalized)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#060b28]/70 px-4 pt-24 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Search NEXUS OPS"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-indigo-200 bg-white text-[#091138] shadow-[0_30px_80px_rgba(15,23,82,0.4)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-indigo-100 px-5 py-4">
          <Search className="h-5 w-5 text-[#6366f1]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Orders, Inventory, Procurement, Transport, Finance, AI agents..."
            className="w-full bg-transparent text-sm text-[#091138] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-4">
          {matchedModules.length === 0 && matchedCaps.length === 0 && matchedHighlights.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No matching pages or capabilities found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="space-y-1.5">
              {matchedModules.map((m) => (
                <button
                  key={m.page}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDashboardPage(m.page);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left transition-colors hover:bg-indigo-50 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#091138]">{m.title}</div>
                    <div className="text-xs text-slate-500">{m.subtitle}</div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4f46e5]">
                    Open <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
              {matchedCaps.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectCapability(c.id);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition-colors hover:bg-indigo-50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50/70">
                      <CapabilityGlossIcon type={c.iconKey} className="h-7 w-7" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#091138]">{c.title}</div>
                      <div className="text-xs text-slate-500">{c.description}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#6366f1]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
