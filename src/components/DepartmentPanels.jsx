import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  CreditCard,
  Factory,
  IndianRupee,
  Leaf,
  PackageCheck,
  Plus,
  Route,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Truck,
} from 'lucide-react';
import { CircularGauge, DonutRingChart, MiniSparkline } from './ControlTowerCharts.jsx';
import { authFetch } from '../utils/api.js';

const SHIPMENT_STATUSES = [
  'Planned',
  'Dispatched',
  'In Transit',
  'Delayed',
  'Arrived',
  'Cancelled',
];

function formatINR(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export const InventoryDashboard = ({
  state,
  statusBadgeClass,
  redirectToAgent,
  onNavigateTab,
  onRefreshState,
  onPrefillProcurement,
  pushToast,
}) => {
  const [inventorySearch, setInventorySearch] = useState('');
  const [adjMaterial, setAdjMaterial] = useState('MAT-STEEL');
  const [adjDelta, setAdjDelta] = useState('25');
  const [adjReason, setAdjReason] = useState('Cycle count replenishment');
  const [newMat, setNewMat] = useState({
    code: '',
    name: '',
    unit: 'pcs',
    on_hand: '50',
    safety_stock: '20',
    unit_cost: '450',
    unit_weight_kg: '1.2',
  });
  const [busy, setBusy] = useState(null);

  const totalStockUnits = state.inventory.reduce((acc, m) => acc + m.on_hand, 0);
  const totalAvailableUnits = state.inventory.reduce((acc, m) => acc + m.available, 0);
  const totalStockValue = state.inventory.reduce((acc, m) => acc + m.on_hand * m.unit_cost, 0);
  const inStockCount = state.inventory.filter((m) => m.stock_status === 'In Stock').length;
  const lowStockCount = state.inventory.filter(
    (m) => m.stock_status === 'Low Stock' || m.stock_status === 'Below Safety Level'
  ).length;
  const outOfStockCount = state.inventory.filter((m) => m.stock_status === 'Out of Stock').length;
  const warehouseHealthPct =
    state.inventory.length > 0 ? Math.round((inStockCount / state.inventory.length) * 100) : 100;

  const filteredInventory = state.inventory.filter((m) => {
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.code.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.stock_status.toLowerCase().includes(q)
    );
  });

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    setBusy('adj');
    try {
      const res = await authFetch('/api/departments/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          material_code: adjMaterial,
          delta_qty: Number(adjDelta),
          reason: adjReason,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Stock adjustment failed', 'error');
        return;
      }
      pushToast(`Adjusted ${data.material_code} -> ${data.on_hand} units (logged in stock history).`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleAddMaterial = async (e) => {
    e.preventDefault();
    setBusy('add_mat');
    try {
      const res = await authFetch('/api/departments/inventory/add', {
        method: 'POST',
        body: JSON.stringify({
          code: newMat.code,
          name: newMat.name,
          unit: newMat.unit,
          on_hand: Number(newMat.on_hand),
          safety_stock: Number(newMat.safety_stock),
          unit_cost: Number(newMat.unit_cost),
          unit_weight_kg: Number(newMat.unit_weight_kg),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Failed to add material', 'error');
        return;
      }
      setNewMat({ code: '', name: '', unit: 'pcs', on_hand: '50', safety_stock: '20', unit_cost: '450', unit_weight_kg: '1.2' });
      pushToast(`Material ${data.material_code} added to warehouse catalog.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const latestOrd = state.orders?.[0];

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="relative overflow-hidden rounded-[26px] border border-white/90 bg-gradient-to-r from-[#eef2ff] via-[#e4e8ff] to-[#c7d2fe] p-5 sm:p-6 shadow-[0_14px_38px_rgba(79,70,229,0.12)]">
        <img
          src="/assets/hero-hq-scene.png"
          alt="Warehouse logistics"
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-full sm:w-[68%] object-cover object-center opacity-50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#eef2ff] via-[#eef2ff]/92 to-[#312e81]/30"
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#2563eb] text-white shadow-lg">
              <Boxes className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#091138]">
                Inventory Agent Intelligence
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#36416c]">
                BOM reservation locks, EWMA burn-rate forecasting, safety-buffer monitoring &amp; warehouse movements.
              </p>
            </div>
          </div>
          <div className="nexus-cta-dark-card rounded-2xl px-5 py-3 text-white border border-indigo-300/30">
            <div className="font-display text-sm font-bold italic">
              Smart Stock.
              <br />
              Zero Blind Spots.
            </div>
          </div>
        </div>
      </div>

      {/* 4 Sparkline KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">On-Hand / Available</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] tabular-nums">
              {totalStockUnits.toLocaleString('en-IN')}{' '}
              <span className="text-sm font-bold text-[#5b46f6]">/ {totalAvailableUnits}</span>
            </div>
            <div className="text-[11px] font-bold text-emerald-600">{state.inventory.length} Active SKUs</div>
          </div>
          <MiniSparkline color="#4f46e5" points={[420, 480, 460, 510, 540, 560, totalStockUnits]} />
        </div>
        <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Shortage &amp; Safety Alerts</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-rose-600 tabular-nums">
              {lowStockCount + outOfStockCount}
            </div>
            <div className="text-[11px] font-bold text-rose-600">Auto-routed to Procurement</div>
          </div>
          <MiniSparkline color="#e11d48" points={[1, 2, 1, 3, 2, 3, Math.max(lowStockCount + outOfStockCount, 1)]} />
        </div>
        <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Warehouse Valuation</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] tabular-nums">
              {formatINR(totalStockValue)}
            </div>
            <div className="text-[11px] font-bold text-emerald-600">Live SQLite balance</div>
          </div>
          <MiniSparkline color="#10b981" points={[40, 45, 44, 52, 58, 61, 66]} />
        </div>
        <div className="nexus-glass-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Warehouse Health</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#091138]">
              {warehouseHealthPct}%
            </div>
            <div className="text-[11px] font-bold text-indigo-600">Coimbatore Hub &bull; 8 Bins</div>
          </div>
          <MiniSparkline color="#7c3aed" points={[88, 90, 92, 91, 94, 95, warehouseHealthPct]} />
        </div>
      </div>

      {/* 6-Agent Verification Strip */}
      {latestOrd && (() => {
        const orderLogs = (state.agent_log || []).filter((l) => l.order_id === latestOrd.id);
        const verifyAgents = [
          { step: 1, name: 'Inventory Agent', tab: 'inventory' },
          { step: 2, name: 'Procurement Agent', tab: 'procurement' },
          { step: 3, name: 'Transport Agent', tab: 'transport' },
          { step: 4, name: 'Finance Agent', tab: 'finance' },
          { step: 5, name: 'Operations Agent', tab: 'operations' },
          { step: 6, name: 'Orchestrator Agent', tab: 'approvals' },
        ];
        const isAwaitingApproval = latestOrd.status === 'pending_approval';
        return (
          <div className="nexus-glass-card rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#091138]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Order {latestOrd.id} ({latestOrd.product_name} &times; {latestOrd.qty}) &mdash; Cross-Agent Material Dependency Check
                </span>
              </div>
              <span className="text-[11px] font-semibold text-indigo-600">
                Click any agent to inspect decision
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
              {verifyAgents.map((va) => {
                const matched =
                  orderLogs.find((l) => l.agent_name === va.name) ||
                  (state.agent_log || []).find((l) => l.agent_name === va.name);
                const gated =
                  isAwaitingApproval &&
                  (va.name === 'Transport Agent' || va.name === 'Operations Agent' || va.name === 'Orchestrator Agent');
                return (
                  <button
                    key={va.name}
                    type="button"
                    onClick={() => redirectToAgent(va.tab, va.name, matched)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      gated
                        ? 'border-amber-200 bg-amber-50/70 hover:bg-indigo-50'
                        : 'border-emerald-200/90 bg-emerald-50/70 hover:bg-indigo-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[#091138] truncate">
                        {va.step}. {va.name.replace(' Agent', '')}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white ${
                          gated ? 'bg-amber-600' : 'bg-emerald-600'
                        }`}
                      >
                        {gated ? 'Pending' : 'Verified'}
                      </span>
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-600 truncate">
                      {matched ? matched.message : 'Synchronized'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Donut + Predictive Stockout & Burn Rate Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 nexus-glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-bold text-[#091138] mb-4">
            Inventory Health Breakdown
          </h2>
          <DonutRingChart
            centerValue={state.inventory.length}
            centerLabel="Materials"
            segments={[
              { label: 'In Stock', value: inStockCount, color: '#10b981' },
              { label: 'Low / Below Safety', value: lowStockCount, color: '#f59e0b' },
              { label: 'Out of Stock', value: outOfStockCount, color: '#ef4444' },
            ]}
          />
        </div>

        <div className="lg:col-span-7 nexus-glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#7c3aed]" />
                AI Burn-Rate &amp; Predicted Stockout Forecast (14-Day EWMA)
              </h2>
              <p className="text-[11px] text-slate-500">
                Statistical forecasting estimates Days-of-Supply &amp; recommends reorder quantities.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto max-h-52 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-indigo-100 text-[10.5px] uppercase text-slate-500">
                  <th className="py-2 pr-2">Material</th>
                  <th className="py-2 pr-2 text-right">Burn/Day</th>
                  <th className="py-2 pr-2 text-right">Days Supply</th>
                  <th className="py-2 pr-2 text-right">Reorder Rec</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-50">
                {(state.inventory_forecast || []).map((f) => (
                  <tr key={f.material_code} className="hover:bg-indigo-50/40">
                    <td className="py-2 pr-2">
                      <span className="font-mono font-bold text-[#5b46f6] mr-1.5">
                        {f.material_code}
                      </span>
                      <span className="text-[#091138] font-medium">{f.material_name}</span>
                    </td>
                    <td className="py-2 pr-2 text-right font-mono">{f.burn_rate_per_day}</td>
                    <td
                      className={`py-2 pr-2 text-right font-mono font-bold ${
                        f.stockout_risk ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {f.days_of_supply}d
                    </td>
                    <td className="py-2 pr-2 text-right font-mono font-bold text-[#091138]">
                      {f.recommended_reorder_qty > 0 ? `+${f.recommended_reorder_qty}` : '—'}
                    </td>
                    <td className="py-2">
                      {f.stockout_risk ? (
                        <button
                          type="button"
                          onClick={() => {
                            onPrefillProcurement?.(f.material_code, f.recommended_reorder_qty || 30);
                            onNavigateTab('procurement');
                          }}
                          className="rounded-lg bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          Send to Procurement &rarr;
                        </button>
                      ) : (
                        <span className="text-[10.5px] font-semibold text-emerald-700">Healthy</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Full Raw Materials Matrix */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#091138]">
              Raw Materials &amp; BOM Availability Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Available = On Hand &minus; Reserved (unique order_reservations prevent double allocation)
            </p>
          </div>
          <input
            type="text"
            value={inventorySearch}
            onChange={(e) => setInventorySearch(e.target.value)}
            placeholder="Filter materials..."
            className="rounded-full border border-indigo-200 bg-white px-4 py-1.5 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-3">Code</th>
                <th className="py-2.5 pr-3">Material</th>
                <th className="py-2.5 pr-3 text-right">On Hand</th>
                <th className="py-2.5 pr-3 text-right">Reserved</th>
                <th className="py-2.5 pr-3 text-right">Available</th>
                <th className="py-2.5 pr-3 text-right">Safety Stock</th>
                <th className="py-2.5 pr-3 text-right">Required</th>
                <th className="py-2.5 pr-3 text-right">Shortage</th>
                <th className="py-2.5 pr-3 text-right">Unit Cost</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-50">
              {filteredInventory.map((m) => (
                <tr key={m.code} className="hover:bg-indigo-50/40">
                  <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6]">{m.code}</td>
                  <td className="py-3 pr-3 font-semibold text-[#091138]">
                    {m.name} <span className="text-[11px] font-normal text-slate-400">({m.unit})</span>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono">{m.on_hand}</td>
                  <td className="py-3 pr-3 text-right font-mono text-amber-700">{m.reserved}</td>
                  <td className="py-3 pr-3 text-right font-mono font-bold text-[#091138]">{m.available}</td>
                  <td className="py-3 pr-3 text-right font-mono text-slate-500">{m.safety_stock}</td>
                  <td className="py-3 pr-3 text-right font-mono text-indigo-700">{m.required_qty}</td>
                  <td className="py-3 pr-3 text-right font-mono font-bold text-rose-600">
                    {m.shortage_qty > 0 ? m.shortage_qty : '0'}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono">{formatINR(m.unit_cost)}</td>
                  <td className="py-3">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                        m.stock_status
                      )}`}
                    >
                      {m.stock_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock + Add New SKU Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Receive / Adjust Material Stock (Audited in SQLite + MongoDB)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Positive values record material receipts; negative values record cycle-count write-offs.
          </p>
          <form onSubmit={handleAdjustStock} className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
              <select
                value={adjMaterial}
                onChange={(e) => setAdjMaterial(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
              >
                {state.inventory.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} &ndash; {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Delta Qty (+ / -)</label>
              <input
                type="number"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-[#091138]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Audit Reason</label>
              <input
                type="text"
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'adj'}
              className="nexus-purple-btn rounded-xl py-2.5 px-4 text-xs font-bold text-white cursor-pointer"
            >
              {busy === 'adj' ? 'Saving...' : 'Update Stock'}
            </button>
          </form>
        </div>

        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Add New Raw Material SKU
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Register a new industrial material directly in the SQLite warehouse catalog.
          </p>
          <form onSubmit={handleAddMaterial} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Code *</label>
              <input
                type="text"
                required
                placeholder="MAT-SEAL"
                value={newMat.code}
                onChange={(e) => setNewMat({ ...newMat, code: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Material Name *</label>
              <input
                type="text"
                required
                placeholder="Ceramic Shaft Seal"
                value={newMat.name}
                onChange={(e) => setNewMat({ ...newMat, name: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Unit</label>
              <input
                type="text"
                value={newMat.unit}
                onChange={(e) => setNewMat({ ...newMat, unit: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Initial Qty</label>
              <input
                type="number"
                min={0}
                value={newMat.on_hand}
                onChange={(e) => setNewMat({ ...newMat, on_hand: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Safety</label>
              <input
                type="number"
                min={0}
                value={newMat.safety_stock}
                onChange={(e) => setNewMat({ ...newMat, safety_stock: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Unit Cost ₹</label>
              <input
                type="number"
                min={1}
                value={newMat.unit_cost}
                onChange={(e) => setNewMat({ ...newMat, unit_cost: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'add_mat'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              + Add SKU
            </button>
          </form>
        </div>
      </div>

      {/* Stock Movement History */}
      {(state.stock_movements?.length > 0 || state.material_receipts?.length > 0) && (
        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-3">
            Stock Movement &amp; Receipt Ledger
          </h3>
          <div className="overflow-x-auto max-h-52 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-indigo-100 text-[10.5px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Ref ID</th>
                  <th className="py-2 pr-3">Material</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3 text-right">Delta</th>
                  <th className="py-2 pr-3">Reason / Actor</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-50">
                {(state.stock_movements || []).map((mv) => (
                  <tr key={mv.id}>
                    <td className="py-2 pr-3 font-mono font-bold text-[#5b46f6]">{mv.id}</td>
                    <td className="py-2 pr-3 font-semibold text-[#091138]">
                      {mv.material_code} ({mv.material_name})
                    </td>
                    <td className="py-2 pr-3 uppercase text-[10.5px] font-bold text-slate-600">
                      {mv.movement_type}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-mono font-bold ${
                        mv.delta_qty >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {mv.delta_qty >= 0 ? `+${mv.delta_qty}` : mv.delta_qty}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {mv.reason} ({mv.actor})
                    </td>
                    <td className="py-2 font-mono text-[11px] text-slate-500">{mv.created_at}</td>
                  </tr>
                ))}
                {(state.material_receipts || []).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-mono font-bold text-emerald-700">{r.id}</td>
                    <td className="py-2 pr-3 font-semibold text-[#091138]">
                      {r.material_code} ({r.material_name})
                    </td>
                    <td className="py-2 pr-3 uppercase text-[10.5px] font-bold text-emerald-700">
                      GRN Receipt
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-bold text-emerald-700">
                      +{r.qty_received}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      Shipment {r.shipment_id} &bull; PO {r.po_id}
                    </td>
                    <td className="py-2 font-mono text-[11px] text-slate-500">{r.received_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const ProcurementDashboard = ({
  state,
  statusBadgeClass,
  prefill,
  onNavigateTab,
  onLaunchNegotiation,
  onRefreshState,
  pushToast,
}) => {
  const [procMat, setProcMat] = useState(prefill?.materialCode || 'MAT-STEEL');
  const [procVendor, setProcVendor] = useState('VND-C');
  const [procQty, setProcQty] = useState(String(prefill?.qty || 40));
  const [procAmount, setProcAmount] = useState('17800');
  const [procNote, setProcNote] = useState('');
  const [quoteFilterMat, setQuoteFilterMat] = useState('ALL');
  const [quoteForm, setQuoteForm] = useState({
    vendor_id: 'VND-C',
    material_code: 'MAT-STEEL',
    unit_price: '440',
    lead_days: '3',
    moq: '25',
  });
  const [busy, setBusy] = useState(null);

  const pendingPoCount = state.purchase_orders.filter((p) => p.status === 'pending_approval').length;
  const totalPoValue = state.purchase_orders
    .filter((p) => p.status !== 'cancelled' && p.status !== 'rejected')
    .reduce((s, p) => s + Number(p.total_cost || 0), 0);

  const filteredQuotes = state.quotes.filter(
    (q) => quoteFilterMat === 'ALL' || q.material_code === quoteFilterMat
  );

  const handleCreateProcurementReq = async (e) => {
    e.preventDefault();
    setBusy('pr');
    try {
      const res = await authFetch('/api/departments/procurement/request', {
        method: 'POST',
        body: JSON.stringify({
          material_code: procMat,
          vendor_id: procVendor,
          qty: Number(procQty),
          amount: Number(procAmount),
          note: procNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Procurement request failed', 'error');
        return;
      }
      setProcNote('');
      pushToast(`Purchase Request ${data.approval?.entity_id} routed for Human Approval (not auto-committed).`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleAddQuote = async (e) => {
    e.preventDefault();
    setBusy('quote');
    try {
      const res = await authFetch('/api/departments/procurement/quotes', {
        method: 'POST',
        body: JSON.stringify({
          vendor_id: quoteForm.vendor_id,
          material_code: quoteForm.material_code,
          unit_price: Number(quoteForm.unit_price),
          lead_days: Number(quoteForm.lead_days),
          moq: Number(quoteForm.moq),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Could not save vendor quote', 'error');
        return;
      }
      pushToast(`Vendor quote saved & re-scored by Procurement Agent.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Procurement KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Active Purchase Orders', val: state.purchase_orders.length, sub: `${pendingPoCount} awaiting approval` },
          { label: 'Committed PO Spend', val: formatINR(totalPoValue), sub: 'Across verified vendors' },
          { label: 'Qualified Suppliers', val: (state.vendors || []).length, sub: 'Scored on reliability & lead' },
          { label: 'Active Quotations', val: state.quotes.length, sub: 'Urgency-adaptive ranking' },
        ].map((k) => (
          <div key={k.label} className="nexus-glass-card rounded-2xl p-4">
            <div className="text-xs font-semibold text-slate-500">{k.label}</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[#091138]">{k.val}</div>
            <div className="text-[11px] font-semibold text-[#5b46f6] mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Vendor Directory & Reliability Analytics */}
      {state.vendors?.length > 0 && (
        <div className="nexus-glass-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-sm font-extrabold text-[#091138] flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-[#7c3aed]" />
              Approved Vendor Directory &amp; Reliability Scores
            </h2>
            <button
              type="button"
              onClick={() => onLaunchNegotiation?.({ materialCode: procMat, preset: 'balanced' })}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-[#5b46f6] hover:bg-indigo-100 cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              Compare &amp; Negotiate Vendors in AI Engine &rarr;
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {state.vendors.map((v) => (
              <div key={v.id} className="rounded-xl border border-indigo-100 bg-white/90 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-[#5b46f6]">{v.id}</span>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    {Math.round(Number(v.reliability) * 100)}% Rel
                  </span>
                </div>
                <div className="mt-1 text-xs font-extrabold text-[#091138]">{v.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {v.city} &bull; {v.distance_km} km
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Forms: Submit Purchase Request + Add Vendor Quotation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Submit Purchase Request (Requires Human Approval)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Never auto-commits financial spend; routes directly into Human Approval Center &amp; MongoDB audit trail.
          </p>
          <form onSubmit={handleCreateProcurementReq} className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
              <select
                value={procMat}
                onChange={(e) => setProcMat(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs text-[#091138]"
              >
                {state.inventory.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor</label>
              <select
                value={procVendor}
                onChange={(e) => setProcVendor(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs text-[#091138]"
              >
                {(state.vendors || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id} ({v.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Qty</label>
              <input
                type="number"
                min={1}
                value={procQty}
                onChange={(e) => setProcQty(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Amount (₹)</label>
              <input
                type="number"
                min={1}
                value={procAmount}
                onChange={(e) => setProcAmount(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
              <input
                type="text"
                value={procNote}
                onChange={(e) => setProcNote(e.target.value)}
                placeholder="Urgent stock refill"
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'pr'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              {busy === 'pr' ? 'Sending...' : 'Submit for Approval'}
            </button>
          </form>
        </div>

        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Add / Update Vendor Quotation
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Update supplier pricing, lead days, or MOQ to re-score Procurement Agent recommendations.
          </p>
          <form onSubmit={handleAddQuote} className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor</label>
              <select
                value={quoteForm.vendor_id}
                onChange={(e) => setQuoteForm({ ...quoteForm, vendor_id: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              >
                {(state.vendors || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
              <select
                value={quoteForm.material_code}
                onChange={(e) => setQuoteForm({ ...quoteForm, material_code: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              >
                {state.inventory.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price (₹)</label>
              <input
                type="number"
                min={1}
                value={quoteForm.unit_price}
                onChange={(e) => setQuoteForm({ ...quoteForm, unit_price: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lead Days</label>
              <input
                type="number"
                min={1}
                value={quoteForm.lead_days}
                onChange={(e) => setQuoteForm({ ...quoteForm, lead_days: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">MOQ</label>
              <input
                type="number"
                min={1}
                value={quoteForm.moq}
                onChange={(e) => setQuoteForm({ ...quoteForm, moq: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'quote'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              {busy === 'quote' ? 'Scoring...' : 'Save & Score Quote'}
            </button>
          </form>
        </div>
      </div>

      {/* Purchase Orders Table */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#091138]">
              Purchase Orders &amp; Transparent AI Trade-Off Reasoning
            </h2>
            <p className="text-xs text-slate-500">
              Every shortage evaluates vendor price, MOQ, lead days, reliability, and split-order options.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('approvals')}
            className="text-xs font-bold text-[#5b46f6] hover:underline cursor-pointer"
          >
            Approval Queue &rarr;
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-3">PO ID</th>
                <th className="py-2.5 pr-3">Order</th>
                <th className="py-2.5 pr-3">Material</th>
                <th className="py-2.5 pr-3">Supplier</th>
                <th className="py-2.5 pr-3 text-right">Qty</th>
                <th className="py-2.5 pr-3 text-right">Total Cost</th>
                <th className="py-2.5 pr-3">Lead</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Selection Reasoning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-50">
              {state.purchase_orders.map((po) => (
                <tr key={po.id} className="hover:bg-indigo-50/40 align-top">
                  <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6] whitespace-nowrap">
                    {po.id}
                    {po.is_replacement === 1 && (
                      <span className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                        BACKUP
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3 font-mono font-semibold text-slate-700">{po.order_id}</td>
                  <td className="py-3 pr-3 font-semibold text-[#091138]">{po.material_name}</td>
                  <td className="py-3 pr-3 text-slate-700">{po.vendor_name}</td>
                  <td className="py-3 pr-3 text-right font-mono">{po.qty}</td>
                  <td className="py-3 pr-3 text-right font-mono font-bold text-emerald-700">
                    {formatINR(po.total_cost)}
                  </td>
                  <td className="py-3 pr-3 font-mono">{po.lead_days}d</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                        po.status
                      )}`}
                    >
                      {po.status}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 max-w-md leading-snug">{po.selection_reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weighted Supplier Scoring Matrix */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-bold text-[#091138]">
            Weighted Supplier Quotation Comparison Matrix
          </h2>
          <select
            value={quoteFilterMat}
            onChange={(e) => setQuoteFilterMat(e.target.value)}
            className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#091138]"
          >
            <option value="ALL">All Materials</option>
            {state.inventory.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code} &ndash; {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-3">Material</th>
                <th className="py-2.5 pr-3">Vendor</th>
                <th className="py-2.5 pr-3">City / Dist</th>
                <th className="py-2.5 pr-3 text-right">Unit Price</th>
                <th className="py-2.5 pr-3 text-right">Lead Days</th>
                <th className="py-2.5 pr-3 text-right">MOQ</th>
                <th className="py-2.5 pr-3 text-right">Reliability</th>
                <th className="py-2.5 pr-3 text-right">Weighted Score</th>
                <th className="py-2.5">Pick</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-50">
              {filteredQuotes.map((q) => (
                <tr key={q.id} className="hover:bg-indigo-50/40">
                  <td className="py-2.5 pr-3 font-semibold text-[#091138]">{q.material_name}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-700">{q.vendor_name}</td>
                  <td className="py-2.5 pr-3 text-slate-500">
                    {q.city} ({q.distance_km} km)
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono">{formatINR(q.unit_price)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono">{q.lead_days}d</td>
                  <td className="py-2.5 pr-3 text-right font-mono">{q.moq}</td>
                  <td className="py-2.5 pr-3 text-right font-mono text-emerald-700">
                    {q.reliability}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#5b46f6]">
                    {q.weighted_score.toFixed(2)}
                  </td>
                  <td className="py-2.5">
                    {q.is_recommended ? (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                        Recommended
                      </span>
                    ) : (
                      <span className="text-slate-400">Backup</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const TransportDashboard = ({
  state,
  statusBadgeClass,
  onRefreshState,
  pushToast,
}) => {
  const [customDelayDays, setCustomDelayDays] = useState({});
  const [rescheduleEta, setRescheduleEta] = useState({});
  const [newShip, setNewShip] = useState({
    order_id: state.orders?.[0]?.id || '',
    vendor_id: state.vendors?.[0]?.id || 'VND-A',
    weight_kg: '450',
    lead_days: '3',
    materials_summary: 'Priority replenishment batch',
  });
  const [busy, setBusy] = useState(null);

  const consol = state.corridor_consolidation || {
    consolidated_groups: [],
    total_freight_saved_rs: 0,
    total_co2_saved_kg: 0,
  };

  // Sample route calculator preview (clearly labeled demo calculation)
  const selectedVendorObj = (state.vendors || []).find((v) => v.id === newShip.vendor_id);
  const demoDist = Number(selectedVendorObj?.distance_km || 360);
  const demoWeight = Math.max(10, Number(newShip.weight_kg || 250));
  const demoTrips = demoWeight > 5000 ? Math.ceil(demoWeight / 5000) : 1;
  const demoVehicle =
    demoWeight <= 300
      ? 'Light Cargo Van (500 kg)'
      : demoWeight <= 1500
      ? 'Medium 14ft Truck (1.5T)'
      : `Heavy 32ft Multi-Axle (5T${demoTrips > 1 ? ` × ${demoTrips}` : ''})`;
  const demoEstFreight = Math.round((1200 + demoDist * 18) * demoTrips + demoWeight * 4.5);

  const handleShipmentStatus = async (shipmentId, newStatus) => {
    setBusy(`st_${shipmentId}`);
    try {
      const res = await authFetch(`/api/shipments/${encodeURIComponent(shipmentId)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Shipment update failed', 'error');
        return;
      }
      pushToast(`Shipment ${shipmentId} updated to ${newStatus}.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleSimulateDelay = async (shipmentId, days) => {
    setBusy(`dly_${shipmentId}`);
    try {
      const res = await authFetch('/api/simulate/delay', {
        method: 'POST',
        body: JSON.stringify({ shipment_id: shipmentId, delay_days: days }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Delay simulation failed', 'error');
        return;
      }
      const cap = data.simulation?.cascade_approval;
      pushToast(
        cap
          ? `DELAY CASCADE on ${shipmentId} (+${days}d): created approval ${cap.id}!`
          : `Simulated +${days}d delay on ${shipmentId}.`,
        data.simulation?.deadline_breached ? 'error' : 'info'
      );
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleReschedule = async (shipmentId) => {
    const nextEta = rescheduleEta[shipmentId];
    if (!nextEta) {
      pushToast('Choose a new ETA date before rescheduling.', 'error');
      return;
    }
    setBusy(`resch_${shipmentId}`);
    try {
      const res = await authFetch(`/api/shipments/${encodeURIComponent(shipmentId)}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ eta_date: nextEta }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Reschedule failed', 'error');
        return;
      }
      pushToast(`Shipment ${shipmentId} rescheduled to ${nextEta}.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleCreateShipment = async (e) => {
    e.preventDefault();
    setBusy('new_ship');
    try {
      const res = await authFetch('/api/departments/transport/shipments', {
        method: 'POST',
        body: JSON.stringify({
          order_id: newShip.order_id,
          vendor_id: newShip.vendor_id,
          weight_kg: Number(newShip.weight_kg),
          lead_days: Number(newShip.lead_days),
          materials_summary: newShip.materials_summary,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Shipment creation failed', 'error');
        return;
      }
      pushToast(`Scheduled shipment ${data.shipment_id} (${data.vehicle_type}).`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Corridor Consolidation & Fleet Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 nexus-cta-dark-card rounded-2xl p-5 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <Leaf className="h-3.5 w-3.5" />
                Corridor Milk-Run Optimization
              </span>
              <span className="text-[11px] text-indigo-200">
                {consol.consolidated_groups.length} cluster(s)
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/10 p-3">
                <div className="text-[11px] text-indigo-200">Freight Savings</div>
                <div className="font-display text-xl font-extrabold text-emerald-300">
                  {formatINR(consol.total_freight_saved_rs)}
                </div>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <div className="text-[11px] text-indigo-200">CO₂ Reduction</div>
                <div className="font-display text-xl font-extrabold text-sky-200">
                  {consol.total_co2_saved_kg} kg
                </div>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-indigo-200/85">
            Transport Agent groups Southern &amp; Western corridor inbound POs under 5T multi-axle capacity.
          </p>
        </div>

        {/* Route Planner & Create Shipment (Demo route estimator) */}
        <div className="lg:col-span-7 nexus-glass-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-sm font-extrabold text-[#091138] flex items-center gap-1.5">
                <Route className="h-4 w-4 text-[#5b46f6]" />
                Sample Route Planner &amp; Vehicle Allocator
              </h2>
              <p className="text-[11px] text-slate-500">
                Demo calculation using vendor corridor distance ({demoDist} km) &amp; cargo weight tiers.
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10.5px] font-bold text-[#5b46f6]">
              {demoVehicle} &bull; Est. {formatINR(demoEstFreight)}
            </span>
          </div>

          <form onSubmit={handleCreateShipment} className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Order</label>
              <select
                value={newShip.order_id}
                onChange={(e) => setNewShip({ ...newShip, order_id: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              >
                {state.orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Origin Vendor</label>
              <select
                value={newShip.vendor_id}
                onChange={(e) => setNewShip({ ...newShip, vendor_id: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              >
                {(state.vendors || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.city} ({v.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Weight (kg)</label>
              <input
                type="number"
                min={10}
                value={newShip.weight_kg}
                onChange={(e) => setNewShip({ ...newShip, weight_kg: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Transit Days</label>
              <input
                type="number"
                min={1}
                value={newShip.lead_days}
                onChange={(e) => setNewShip({ ...newShip, lead_days: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'new_ship'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              {busy === 'new_ship' ? 'Scheduling...' : '+ Create Shipment'}
            </button>
          </form>
        </div>
      </div>

      {/* Shipments List */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <h2 className="font-display text-base font-bold text-[#091138] mb-1">
          Active Shipments, Rescheduling &amp; Delay Cascade Simulator
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Update live transit status, reschedule ETAs, or simulate delays to trigger backup vendor re-sourcing approvals.
        </p>

        <div className="space-y-3">
          {state.shipments.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-indigo-100 bg-white/90 p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-[260px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-[#5b46f6]">{s.id}</span>
                  <span className="font-bold text-sm text-[#091138]">{s.vendor_name}</span>
                  <span className="font-mono text-xs text-slate-500">Order {s.order_id}</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                      s.status
                    )}`}
                  >
                    {s.status}
                  </span>
                  {s.delay_days > 0 && (
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10.5px] font-bold text-rose-700">
                      +{s.delay_days}d Delayed
                    </span>
                  )}
                  {s.is_replacement === 1 && (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10.5px] font-bold text-violet-700">
                      REPLACEMENT
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600">
                  Cargo: <strong>{s.materials_summary}</strong>
                </div>
                <div className="flex flex-wrap gap-3 text-[11.5px] text-slate-500">
                  <span>
                    Vehicle: <strong className="text-[#091138]">{s.vehicle_type}</strong> ({s.trips_count}{' '}
                    trip{s.trips_count > 1 ? 's' : ''})
                  </span>
                  <span>
                    Weight: <strong className="font-mono text-[#091138]">{Math.round(s.total_weight_kg)} kg</strong>
                  </span>
                  <span>
                    Distance: <strong className="font-mono text-[#091138]">{s.distance_km} km</strong>
                  </span>
                  <span>
                    Freight: <strong className="font-mono text-emerald-700">{formatINR(s.freight_cost)}</strong>
                  </span>
                  <span>
                    ETA: <strong className="font-mono text-indigo-700">{s.eta_date}</strong> (Due{' '}
                    {s.order_due_date})
                  </span>
                </div>
              </div>

              {s.status !== 'Cancelled' && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={s.status}
                    disabled={busy === `st_${s.id}`}
                    onChange={(e) => void handleShipmentStatus(s.id, e.target.value)}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-[#091138] cursor-pointer"
                  >
                    {SHIPMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  {s.status !== 'Arrived' && (
                    <>
                      <input
                        type="date"
                        value={rescheduleEta[s.id] || s.eta_date}
                        onChange={(e) =>
                          setRescheduleEta((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={busy === `resch_${s.id}`}
                        onClick={() => void handleReschedule(s.id)}
                        className="rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        disabled={busy === `dly_${s.id}`}
                        onClick={() => void handleSimulateDelay(s.id, 7)}
                        className="rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        +7d Cascade
                      </button>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={30}
                          placeholder="Days"
                          value={customDelayDays[s.id] || ''}
                          onChange={(e) =>
                            setCustomDelayDays((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-14 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          disabled={busy === `dly_${s.id}`}
                          onClick={() => {
                            const d = Number(customDelayDays[s.id] || 5);
                            if (d >= 1) void handleSimulateDelay(s.id, d);
                          }}
                          className="rounded-lg bg-[#5b46f6] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                        >
                          Go
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const FinanceDashboard = ({
  state,
  statusBadgeClass,
  onRefreshState,
  pushToast,
}) => {
  const [finVendor, setFinVendor] = useState('Bharat Forge Metals');
  const [finInvoice, setFinInvoice] = useState('INV-2026-901');
  const [finAmount, setFinAmount] = useState('48500');
  const [finNote, setFinNote] = useState('');

  const [invNo, setInvNo] = useState('');
  const [invVendorId, setInvVendorId] = useState('VND-A');
  const [invAmount, setInvAmount] = useState('32000');
  const [invExpected, setInvExpected] = useState('30000');
  const [invDue, setInvDue] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [busy, setBusy] = useState(null);

  const poCommitments = state.purchase_orders
    .filter((p) => p.status !== 'cancelled' && p.status !== 'rejected')
    .reduce((s, p) => s + Number(p.total_cost || 0), 0);

  const handleCreatePaymentReq = async (e) => {
    e.preventDefault();
    setBusy('pay_req');
    try {
      const res = await authFetch('/api/departments/finance/payment-request', {
        method: 'POST',
        body: JSON.stringify({
          vendor_name: finVendor,
          invoice_no: finInvoice,
          amount: Number(finAmount),
          note: finNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Payment request failed', 'error');
        return;
      }
      setFinNote('');
      pushToast(`Finance payment request ${data.approval?.entity_id} submitted for approval.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleRecordInvoice = async (e) => {
    e.preventDefault();
    setBusy('rec_inv');
    try {
      const res = await authFetch('/api/departments/finance/invoices', {
        method: 'POST',
        body: JSON.stringify({
          invoice_no: invNo,
          vendor_id: invVendorId,
          amount: Number(invAmount),
          expected_amount: Number(invExpected),
          due_date: invDue,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Could not record invoice', 'error');
        return;
      }
      setInvNo('');
      pushToast(
        `Invoice recorded (${data.status})${
          data.anomaly_type !== 'none' ? ` — flagged as ${data.anomaly_type.toUpperCase()}!` : '.'
        }`,
        data.anomaly_type !== 'none' ? 'error' : 'success'
      );
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handlePayInvoice = async (invoiceId) => {
    setBusy(`pay_${invoiceId}`);
    try {
      const res = await authFetch(`/api/departments/finance/invoices/${encodeURIComponent(invoiceId)}/pay`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Payment blocked', 'error');
        return;
      }
      pushToast(`Invoice ${invoiceId} settled cleanly.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="nexus-glass-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Pending Payables</div>
          <div className="mt-1 font-display text-2xl font-extrabold text-[#091138] font-mono">
            {formatINR(state.finance_summary.total_pending_payables)}
          </div>
          <div className="text-[11px] font-semibold text-indigo-600">Unpaid / On-hold invoices</div>
        </div>
        <div className="nexus-glass-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Approved &amp; Settled</div>
          <div className="mt-1 font-display text-2xl font-extrabold text-emerald-700 font-mono">
            {formatINR(state.finance_summary.approved_payments)}
          </div>
          <div className="text-[11px] font-semibold text-emerald-600">PO Exposure: {formatINR(poCommitments)}</div>
        </div>
        <div className="nexus-glass-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Overdue (&gt;30 Days)</div>
          <div className="mt-1 font-display text-2xl font-extrabold text-amber-600 font-mono">
            {formatINR(state.finance_summary.overdue_payments)}
          </div>
          <div className="text-[11px] font-semibold text-amber-700">
            {state.finance_summary.overdue_count} overdue invoice(s)
          </div>
        </div>
        <div className="nexus-glass-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Detected Anomalies</div>
          <div className="mt-1 font-display text-2xl font-extrabold text-rose-600 font-mono">
            {state.finance_summary.total_anomalies}
          </div>
          <div className="text-[11px] font-semibold text-rose-600">
            {state.finance_summary.duplicate_count} dup &middot; {state.finance_summary.overpriced_count} &gt;15% &middot;{' '}
            {state.finance_summary.statistical_outliers || 0} Z-outliers
          </div>
        </div>
      </div>

      {/* Cash-Flow Donut + Automated Invoice Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 nexus-glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-extrabold text-[#091138] mb-3">
            Cash-Flow &amp; Payables Mix
          </h2>
          <DonutRingChart
            centerValue={state.invoices.length}
            centerLabel="Invoices"
            segments={[
              { label: 'Approved/Paid', value: Math.max(1, state.finance_summary.approved_payments), color: '#10b981' },
              { label: 'Pending/Hold', value: Math.max(1, state.finance_summary.total_pending_payables), color: '#5b46f6' },
              { label: 'Overdue >30d', value: state.finance_summary.overdue_payments, color: '#f59e0b' },
            ]}
          />
        </div>

        <div className="lg:col-span-8 nexus-glass-card rounded-2xl p-5">
          <h2 className="font-display text-base font-bold text-[#091138] mb-3">
            Automated Invoice Audit &amp; Payment Governance
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Invoice #</th>
                  <th className="py-2.5 pr-3">Vendor</th>
                  <th className="py-2.5 pr-3 text-right">Billed</th>
                  <th className="py-2.5 pr-3 text-right">Expected</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Audit Flag</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-50">
                {state.invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-indigo-50/40">
                    <td className="py-3 pr-3 font-mono font-bold text-[#5b46f6]">{inv.invoice_no}</td>
                    <td className="py-3 pr-3 font-semibold text-[#091138]">{inv.vendor_name}</td>
                    <td className="py-3 pr-3 text-right font-mono font-bold text-[#091138]">
                      {formatINR(inv.amount)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-slate-500">
                      {formatINR(inv.expected_amount)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                          inv.status
                        )}`}
                      >
                        {inv.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-slate-600 max-w-xs">
                      {inv.anomaly_type && inv.anomaly_type !== 'none' ? (
                        <span className="font-semibold text-rose-700">
                          [{inv.anomaly_type.toUpperCase()}] {inv.anomaly_reason}
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Verified Clean</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {inv.status === 'approved' ? (
                        <button
                          type="button"
                          disabled={busy === `pay_${inv.id}`}
                          onClick={() => void handlePayInvoice(inv.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <CreditCard className="h-3 w-3" />
                          Record Paid
                        </button>
                      ) : inv.status === 'paid' ? (
                        <span className="text-[11px] font-bold text-emerald-700">Settled</span>
                      ) : (
                        <span className="text-[10.5px] font-semibold text-amber-700">Approval Required</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Record Expense / Invoice + Payment Request */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Record Vendor Invoice (Auto-Audited by Finance Agent)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Checks duplicates, &gt;15% variance, and &gt;₹50k threshold automatically.
          </p>
          <form onSubmit={handleRecordInvoice} className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Invoice # *</label>
              <input
                type="text"
                required
                placeholder="INV-2026-995"
                value={invNo}
                onChange={(e) => setInvNo(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Vendor</label>
              <select
                value={invVendorId}
                onChange={(e) => setInvVendorId(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              >
                {(state.vendors || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={invDue}
                onChange={(e) => setInvDue(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Billed ₹</label>
              <input
                type="number"
                min={1}
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Expected ₹</label>
              <input
                type="number"
                min={1}
                value={invExpected}
                onChange={(e) => setInvExpected(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'rec_inv'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              {busy === 'rec_inv' ? 'Auditing...' : 'Record & Audit'}
            </button>
          </form>
        </div>

        <div className="nexus-glass-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#091138] mb-1">
            Submit Finance Payment Release Request (MongoDB Audited)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Requires authorized human sign-off in Approval Center before disbursement.
          </p>
          <form onSubmit={handleCreatePaymentReq} className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Vendor Name</label>
              <input
                type="text"
                value={finVendor}
                onChange={(e) => setFinVendor(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Invoice #</label>
              <input
                type="text"
                value={finInvoice}
                onChange={(e) => setFinInvoice(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                min={1}
                value={finAmount}
                onChange={(e) => setFinAmount(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Note</label>
              <input
                type="text"
                value={finNote}
                onChange={(e) => setFinNote(e.target.value)}
                placeholder="Settlement note"
                className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy === 'pay_req'}
              className="nexus-purple-btn rounded-xl py-2 px-3 text-xs font-bold text-white cursor-pointer"
            >
              Request Payment
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export const OperationsDashboard = ({
  state,
  opsTasks,
  statusBadgeClass,
  onNavigateTab,
  onRefreshState,
  pushToast,
}) => {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState('medium');
  const [busy, setBusy] = useState(null);

  const cap = state.capacity_schedule || {
    max_concurrent_lines: 2,
    queued_orders: 0,
    contention_orders: [],
    schedule_by_order: {},
  };

  const handleCreateOpsTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setBusy('new_task');
    try {
      const res = await authFetch('/api/departments/operations/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          description: newTaskDesc.trim(),
          priority: newTaskPriority,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Task creation failed', 'error');
        return;
      }
      setNewTaskTitle('');
      setNewTaskDesc('');
      pushToast(`Task ${data.task?.task_code} created & audited.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  const handleUpdateOpsTask = async (taskId, status) => {
    setBusy(`t_${taskId}`);
    try {
      const res = await authFetch(`/api/departments/operations/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Task update failed', 'error');
        return;
      }
      pushToast(`Task updated to ${status.replace('_', ' ')}.`, 'success');
      await onRefreshState();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 2-Line Finite Capacity EDD Schedule */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#091138] flex items-center gap-2">
              <Factory className="h-4 w-4 text-[#7c3aed]" />
              2-Line Finite Capacity EDD Schedule &amp; Bottleneck Monitor
            </h2>
            <p className="text-xs text-slate-500">
              Operations Agent schedules active orders across {cap.max_concurrent_lines} production lines ordered by Earliest Due Date.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold border ${
              cap.contention_orders.length > 0
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {cap.contention_orders.length} Queue Contention(s)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(cap.schedule_by_order || {}).map(([oid, info]) => (
            <div key={oid} className="rounded-xl border border-indigo-100 bg-white/90 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-extrabold text-[#5b46f6]">{oid}</span>
                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-[#4338ca]">
                  Line {info.line_no}
                </span>
              </div>
              <div className="mt-1.5 text-slate-600">
                Queue Wait: <strong className="font-mono text-[#091138]">{info.queue_wait_days}d</strong>
              </div>
              <div className="text-slate-600">
                Est. Finish: <strong className="font-mono text-[#091138]">{info.capacity_finish_date}</strong>
              </div>
              <div
                className={`mt-1 font-mono font-bold ${
                  info.projected_slack < 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                Slack: {info.projected_slack >= 0 ? `+${info.projected_slack}d` : `${info.projected_slack}d`}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Floor Task Management */}
      <div className="nexus-glass-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#091138]">
            Operations Floor Task Assignment (Synced to MongoDB)
          </h2>
          <p className="text-xs text-slate-500">
            Create, start, and complete floor tasks; every state change is audited in MongoDB.
          </p>
        </div>
        <form onSubmit={handleCreateOpsTask} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title</label>
            <input
              type="text"
              required
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="e.g. Inspect pump casing batch"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Details</label>
            <input
              type="text"
              value={newTaskDesc}
              onChange={(e) => setNewTaskDesc(e.target.value)}
              placeholder="Optional instructions"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
            <select
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy === 'new_task'}
            className="nexus-purple-btn rounded-xl py-2 px-4 text-xs font-bold text-white cursor-pointer"
          >
            Create Task
          </button>
        </form>

        {opsTasks.length > 0 && (
          <div className="space-y-2">
            {opsTasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white/90 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#5b46f6] mr-2">{t.task_code}</span>
                  <span className="font-bold text-[#091138]">{t.title}</span>
                  <span
                    className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                      t.status
                    )}`}
                  >
                    {t.status.replace('_', ' ')}
                  </span>
                  {t.description && <div className="text-[11px] text-slate-500 mt-0.5">{t.description}</div>}
                </div>
                <div className="flex items-center gap-1.5">
                  {t.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busy === `t_${t.id}`}
                      onClick={() => void handleUpdateOpsTask(t.id, 'in_progress')}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 cursor-pointer"
                    >
                      Start
                    </button>
                  )}
                  {t.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={busy === `t_${t.id}`}
                      onClick={() => void handleUpdateOpsTask(t.id, 'completed')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Production Floor & Dependencies */}
      <div className="nexus-glass-card rounded-2xl p-5">
        <h2 className="font-display text-base font-bold text-[#091138] mb-1">
          Production Floor &amp; Cross-Department Dependency Status
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Production strictly requires all inbound vendor shipments to arrive first. Final Dispatch requires QA clearance.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.orders.map((o) => (
            <div
              key={o.id}
              className="rounded-2xl border border-indigo-100 bg-white/90 p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <CircularGauge
                  percent={o.production_progress}
                  color={o.status === 'completed' ? '#10b981' : '#5b46f6'}
                  label={`S${o.stage_index}/7`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#5b46f6]">{o.id}</span>
                    <span className="font-bold text-sm text-[#091138] truncate">{o.product_name}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Qty {o.qty} &middot; {o.delivery_place} &middot; POs: {o.po_count} &middot; Ships:{' '}
                    {o.shipment_count}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                        o.status
                      )}`}
                    >
                      {o.status.replace('_', ' ').toUpperCase()}
                    </span>
                    <span
                      className={`font-mono text-[10.5px] font-bold ${
                        o.slack_days < 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {o.slack_days >= 0 ? `+${o.slack_days}d slack` : `${o.slack_days}d overdue`}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('orders')}
                className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 cursor-pointer"
              >
                Lifecycle &rarr;
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
