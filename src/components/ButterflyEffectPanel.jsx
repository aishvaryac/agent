import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Factory,
  Flame,
  GitBranch,
  IndianRupee,
  Play,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { authFetch } from '../utils/api.js';

const SCENARIOS = [
  {
    id: 'supplier_delay',
    label: 'Supplier Lead-Time Delay',
    unit: 'Days Delay',
    min: 1,
    max: 30,
    defaultMag: 10,
    desc: 'Simulates supplier transit/production slip propagating through BOM, production lines, and customer SLAs.',
  },
  {
    id: 'material_shortage',
    label: 'Raw Material Stock Shock',
    unit: '% Stock Loss',
    min: 5,
    max: 90,
    defaultMag: 35,
    desc: 'Reduces available warehouse stock and traces safety-buffer breaches, backup quotes, and order holds.',
  },
  {
    id: 'demand_surge',
    label: 'Customer Demand Surge',
    unit: '% Volume Spike',
    min: 10,
    max: 150,
    defaultMag: 45,
    desc: 'Stress-tests BOM material availability and 2-line finite factory capacity against sudden demand spikes.',
  },
  {
    id: 'corridor_disruption',
    label: 'Transport Corridor Disruption',
    unit: 'Days Transit Slip',
    min: 1,
    max: 20,
    defaultMag: 7,
    desc: 'Models regional highway/fleet disruption + fuel surcharge rippling into freight cost and factory arrival.',
  },
  {
    id: 'price_spike',
    label: 'Vendor Price Inflation',
    unit: '% Price Increase',
    min: 5,
    max: 80,
    defaultMag: 25,
    desc: 'Computes margin compression, PO cost overrun, and Finance approval escalation thresholds.',
  },
  {
    id: 'line_outage',
    label: 'Factory Line Outage',
    unit: 'Days Downtime',
    min: 1,
    max: 15,
    defaultMag: 5,
    desc: 'Simulates production floor capacity drop and cascading Earliest-Due-Date (EDD) queue delays.',
  },
];

