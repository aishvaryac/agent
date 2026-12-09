import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  GitMerge,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { authFetch } from '../utils/api.js';

const PRESETS = [
  { id: 'balanced', label: 'Balanced Enterprise', w: { cost: 40, speed: 30, reliability: 20, sustainability: 10 } },
  { id: 'deadline_crisis', label: 'Deadline Crisis', w: { cost: 15, speed: 55, reliability: 25, sustainability: 5 } },
  { id: 'cost_containment', label: 'Cost Containment', w: { cost: 60, speed: 15, reliability: 15, sustainability: 10 } },
  { id: 'zero_risk', label: 'Zero-Risk Compliance', w: { cost: 20, speed: 25, reliability: 45, sustainability: 10 } },
];

function formatINR(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export const NegotiationEnginePanel = ({
  state,
  initialSeed,
  onStateUpdate,
  onGoToApprovals,
  pushToast,
}) => {
  const [orderId, setOrderId] = useState(initialSeed?.orderId || '');
  const [materialCode, setMaterialCode] = useState(initialSeed?.materialCode || '');
  const [preset, setPreset] = useState(initialSeed?.preset || 'balanced');
  const [weights, setWeights] = useState({ cost: 40, speed: 30, reliability: 20, sustainability: 10 });
  const [budgetCap, setBudgetCap] = useState('');
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [activeNeg, setActiveNeg] = useState(null);

  useEffect(() => {
    if (initialSeed) {
      if (initialSeed.orderId !== undefined) setOrderId(initialSeed.orderId);
      if (initialSeed.materialCode !== undefined) setMaterialCode(initialSeed.materialCode);
      if (initialSeed.preset) {
        const found = PRESETS.find((p) => p.id === initialSeed.preset);
        setPreset(initialSeed.preset);
        if (found) setWeights(found.w);
      }
    }
  }, [initialSeed]);

  useEffect(() => {
    if (!activeNeg && state?.negotiations?.length > 0) {
      setActiveNeg(state.negotiations[0]);
    }
  }, [activeNeg, state]);

  const handlePresetChange = (id) => {
    setPreset(id);
    const found = PRESETS.find((p) => p.id === id);
    if (found) setWeights(found.w);
  };

  const handleRunNegotiation = async () => {
    setRunning(true);
    try {
      const res = await authFetch('/api/agents/negotiate', {
        method: 'POST',
        body: JSON.stringify({
          order_id: orderId || null,
          material_code: materialCode || null,
          policy_preset: preset,
          weights,
          budget_cap: budgetCap ? Number(budgetCap) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast?.(data.error || 'Agent negotiation failed.', 'error');
        return;
      }
      setActiveNeg(data.negotiation);
      if (data.state && onStateUpdate) onStateUpdate(data.state);
      pushToast?.(
        `Negotiation ${data.negotiation.id} converged: ${data.negotiation.consensus_package.strategy} (${data.negotiation.consensus_package.utility_score}/100).`,
        'success'
      );
    } catch {
      pushToast?.('Network error running Agent Negotiation Engine.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleRouteToApproval = async (negId) => {
    setApplying(true);
    try {
      const res = await authFetch(`/api/agents/negotiations/${encodeURIComponent(negId)}/apply`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast?.(data.error || 'Could not route negotiation to approval.', 'error');
        return;
      }
      setActiveNeg((prev) => (prev && prev.id === negId ? { ...prev, status: 'routed_to_approval' } : prev));
      if (data.state && onStateUpdate) onStateUpdate(data.state);
      pushToast?.(
        `Routed ${negId} to Human Approval ${data.result.approval_id} (no spend auto-committed).`,
        'success'
      );
    } catch {
      pushToast?.('Network error routing negotiation.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const stanceBadge = (stance) => {
    const s = String(stance || '').toUpperCase();
    if (s === 'CONSENSUS' || s === 'APPROVE' || s === 'ALIGN') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'COUNTER' || s === 'CONCEDE') return 'bg-violet-50 text-violet-700 border-violet-200';
    if (s === 'GUARDRAIL' || s === 'CONSTRAINT' || s === 'ESCALATE') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  };

  return (
    <div className="space-y-5">
      {/* Header + Configuration */}
      <div className="nexus-glass-card rounded-[26px] overflow-hidden">
        <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md">
              <Scale className="h-6 w-6 text-sky-200" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold">
                  Multi-Agent Negotiation Engine
                </h1>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px] font-bold">
                  4-Round Nash Consensus
                </span>
              </div>
              <p className="text-xs sm:text-sm text-indigo-100/90 mt-0.5">
                Inventory, Procurement, Transport, Finance &amp; Operations Agents exchange offers, counter-offers, and concessions before human governance sign-off.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunNegotiation()}
            className="rounded-full bg-white text-[#091138] hover:bg-indigo-50 px-5 py-2.5 text-xs font-extrabold shadow-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
          >
            <GitMerge className="h-4 w-4 text-[#5b46f6]" />
            <span>{running ? 'Agents Negotiating...' : 'Run Multi-Agent Negotiation'}</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Target Customer Order
            </label>
            <select
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-semibold text-[#091138]"
            >
              <option value="">Auto-Select Priority Order</option>
              {(state?.orders || [])
                .filter((o) => o.status !== 'completed' && o.status !== 'rejected')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} — {o.product_name} ({o.status})
                  </option>
                ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Material Focus (Optional)
            </label>
            <select
              value={materialCode}
              onChange={(e) => setMaterialCode(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-semibold text-[#091138]"
            >
              <option value="">Primary Bottleneck Material</option>
              {(state?.inventory || []).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Negotiation Policy Preset
            </label>
            <select
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-bold text-[#5b46f6]"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Optional Budget Cap (₹)
            </label>
            <input
              type="number"
              min={0}
              value={budgetCap}
              onChange={(e) => setBudgetCap(e.target.value)}
              placeholder="e.g. 75000 (no cap if blank)"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-mono text-[#091138]"
            />
          </div>

          {/* 4 Policy Weight Sliders */}
          <div className="lg:col-span-12 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-indigo-100">
            {[
              { key: 'cost', label: 'Cost Optimization', color: 'accent-emerald-600' },
              { key: 'speed', label: 'Speed & SLA Slack', color: 'accent-[#6d28d9]' },
              { key: 'reliability', label: 'Vendor Reliability', color: 'accent-[#2563eb]' },
              { key: 'sustainability', label: 'Route Distance / CO₂', color: 'accent-sky-600' },
            ].map((sl) => (
              <div key={sl.key}>
                <div className="flex justify-between text-[11.5px] font-bold text-[#091138] mb-1">
                  <span>{sl.label}</span>
                  <span className="font-mono text-[#5b46f6]">{weights[sl.key]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={weights[sl.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [sl.key]: Number(e.target.value) }))
                  }
                  className={`w-full ${sl.color}`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Negotiation Workspace */}
      {!activeNeg ? (
        <div className="nexus-glass-card rounded-[26px] p-8 text-center">
          <Bot className="mx-auto h-10 w-10 text-[#5b46f6]" />
          <h2 className="mt-2 font-display text-lg font-extrabold text-[#091138]">
            Launch a Multi-Agent Negotiation Session
          </h2>
          <p className="mt-1 text-xs text-slate-600 max-w-lg mx-auto">
            Select an order or bottleneck material and click <strong>Run Multi-Agent Negotiation</strong> to watch the 5 specialist agents debate vendor quotes, split-sourcing, fleet sizing, and Finance risk guardrails.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left 7 Cols: 4-Round Negotiation Transcript + Agent Stances */}
          <div className="xl:col-span-7 space-y-5">
            {/* Agent Stances */}
            <div className="nexus-glass-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-sm font-extrabold text-[#091138]">
                  Agent Convergence Scorecard ({activeNeg.id})
                </h2>
                <span className="font-mono text-xs font-bold text-[#5b46f6]">
                  {activeNeg.material_code} &bull; {activeNeg.qty} units
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {activeNeg.agent_stances.map((st) => (
                  <div
                    key={st.agent}
                    className="rounded-xl border border-indigo-100 bg-white/90 p-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-[11px] font-extrabold text-[#091138] truncate">
                        {st.agent.replace(' Agent', '')}
                      </div>
                      <span
                        className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${stanceBadge(
                          st.vote
                        )}`}
                      >
                        {st.vote}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-[10px] font-mono text-slate-500">
                        Utility: <strong className="text-[#5b46f6]">{st.utility}/100</strong>
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-600 leading-snug">
                        {st.note}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4-Round Transcript */}
            <div className="nexus-glass-card rounded-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-5 py-3.5 text-white flex items-center justify-between">
                <span className="font-display text-sm font-bold">
                  4-Round Negotiation Transcript
                </span>
                <span className="text-[11px] text-indigo-100">
                  Policy: {activeNeg.policy_preset.replace('_', ' ')}
                </span>
              </div>
              <div className="p-5 space-y-4">
                {activeNeg.rounds.map((r) => (
                  <div
                    key={r.round}
                    className="rounded-2xl border border-indigo-100 bg-white/85 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-extrabold text-[#091138]">
                        Round {r.round}: {r.phase}
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-500">
                        {r.exchanges.length} message(s)
                      </span>
                    </div>
                    <div className="space-y-2">
                      {r.exchanges.map((ex, i) => (
                        <div
                          key={`${r.round}-${i}`}
                          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-indigo-50 bg-[#f7f8ff] px-3 py-2 text-xs"
                        >
                          <div className="space-y-0.5 flex-1 min-w-[200px]">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#091138]">{ex.agent}</span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${stanceBadge(
                                  ex.stance
                                )}`}
                              >
                                {ex.stance}
                              </span>
                            </div>
                            <p className="text-slate-700 leading-snug">{ex.offer}</p>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-[#5b46f6] shrink-0">
                            U={ex.utility}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Consensus Package + Alternatives + History */}
          <div className="xl:col-span-5 space-y-5">
            <div className="nexus-cta-dark-card rounded-[26px] p-6 text-white space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-sky-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Consensus Outcome
                </span>
                <span className="font-mono text-sm font-extrabold text-emerald-300">
                  Score {activeNeg.consensus_package.utility_score}/100
                </span>
              </div>

              <div>
                <div className="font-display text-lg font-extrabold leading-snug">
                  {activeNeg.consensus_package.strategy}
                </div>
                <div className="mt-1 text-xs text-indigo-200">
                  {activeNeg.consensus_package.vehicle_type} &bull; {activeNeg.consensus_package.carrier} &bull; Lead {activeNeg.consensus_package.lead_days}d
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[10px] text-indigo-200">Total Cost</div>
                  <div className="font-mono text-sm font-extrabold">
                    {formatINR(activeNeg.consensus_package.total_cost)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[10px] text-indigo-200">Savings</div>
                  <div className="font-mono text-sm font-extrabold text-emerald-300">
                    {formatINR(activeNeg.savings_rs)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[10px] text-indigo-200">SLA Slack</div>
                  <div className="font-mono text-sm font-extrabold">
                    {activeNeg.consensus_package.projected_slack_days >= 0
                      ? `+${activeNeg.consensus_package.projected_slack_days}d`
                      : `${activeNeg.consensus_package.projected_slack_days}d`}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white/10 p-3 text-xs space-y-1.5">
                <div className="font-bold text-sky-200 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  AI &amp; Rule Governance ({activeNeg.governance.ai_summary.mode})
                </div>
                <p className="text-[11.5px] text-indigo-100 leading-relaxed">
                  {activeNeg.governance.ai_summary.text}
                </p>
                <div className="text-[10.5px] text-indigo-200/80">
                  Rule Guardrail: {activeNeg.governance.rule_guardrails[0]}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {activeNeg.status === 'routed_to_approval' ? (
                  <button
                    type="button"
                    onClick={onGoToApprovals}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 py-2.5 px-4 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Routed! Open Human Approval Center &rarr;</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => void handleRouteToApproval(activeNeg.id)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#091138] hover:bg-indigo-50 py-2.5 px-4 text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-55"
                  >
                    <Send className="h-3.5 w-3.5 text-[#5b46f6]" />
                    <span>
                      {applying
                        ? 'Submitting to Approval Queue...'
                        : 'Submit Negotiated Plan for Human Approval'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Candidate Bids Compared */}
            <div className="nexus-glass-card rounded-2xl p-5">
              <h3 className="font-display text-sm font-extrabold text-[#091138] mb-3">
                Rejected / Alternative Offers
              </h3>
              <div className="space-y-2">
                {(activeNeg.alternatives || []).map((alt, idx) => (
                  <div
                    key={`${alt.vendor_id}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white/90 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#091138] truncate">{alt.strategy}</div>
                      <div className="text-[11px] text-slate-500">
                        {alt.lead_days}d lead &bull; {alt.reliability_pct}% rel &bull; Freight{' '}
                        {formatINR(alt.freight_cost)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-[#091138]">
                        {formatINR(alt.total_cost)}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#5b46f6]">
                        Score {alt.utility_score}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Persisted History */}
            {state?.negotiations?.length > 0 && (
              <div className="nexus-glass-card rounded-2xl p-5">
                <h3 className="font-display text-sm font-extrabold text-[#091138] mb-2.5 flex items-center gap-1.5">
                  <ClipboardCheck className="h-4 w-4 text-[#5b46f6]" />
                  Recent Negotiation Sessions ({state.negotiations.length})
                </h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {state.negotiations.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setActiveNeg(n)}
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                        activeNeg.id === n.id
                          ? 'border-[#6366f1] bg-indigo-50/90'
                          : 'border-indigo-100 bg-white/85 hover:bg-indigo-50/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#5b46f6] mr-2">{n.id}</span>
                        <span className="font-semibold text-[#091138] truncate">
                          {n.consensus_package?.vendor_name}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {n.consensus_package?.utility_score}/100
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