function formatINR(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export const ButterflyEffectPanel = ({
  state,
  onStateUpdate,
  onLaunchNegotiation,
  pushToast,
}) => {
  const [scenarioType, setScenarioType] = useState('supplier_delay');
  const [magnitude, setMagnitude] = useState(10);
  const [secondaryPct, setSecondaryPct] = useState(15);
  const [targetId, setTargetId] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const activeScenario = SCENARIOS.find((s) => s.id === scenarioType) || SCENARIOS[0];

  const targetOptions = () => {
    if (!state) return [];
    if (scenarioType === 'material_shortage' || scenarioType === 'price_spike') {
      return (state.inventory || []).map((m) => ({ value: m.code, label: `${m.code} — ${m.name}` }));
    }
    if (scenarioType === 'demand_surge') {
      return (state.products || []).map((p) => ({ value: p.id, label: `${p.id} — ${p.name}` }));
    }
    if (scenarioType === 'supplier_delay' || scenarioType === 'corridor_disruption') {
      return (state.vendors || []).map((v) => ({ value: v.id, label: `${v.id} — ${v.name} (${v.city})` }));
    }
    return [];
  };

  const runSimulation = async (overrideParams = null) => {
    setLoading(true);
    const payload = overrideParams || {
      scenario_type: scenarioType,
      magnitude,
      secondary_shock_pct: secondaryPct,
      target_id: targetId || null,
    };
    try {
      const res = await authFetch('/api/ai/butterfly-effect', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast?.(data.error || 'Butterfly Effect simulation failed.', 'error');
        return;
      }
      setResult(data.butterfly);
      if (data.state && onStateUpdate) onStateUpdate(data.state);
      pushToast?.(
        `Butterfly Effect (${data.butterfly.scenario_id}): ${data.butterfly.impact_summary.risk_tier} risk across ${data.butterfly.impact_summary.affected_orders_count} order(s).`,
        data.butterfly.impact_summary.risk_tier === 'LOW' ? 'success' : 'info'
      );
    } catch {
      pushToast?.('Network error running Butterfly Effect AI.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const sevStyle = (sev) => {
    const s = String(sev || '').toLowerCase();
    if (s === 'high' || s === 'critical') return 'border-rose-300 bg-rose-50/90 text-rose-800';
    if (s === 'medium') return 'border-amber-300 bg-amber-50/90 text-amber-800';
    return 'border-emerald-300 bg-emerald-50/90 text-emerald-800';
  };

  const nodeIcon = (id) => {
    if (id === 'trigger') return Zap;
    if (id === 'inventory') return Boxes;
    if (id === 'procurement') return ShoppingCart;
    if (id === 'transport') return Truck;
    if (id === 'operations') return Factory;
    if (id === 'finance') return IndianRupee;
    return ShieldAlert;
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="nexus-glass-card rounded-[26px] overflow-hidden">
        <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md">
              <GitBranch className="h-6 w-6 text-sky-200" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold">
                  Enterprise Butterfly Effect AI
                </h1>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px] font-bold">
                  4-Tier Cascade Engine
                </span>
              </div>
              <p className="text-xs sm:text-sm text-indigo-100/90 mt-0.5">
                Inject any supply, demand, fleet, or factory shock and trace deterministic multi-order ripple effects across all 6 enterprise agents.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Steel Shock 40%', type: 'material_shortage', mag: 40, sec: 10, tgt: 'MAT-STEEL' },
              { label: 'Supplier +10d', type: 'supplier_delay', mag: 10, sec: 20, tgt: '' },
              { label: 'Demand +50%', type: 'demand_surge', mag: 50, sec: 15, tgt: '' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={loading}
                onClick={() => {
                  setScenarioType(preset.type);
                  setMagnitude(preset.mag);
                  setSecondaryPct(preset.sec);
                  setTargetId(preset.tgt);
                  void runSimulation({
                    scenario_type: preset.type,
                    magnitude: preset.mag,
                    secondary_shock_pct: preset.sec,
                    target_id: preset.tgt || null,
                  });
                }}
                className="rounded-full border border-white/30 bg-white/15 hover:bg-white/25 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Trigger Builder */}
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-4">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Butterfly Trigger Scenario
            </label>
            <select
              value={scenarioType}
              onChange={(e) => {
                const next = SCENARIOS.find((s) => s.id === e.target.value);
                setScenarioType(e.target.value);
                setTargetId('');
                if (next) setMagnitude(next.defaultMag);
              }}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-xs font-bold text-[#091138] focus:border-[#6366f1] focus:outline-none"
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">{activeScenario.desc}</p>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-[#36416c] mb-1.5">
              Target Scope (Optional)
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#091138] focus:border-[#6366f1] focus:outline-none"
            >
              <option value="">Enterprise-Wide (All Active)</option>
              {targetOptions().map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Narrow ripple origin or stress-test entire network.
            </p>
          </div>

          <div className="lg:col-span-3 space-y-2.5">
            <div>
              <div className="flex justify-between text-xs font-bold text-[#091138] mb-1">
                <span>{activeScenario.unit}</span>
                <span className="font-mono text-[#6d28d9]">{magnitude}</span>
              </div>
              <input
                type="range"
                min={activeScenario.min}
                max={activeScenario.max}
                value={magnitude}
                onChange={(e) => setMagnitude(Number(e.target.value))}
                className="w-full accent-[#6d28d9]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold text-[#091138] mb-1">
                <span>Secondary Spillover Shock</span>
                <span className="font-mono text-[#2563eb]">{secondaryPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={secondaryPct}
                onChange={(e) => setSecondaryPct(Number(e.target.value))}
                className="w-full accent-[#2563eb]"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runSimulation()}
              className="nexus-purple-btn w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-55"
            >
              <Play className="h-4 w-4" />
              <span>{loading ? 'Propagating...' : 'Run Ripple AI'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty prompt before first run */}
      {!result ? (
        <div className="nexus-glass-card rounded-[26px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-[#5b46f6]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="mt-3 font-display text-lg font-extrabold text-[#091138]">
            Ready to Simulate Cascading Enterprise Ripples
          </h2>
          <p className="mt-1.5 max-w-xl mx-auto text-xs text-slate-600">
            Click <strong>Run Ripple AI</strong> or choose a quick shock preset above to compute live Tier 1–4 impacts over SQLite orders, BOM reservations, vendor quotes, fleet capacity, and Finance guardrails.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              {
                label: 'Cascade Risk Tier',
                value: result.impact_summary.risk_tier,
                sub: `${result.impact_summary.delay_impact_pct}% delay index`,
                tone:
                  result.impact_summary.risk_tier === 'LOW'
                    ? 'text-emerald-600'
                    : 'text-rose-600',
              },
              {
                label: 'Revenue at Risk',
                value: formatINR(result.impact_summary.revenue_at_risk_rs),
                sub: `${result.impact_summary.sla_breach_count} SLA breach(es)`,
                tone: 'text-rose-600',
              },
              {
                label: 'Extra Mitigation Cost',
                value: formatINR(result.impact_summary.extra_cost_rs),
                sub: `PO + Express Freight`,
                tone: 'text-[#5b46f6]',
              },
              {
                label: 'Impacted Orders',
                value: result.impact_summary.affected_orders_count,
                sub: 'Active pipelines hit',
                tone: 'text-[#091138]',
              },
              {
                label: 'Material Breaches',
                value: result.impact_summary.affected_materials_count,
                sub: 'Below safety buffer',
                tone: 'text-amber-600',
              },
              {
                label: 'Budget Pressure',
                value: `+${result.impact_summary.budget_pressure_pct}%`,
                sub: 'Working capital delta',
                tone: 'text-indigo-700',
              },
            ].map((k) => (
              <div key={k.label} className="nexus-glass-card rounded-2xl p-4">
                <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
                <div className={`mt-1 font-display text-xl font-extrabold tabular-nums ${k.tone}`}>
                  {k.value}
                </div>
                <div className="mt-0.5 text-[10.5px] font-medium text-slate-500">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Visual Butterfly Ripple Map + AI Narrative */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 nexus-glass-card rounded-[26px] overflow-hidden">
              <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-5 py-3.5 text-white flex items-center justify-between">
                <span className="font-display text-sm font-bold flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-200" />
                  Visual Butterfly Ripple Propagation Graph
                </span>
                <span className="text-[11px] font-mono bg-white/15 px-2.5 py-0.5 rounded-full">
                  {result.scenario_id}
                </span>
              </div>

              <div className="p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {result.graph.nodes.map((node, idx) => {
                    const Icon = nodeIcon(node.id);
                    return (
                      <div
                        key={node.id}
                        className={`rounded-2xl border p-3.5 transition-all ${sevStyle(node.severity)}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-bold uppercase opacity-75">
                            Tier {node.tier} &middot; Node {idx + 1}
                          </span>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="mt-1.5 font-display text-sm font-extrabold text-[#091138]">
                          {node.label}
                        </div>
                        <div className="mt-0.5 text-[11.5px] font-semibold">{node.sub}</div>
                      </div>
                    );
                  })}
                </div>

                {/* 4 Cascade Tiers */}
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {result.cascade_tiers.map((t) => (
                    <div
                      key={t.tier}
                      className="rounded-2xl border border-indigo-100 bg-white/90 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10.5px] font-bold text-[#5b46f6]">
                          TIER {t.tier} &bull; {t.domain.toUpperCase()}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${sevStyle(
                            t.severity
                          )}`}
                        >
                          {t.severity}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-[#091138]">{t.title}</div>
                      <div className="text-[11px] font-mono text-indigo-700">{t.metrics}</div>
                      <p className="text-[11px] text-slate-600 leading-snug">{t.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* AI Narrative + Mitigation Countermeasures */}
            <div className="xl:col-span-4 flex flex-col gap-4">
              <div className="nexus-cta-dark-card rounded-[26px] p-5 text-white space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-sky-200">
                    Mode: {result.ai_narrative.mode}
                  </span>
                  <span className="text-[10.5px] text-indigo-200">Verified Telemetry</span>
                </div>
                <h3 className="font-display text-base font-extrabold">
                  Executive Ripple Synthesis
                </h3>
                <p className="text-xs leading-relaxed text-indigo-100/90">
                  {result.ai_narrative.text}
                </p>
                <div className="pt-1 text-[10.5px] text-indigo-200/80 border-t border-white/10">
                  Method: {result.analysis_methodology}
                </div>
              </div>

              <div className="nexus-glass-card rounded-[26px] p-5 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <h3 className="font-display text-sm font-extrabold text-[#091138] mb-2.5">
                    Ranked Countermeasures
                  </h3>
                  <div className="space-y-2.5">
                    {result.mitigation_actions.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-indigo-100 bg-white/90 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#5b46f6]">{m.owner_agent}</span>
                          <span className="text-[10.5px] font-bold text-emerald-700">
                            -{m.est_recovery_days}d recovery
                          </span>
                        </div>
                        <div className="font-semibold text-[#091138] leading-snug">{m.action}</div>
                        <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>Est. Cost: {formatINR(m.est_cost_rs)}</span>
                          {m.requires_human_approval && (
                            <span className="text-amber-700 font-bold">Approval Required</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {onLaunchNegotiation && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchNegotiation({
                        orderId: result.affected_orders?.[0]?.order_id || '',
                        materialCode: result.affected_materials?.[0]?.code || '',
                        preset: 'deadline_crisis',
                      })
                    }
                    className="nexus-purple-btn w-full inline-flex items-center justify-center gap-2 rounded-full py-2.5 px-4 text-xs font-bold text-white cursor-pointer"
                  >
                    <span>Send to Agent Negotiation Engine</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Affected Orders & Affected Materials Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="nexus-glass-card rounded-2xl p-5">
              <h3 className="font-display text-sm font-extrabold text-[#091138] mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-500" />
                Impacted Customer Orders ({result.affected_orders.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-indigo-100 text-[10.5px] uppercase text-slate-500">
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 pr-3">Slack Shift</th>
                      <th className="py-2 pr-3 text-right">Exposure</th>
                      <th className="py-2">Cascade Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-50">
                    {result.affected_orders.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          No active orders breached under this shock magnitude.
                        </td>
                      </tr>
                    ) : (
                      result.affected_orders.map((o) => (
                        <tr key={o.order_id} className="hover:bg-indigo-50/40">
                          <td className="py-2.5 pr-3">
                            <div className="font-mono font-bold text-[#5b46f6]">{o.order_id}</div>
                            <div className="text-[11px] text-slate-600">{o.product_name}</div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                            <span className="text-slate-500">{o.current_slack_days}d</span> &rarr;{' '}
                            <span
                              className={`font-bold ${
                                o.sla_breached ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {o.post_shock_slack_days}d
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#091138]">
                            {formatINR(o.revenue_exposure_rs)}
                          </td>
                          <td className="py-2.5 text-[11px] text-slate-600">{o.bottleneck_reason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="nexus-glass-card rounded-2xl p-5">
              <h3 className="font-display text-sm font-extrabold text-[#091138] mb-3 flex items-center gap-2">
                <Boxes className="h-4 w-4 text-[#5b46f6]" />
                Impacted Materials &amp; Backup Vendors ({result.affected_materials.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-indigo-100 text-[10.5px] uppercase text-slate-500">
                      <th className="py-2 pr-3">Material</th>
                      <th className="py-2 pr-3 text-right">Post-Shock</th>
                      <th className="py-2 pr-3">Backup Vendor</th>
                      <th className="py-2 text-right">Reorder Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-50">
                    {result.affected_materials.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          All raw material safety buffers hold under this scenario.
                        </td>
                      </tr>
                    ) : (
                      result.affected_materials.map((m) => (
                        <tr key={m.code} className="hover:bg-indigo-50/40">
                          <td className="py-2.5 pr-3">
                            <div className="font-mono font-bold text-[#5b46f6]">{m.code}</div>
                            <div className="text-[11px] text-slate-600">{m.name}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            <span className="font-bold text-rose-600">{m.post_shock_available}</span>{' '}
                            <span className="text-slate-400">/ {m.safety_stock}</span>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] font-semibold text-[#091138]">
                            {m.recommended_backup_vendor} ({m.backup_lead_days}d)
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-emerald-700">
                            {formatINR(m.est_reorder_cost_rs)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
