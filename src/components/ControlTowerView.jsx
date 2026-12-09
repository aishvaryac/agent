import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  Boxes,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Factory,
  FileText,
  GitBranch,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Package,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import {
  AgentOrbitHubSvg,
  CircularGauge,
  LiveOperationsMap,
  MiniSparkline,
  OperationsMultiLineChart,
} from './ControlTowerCharts.jsx';
import { DeliveryMapPicker } from './DeliveryMapPicker.jsx';
import { ButterflyEffectPanel } from './ButterflyEffectPanel.jsx';
import { NegotiationEnginePanel } from './NegotiationEnginePanel.jsx';
import {
  FinanceDashboard,
  InventoryDashboard,
  OperationsDashboard,
  ProcurementDashboard,
  TransportDashboard,
} from './DepartmentPanels.jsx';
import { authFetch } from '../utils/api.js';

function getAllowedTabsForUser() {
  return [
    'overview',
    'butterfly',
    'negotiate',
    'agents',
    'orders',
    'inventory',
    'procurement',
    'transport',
    'finance',
    'operations',
    'approvals',
    'reports',
  ];
}

const SEVEN_STAGES = [
  '1. Order Placed',
  '2. Materials Check',
  '3. Purchase Order',
  '4. Human Approval',
  '5. Material Transport',
  '6. Production & QA',
  '7. Dispatch & Delivery',
];

function formatINR(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

function defaultFutureDate(daysAhead = 21) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export default function ControlTowerView({
  initialTab = 'overview',
  currentUser,
  onBackHome,
  onOpenAdminDashboard,
  onLogout,
  onAuthExpired,
}) {
  const allowedTabs = getAllowedTabsForUser(currentUser);
  const resolvedInitialTab = allowedTabs.includes(initialTab) ? initialTab : allowedTabs[0];
  const [activeTab, setActiveTab] = useState(resolvedInitialTab);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Header search & range
  const [globalSearch, setGlobalSearch] = useState('');
  const [chartRange, setChartRange] = useState('7D');

  // Order creation state
  const [productId, setProductId] = useState('PUMP-100');
  const [qty, setQty] = useState('50');
  const [dueDate, setDueDate] = useState(defaultFutureDate(21));
  const [deliveryPlace, setDeliveryPlace] = useState('Chennai');
  const [selectedLocation, setSelectedLocation] = useState({
    name: 'Chennai',
    lat: 13.0827,
    lng: 80.2707,
    distance_km: 521.4,
    estimated_transit_days: 2,
  });
  const [customerName, setCustomerName] = useState('Apex Industrial Corp');
  const [orderError, setOrderError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const submittingOrderRef = useRef(false);

  // Approvals state
  const [managerName, setManagerName] = useState(
    `${currentUser.name} (${currentUser.department_role || currentUser.role})`
  );
  const [approvalNotes, setApprovalNotes] = useState({});
  const [selectedAltVendor, setSelectedAltVendor] = useState({});
  const [mongoApprovals, setMongoApprovals] = useState([]);
  const [opsTasks, setOpsTasks] = useState([]);

  // Cross-tab prefill / negotiation seed
  const [procPrefill, setProcPrefill] = useState(null);
  const [negSeed, setNegSeed] = useState(null);

  // AI Copilot Q&A
  const [copilotQuery, setCopilotQuery] = useState('');
  const [copilotReply, setCopilotReply] = useState(null);
  const [copilotBusy, setCopilotBusy] = useState(false);

  // Agent Activity Center filters, sort, pagination & inspector
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [agentStatusFilter, setAgentStatusFilter] = useState('ALL');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentSortAsc, setAgentSortAsc] = useState(false);
  const [agentPage, setAgentPage] = useState(1);
  const [inspectedLog, setInspectedLog] = useState(null);
  const [focusedAgent, setFocusedAgent] = useState(null);

  const AGENT_TAB_MAP = {
    'Inventory Agent': 'inventory',
    'Procurement Agent': 'procurement',
    'Transport Agent': 'transport',
    'Finance Agent': 'finance',
    'Operations Agent': 'operations',
    'Orchestrator Agent': 'approvals',
  };

  const redirectToAgent = useCallback((tab, agentName, preferredLog = null) => {
    const resolvedTab = tab || AGENT_TAB_MAP[agentName] || 'agents';
    setFocusedAgent({ agentName, tab: resolvedTab, log: preferredLog });
    setActiveTab(resolvedTab);
    setMobileSidebarOpen(false);
  }, []);

  const pushToast = useCallback((message, tone = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await authFetch('/api/state');
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) throw new Error('Failed to load Control Tower state');
      const data = await res.json();
      setState(data);

      const [apRes, taskRes] = await Promise.all([
        authFetch('/api/departments/mongo-approvals'),
        authFetch('/api/departments/operations/tasks'),
      ]);
      if (apRes.ok) {
        const apData = await apRes.json();
        if (apData.ok && apData.approvals) setMongoApprovals(apData.approvals);
      }
      if (taskRes.ok) {
        const taskData = await taskRes.json();
        if (taskData.ok && taskData.tasks) setOpsTasks(taskData.tasks);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to reach Python API', 'error');
    } finally {
      setLoading(false);
    }
  }, [onAuthExpired, pushToast]);

  useEffect(() => {
    const allowed = getAllowedTabsForUser(currentUser);
    setActiveTab(allowed.includes(initialTab) ? initialTab : allowed[0]);
  }, [currentUser, initialTab]);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    const q = globalSearch.trim().toLowerCase();
    if (!q) return;
    if (q.includes('butter') || q.includes('ripple') || q.includes('what')) {
      setActiveTab('butterfly');
    } else if (q.includes('negot') || q.includes('deal') || q.includes('counter')) {
      setActiveTab('negotiate');
    } else if (q.includes('inv') || q.includes('stock') || q.includes('steel') || q.includes('motor')) {
      setActiveTab('inventory');
    } else if (q.includes('proc') || q.includes('vendor') || q.includes('po-')) {
      setActiveTab('procurement');
    } else if (q.includes('ship') || q.includes('trans') || q.includes('truck') || q.includes('delay')) {
      setActiveTab('transport');
    } else if (q.includes('fin') || q.includes('invoice') || q.includes('pay')) {
      setActiveTab('finance');
    } else if (q.includes('app')) {
      setActiveTab('approvals');
    } else if (q.includes('agent') || q.includes('log')) {
      setAgentSearch(globalSearch.trim());
      setActiveTab('agents');
    } else if (q.includes('op') || q.includes('prod') || q.includes('dispatch')) {
      setActiveTab('operations');
    } else {
      setActiveTab('orders');
    }
  };

  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    if (submittingOrderRef.current) return;
    const parsedQty = Number(qty);
    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 10000) {
      setOrderError('Quantity must be a whole number between 1 and 10,000.');
      return;
    }
    if (!dueDate || dueDate <= new Date().toISOString().slice(0, 10)) {
      setOrderError('Delivery deadline must be strictly in the future.');
      return;
    }
    if (!deliveryPlace.trim()) {
      setOrderError('Delivery place is required.');
      return;
    }
    setOrderError('');
    submittingOrderRef.current = true;
    setBusyAction('create_order');
    const idemKey = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const trimmedPlace = deliveryPlace.trim();
      const matchesPin = selectedLocation.name.trim().toLowerCase() === trimmedPlace.toLowerCase();
      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          qty: parsedQty,
          due_date: dueDate,
          delivery_place: trimmedPlace,
          ...(matchesPin
            ? { delivery_lat: selectedLocation.lat, delivery_lng: selectedLocation.lng }
            : {}),
          customer_name: customerName.trim() || 'Apex Industrial Corp',
          idempotency_key: idemKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOrderError(data.error || 'Order validation failed.');
        pushToast(data.error || 'Order creation failed', 'error');
        return;
      }
      if (data.state) setState(data.state);
      const oid = data.result?.order?.id || 'Order';
      setExpandedOrderId(oid);
      pushToast(
        `${oid} verified in Inventory & orchestrated across all 6 agents (${data.result?.order?.status?.replace('_', ' ')}).`,
        'success'
      );
    } catch {
      setOrderError('Network error while contacting Python backend.');
      pushToast('Network error submitting order', 'error');
    } finally {
      submittingOrderRef.current = false;
      setBusyAction(null);
    }
  };

  const handleAdvanceOrder = async (orderId, action) => {
    setBusyAction(`advance_${orderId}`);
    try {
      const res = await authFetch(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Stage transition blocked', 'error');
        return;
      }
      if (data.state) setState(data.state);
      const msgs = {
        receive_materials: `${orderId}: All materials received & Production scheduled.`,
        complete_production: `${orderId}: Production completed (100%) — ready for Quality Check.`,
        quality_check: `${orderId}: Quality inspection passed — cleared for Final Dispatch.`,
        dispatch_order: `${orderId}: Finished-goods dispatch created & vehicle assigned.`,
        confirm_delivery: `${orderId}: Customer delivery confirmed — Order COMPLETED!`,
      };
      pushToast(msgs[action], 'success');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDecideApproval = async (approvalId, decision) => {
    const altVendorId = selectedAltVendor[approvalId];
    if (decision === 'change_vendor' && !altVendorId) {
      pushToast('Select an alternative vendor first before changing supplier.', 'error');
      return;
    }
    setBusyAction(`ap_${approvalId}`);
    try {
      const res = await authFetch(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          decided_by: managerName.trim() || 'Operations Manager',
          note: approvalNotes[approvalId] || '',
          alt_vendor_id: altVendorId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Approval action failed', 'error');
        return;
      }
      setApprovalNotes((prev) => {
        const next = { ...prev };
        delete next[approvalId];
        return next;
      });
      setSelectedAltVendor((prev) => {
        const next = { ...prev };
        delete next[approvalId];
        return next;
      });
      if (data.state) setState(data.state);
      const apRes = await authFetch('/api/departments/mongo-approvals');
      if (apRes.ok) {
        const apData = await apRes.json();
        if (apData.ok && apData.approvals) setMongoApprovals(apData.approvals);
      }
      pushToast(`Approval ${approvalId} marked as ${decision.replace('_', ' ')}.`, 'success');
    } catch {
      pushToast('Network error submitting approval decision.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleMongoApprovalDecision = async (approvalId, decision) => {
    setBusyAction(`map_${approvalId}`);
    try {
      const res = await authFetch(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: approvalNotes[approvalId] || '' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Approval action failed', 'error');
        return;
      }
      pushToast(`Request ${decision.replace('_', ' ')} successfully.`, 'success');
      await fetchState();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAgents = async () => {
    setBusyAction('run_agents');
    try {
      const res = await authFetch('/api/agents/run', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast('Failed to run multi-agent sweep', 'error');
        return;
      }
      if (data.state) setState(data.state);
      pushToast(
        `6-Agent Sweep Complete: ${data.sweep?.active_orders ?? 0} active orders, ` +
          `${data.sweep?.inventory_alerts ?? 0} stock alerts, ${data.sweep?.finance_anomalies ?? 0} finance anomalies.`,
        'success'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAskCopilot = async (e) => {
    e.preventDefault();
    if (!copilotQuery.trim()) return;
    setCopilotBusy(true);
    try {
      const res = await authFetch('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ question: copilotQuery.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'AI Copilot query failed', 'error');
        return;
      }
      setCopilotReply(data);
    } finally {
      setCopilotBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusyAction('reset');
    try {
      const res = await authFetch('/api/reset', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.error || 'Only Administrators can reset the database.', 'error');
        return;
      }
      if (data.state) setState(data.state);
      setApprovalNotes({});
      setSelectedAltVendor({});
      setCopilotReply(null);
      await fetchState();
      pushToast('Enterprise demo dataset (SQLite + MongoDB) reset cleanly.', 'success');
    } catch {
      pushToast('Network error resetting demo dataset.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const exportCsv = (filename, headers, rows) => {
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${filename}`, 'success');
  };

  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'butterfly', label: 'Butterfly Effect AI', icon: <GitBranch className="h-4 w-4" /> },
    { id: 'negotiate', label: 'Negotiation Engine', icon: <Scale className="h-4 w-4" /> },
    { id: 'agents', label: 'Orchestrator & Logs', icon: <Bot className="h-4 w-4" /> },
    {
      id: 'orders',
      label: 'Enterprise Orders',
      icon: <Package className="h-4 w-4" />,
      badge: state?.kpis?.total_orders,
    },
    {
      id: 'inventory',
      label: 'Inventory Agent',
      icon: <Boxes className="h-4 w-4" />,
      badge: state?.kpis?.inventory,
    },
    { id: 'procurement', label: 'Procurement Agent', icon: <ShoppingCart className="h-4 w-4" /> },
    {
      id: 'transport',
      label: 'Transport Agent',
      icon: <Truck className="h-4 w-4" />,
      badge: state?.kpis?.in_transit,
    },
    {
      id: 'finance',
      label: 'Finance Agent',
      icon: <IndianRupee className="h-4 w-4" />,
      badge: state?.finance_summary?.total_anomalies,
    },
    { id: 'operations', label: 'Operations Agent', icon: <Factory className="h-4 w-4" /> },
    {
      id: 'approvals',
      label: 'Approval Center',
      icon: <ClipboardCheck className="h-4 w-4" />,
      badge: state?.kpis?.pending,
    },
    { id: 'reports', label: 'Reports & AI Docs', icon: <FileText className="h-4 w-4" /> },
  ];

  const statusBadgeClass = (status) => {
    const s = String(status || '').toLowerCase();
    if (
      [
        'completed',
        'delivered',
        'approved',
        'paid',
        'in stock',
        'arrived',
        'received',
        'low',
        'quality_checked',
        'success',
        'ok',
      ].includes(s)
    ) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (
      [
        'in_production',
        'production_completed',
        'dispatched',
        'in_transit',
        'in transit',
        'planned',
        'info',
      ].includes(s)
    ) {
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    }
    if (
      [
        'pending_approval',
        'pending',
        'changes_requested',
        'low stock',
        'below safety level',
        'medium',
        'on_hold',
        'warning',
      ].includes(s)
    ) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  // Derived metrics
  const inStockCount = state
    ? state.inventory.filter((m) => m.stock_status === 'In Stock').length
    : 0;
  const warehouseHealthPct =
    state && state.inventory.length > 0
      ? Math.round((inStockCount / state.inventory.length) * 100)
      : 94;
  const delayedShipmentsCount = state
    ? state.shipments.filter((s) => s.status === 'Delayed' || s.delay_days > 0).length
    : 0;
  const activeShipments = state
    ? state.shipments.filter((s) => s.status !== 'Cancelled' && s.status !== 'Arrived')
    : [];
  const latestShipment = activeShipments[0] || state?.shipments[0];
  const pendingApprovals = state
    ? state.approvals.filter((a) => a.status === 'pending' || a.status === 'changes_requested')
    : [];
  const decidedApprovals = state
    ? state.approvals.filter((a) => a.status !== 'pending' && a.status !== 'changes_requested')
    : [];

  // Agent Audit Log Filtering, Sorting, Pagination
  const filteredAgentLogs = useMemo(() => {
    if (!state?.agent_log) return [];
    const q = agentSearch.trim().toLowerCase();
    const list = state.agent_log.filter((l) => {
      if (agentFilter !== 'ALL' && l.agent_name !== agentFilter) return false;
      if (agentStatusFilter !== 'ALL' && l.status !== agentStatusFilter) return false;
      if (q) {
        const hay = `${l.agent_name} ${l.action} ${l.message} ${l.order_id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => (agentSortAsc ? a.id - b.id : b.id - a.id));
  }, [agentFilter, agentSearch, agentSortAsc, agentStatusFilter, state]);

  const PAGE_SIZE = 12;
  const totalAgentPages = Math.max(1, Math.ceil(filteredAgentLogs.length / PAGE_SIZE));
  const pagedAgentLogs = filteredAgentLogs.slice(
    (agentPage - 1) * PAGE_SIZE,
    agentPage * PAGE_SIZE
  );
  const distinctAgents = state
    ? ['ALL', ...Array.from(new Set(state.agent_log.map((l) => l.agent_name)))]
    : ['ALL'];

  const deptHealth = state?.department_health || {
    Operations: 100,
    Finance: 100,
    Inventory: 100,
    Procurement: 100,
    Transport: 100,
  };

  const nowLabel = useMemo(
    () =>
      new Date().toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    []
  );

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <NexusLogoMark className="h-9 w-10 shrink-0" />
          <div>
            <div className="font-display font-extrabold text-[17px] tracking-wide text-white leading-tight">
              NEXUS OPS
            </div>
            <div className="text-[10px] font-medium text-indigo-200/80">
              AI-Powered Enterprise
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] text-white shadow-[0_8px_24px_rgba(124,58,237,0.48)]'
                  : 'text-indigo-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`px-2 py-0.5 text-[10.5px] font-bold rounded-full ${
                    item.id === 'approvals' || item.id === 'finance'
                      ? 'bg-rose-500 text-white'
                      : active
                      ? 'bg-white/25 text-white'
                      : 'bg-white/10 text-indigo-100'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-white/10 space-y-2">
        <div className="rounded-2xl border border-indigo-400/25 bg-white/[0.06] p-3 text-center">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 text-white">
            <Rocket className="h-4 w-4" />
          </div>
          <div className="mt-1.5 font-display text-xs font-extrabold text-white">
            Smarter Control. Stronger Decisions.
          </div>
          <p className="mt-0.5 text-[10.5px] text-indigo-200/80">
            @{currentUser.username} ({currentUser.department_role || currentUser.role})
          </p>
        </div>

        {currentUser.role === 'admin' && onOpenAdminDashboard && (
          <button
            type="button"
            onClick={onOpenAdminDashboard}
            className="nexus-purple-btn w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Control Tower
          </button>
        )}

        <button
          type="button"
          onClick={onBackHome}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Homepage
        </button>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen nexus-page-bg text-[#091138] flex">
      <aside className="hidden lg:flex w-64 shrink-0 nexus-sidebar-bg text-white flex-col sticky top-0 h-screen shadow-[8px_0_32px_rgba(15,23,82,0.22)]">
        {renderSidebarContent()}
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#060b28]/60 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] nexus-sidebar-bg text-white h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Luminous Control Header */}
        <header className="sticky top-0 z-30 border-b border-indigo-200/70 bg-white/80 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 flex-1 min-w-[220px] max-w-lg">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-[#091138] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search anything... (Butterfly, Negotiate, Orders, Stock)"
                className="w-full rounded-full border border-indigo-200/80 bg-[#f6f8ff] pl-10 pr-4 py-2 text-xs sm:text-[13px] text-[#091138] placeholder:text-slate-400 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRunAgents()}
              disabled={busyAction !== null}
              className="nexus-purple-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-55 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{busyAction === 'run_agents' ? 'Running...' : 'Run AI Agents'}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchState()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>

            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => void handleResetDemo()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Reset Demo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              aria-label="View Pending Approvals"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 bg-white text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {(state?.kpis.pending ?? 0) > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {state?.kpis.pending}
                </span>
              )}
            </button>

            <div className="hidden xl:flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white pl-1.5 pr-3 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#091138] text-xs font-bold text-white">
                {currentUser.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="leading-tight">
                <div className="text-[11.5px] font-bold text-[#091138]">{currentUser.name}</div>
                <div className="text-[10px] text-slate-500">
                  {currentUser.department_role || currentUser.role}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Floating Toasts */}
        {toasts.length > 0 && (
          <div className="fixed bottom-5 right-5 z-50 space-y-2 max-w-md">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`px-4 py-3 rounded-2xl border text-xs font-semibold shadow-xl backdrop-blur-md ${
                  t.tone === 'success'
                    ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-100'
                    : t.tone === 'error'
                    ? 'bg-rose-950/95 border-rose-400/50 text-rose-100'
                    : 'bg-[#120c3c]/95 border-indigo-400/50 text-indigo-100'
                }`}
              >
                {t.message}
              </div>
            ))}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto">
          {loading || !state ? (
            <div className="nexus-glass-card rounded-3xl p-12 text-center text-indigo-700 font-semibold">
              Loading live operational telemetry (SQLite + MongoDB) from Python multi-agent backend...
            </div>
          ) : (
            <>
              {focusedAgent && focusedAgent.tab === activeTab && (() => {
                const matchingLogs = (state.agent_log || []).filter(
                  (l) => l.agent_name === focusedAgent.agentName
                );
                const latestLog = focusedAgent.log || matchingLogs[0];
                return (
                  <div className="nexus-glass-card rounded-2xl p-4 border-l-4 border-l-[#7c3aed] flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-[#5b46f6]">
                          <Bot className="h-3.5 w-3.5" />
                          {focusedAgent.agentName} &middot; Live Decision Reason
                        </span>
                        {latestLog?.order_id && (
                          <span className="font-mono text-xs font-bold text-slate-600">
                            Order {latestLog.order_id}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-[13px] font-semibold text-[#091138]">
                        {latestLog
                          ? latestLog.message
                          : `${focusedAgent.agentName} is active and synchronized across live operations.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFocusedAgent(null)}
                      className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-50 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                );
              })()}

              {/* ============================================================
                  1. EXECUTIVE CONTROL TOWER OVERVIEW (Image 1 Style + Butterfly & Negotiation)
                 ============================================================ */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  {/* Welcome Header + Date/System Online */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#091138]">
                        Welcome, {currentUser.name.split(' ')[0]}!
                      </h1>
                      <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#475580]">
                        Here&apos;s what&apos;s happening across your 6-Agent Enterprise Control Tower today.
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-2.5 rounded-full border border-indigo-200/80 bg-white/90 px-4 py-2 text-xs font-semibold text-[#312e81] shadow-sm">
                      <Calendar className="h-3.5 w-3.5 text-[#5b46f6]" />
                      <span>{nowLabel}</span>
                      <span className="h-3 w-[1px] bg-indigo-200" />
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        System Online
                      </span>
                    </div>
                  </div>

                  {/* 5 Sparkline KPI Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {[
                      {
                        label: 'Total Order Revenue',
                        value: formatINR(state.kpis.revenue),
                        sub: `${state.kpis.total_orders} tracked orders`,
                        color: '#10b981',
                        points: [28, 36, 42, 40, 56, 62, 74],
                        icon: <IndianRupee className="h-4 w-4 text-emerald-600" />,
                        bg: 'bg-emerald-100',
                        target: 'finance',
                      },
                      {
                        label: 'Active Orders',
                        value: String(state.kpis.orders),
                        sub: `${state.kpis.at_risk} at risk`,
                        color: '#7c3aed',
                        points: [18, 25, 22, 34, 38, 45, 52],
                        icon: <Package className="h-4 w-4 text-violet-600" />,
                        bg: 'bg-violet-100',
                        target: 'orders',
                      },
                      {
                        label: 'Active Shipments',
                        value: String(state.kpis.in_transit),
                        sub:
                          delayedShipmentsCount > 0
                            ? `${delayedShipmentsCount} delayed`
                            : 'All routes moving',
                        color: '#2563eb',
                        points: [20, 28, 30, 35, 34, 42, 48],
                        icon: <Truck className="h-4 w-4 text-blue-600" />,
                        bg: 'bg-blue-100',
                        target: 'transport',
                      },
                      {
                        label: 'Inventory Health',
                        value: `${warehouseHealthPct}%`,
                        sub: `${state.kpis.inventory} shortage alert(s)`,
                        color: '#f59e0b',
                        points: [72, 75, 79, 82, 80, 86, warehouseHealthPct],
                        icon: <Boxes className="h-4 w-4 text-amber-600" />,
                        bg: 'bg-amber-100',
                        target: 'inventory',
                      },
                      {
                        label: 'Pending Approvals',
                        value: String(state.kpis.pending),
                        sub: `${state.finance_summary.total_anomalies} finance flags`,
                        color: '#e11d48',
                        points: [2, 4, 3, 5, 4, 6, Math.max(state.kpis.pending, 1)],
                        icon: <AlertTriangle className="h-4 w-4 text-rose-600" />,
                        bg: 'bg-rose-100',
                        target: 'approvals',
                      },
                    ].map((kpi) => (
                      <button
                        key={kpi.label}
                        type="button"
                        onClick={() => setActiveTab(kpi.target)}
                        className="nexus-glass-card rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.bg}`}>
                            {kpi.icon}
                          </span>
                          <MiniSparkline color={kpi.color} points={kpi.points} />
                        </div>
                        <div className="mt-3 text-xs font-semibold text-slate-500">{kpi.label}</div>
                        <div className="mt-0.5 font-display text-xl font-extrabold text-[#091138] tabular-nums">
                          {kpi.value}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-indigo-600">{kpi.sub}</div>
                      </button>
                    ))}
                  </div>

                  {/* Highlighted AI Engines Row: Butterfly Effect AI + Agent Negotiation Engine */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="nexus-glass-card rounded-2xl overflow-hidden flex flex-col justify-between">
                      <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-5 py-3.5 text-white flex items-center justify-between">
                        <span className="font-display text-sm font-bold flex items-center gap-2">
                          <GitBranch className="h-4 w-4 text-sky-200" />
                          Enterprise Butterfly Effect AI
                        </span>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold">
                          4-Tier Ripple Simulator
                        </span>
                      </div>
                      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                          Inject supplier delays, material shortages, demand surges, or corridor disruptions to trace cascading Tier 1–4 impacts across live orders, stock buffers, capacity lines, and revenue at risk.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('butterfly')}
                          className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <span>Open Butterfly Effect AI</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="nexus-glass-card rounded-2xl overflow-hidden flex flex-col justify-between">
                      <div className="bg-gradient-to-r from-[#5b46f6] via-[#4f46e5] to-[#0ea5e9] px-5 py-3.5 text-white flex items-center justify-between">
                        <span className="font-display text-sm font-bold flex items-center gap-2">
                          <Scale className="h-4 w-4 text-sky-200" />
                          Multi-Agent Negotiation Engine
                        </span>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold">
                          {(state.negotiations || []).length} Saved Sessions
                        </span>
                      </div>
                      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                          Run 4-round Offer &rarr; Counter-Offer &rarr; Concession &rarr; Consensus negotiations across all 5 domain agents weighted by Cost, Speed, Reliability &amp; CO₂ before human approval.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('negotiate')}
                          className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <span>Open Negotiation Engine</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Middle Row: Live Map + Department Incident Status (Image 1) + AI Agents Status */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                    <div className="xl:col-span-5">
                      <LiveOperationsMap
                        warehouseHealthPct={warehouseHealthPct}
                        activeShipments={activeShipments.length}
                        delayedCount={delayedShipmentsCount}
                        latestEta={latestShipment?.eta_date || 'On Schedule'}
                        latestVendor={latestShipment?.vendor_name || 'Bharat Forge Metals'}
                        onNavigate={(dest) => setActiveTab(dest)}
                      />
                    </div>

                    <div className="xl:col-span-4 nexus-glass-card rounded-2xl overflow-hidden flex flex-col">
                      <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-4 py-3 text-white flex items-center justify-between">
                        <span className="font-display text-xs font-bold flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-sky-200" />
                          Department Readiness Status
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('agents')}
                          className="text-[11px] font-bold text-indigo-100 hover:text-white cursor-pointer"
                        >
                          View Details &rarr;
                        </button>
                      </div>
                      <div className="p-4 space-y-3 flex-1 flex flex-col justify-center">
                        {['Operations', 'Finance', 'Inventory', 'Procurement', 'Transport'].map(
                          (dept) => {
                            const pct = Math.max(0, Math.min(100, Number(deptHealth[dept] ?? 100)));
                            return (
                              <button
                                key={dept}
                                type="button"
                                onClick={() => setActiveTab(dept.toLowerCase())}
                                className="w-full flex items-center gap-2.5 text-left hover:bg-indigo-50/60 rounded-lg p-1 transition cursor-pointer"
                              >
                                <span className="w-24 text-xs font-bold text-[#091138]">{dept}</span>
                                <div className="flex-1 h-2.5 rounded-full bg-indigo-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#2563eb]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="w-10 text-right font-mono text-[11px] font-bold text-[#5b46f6]">
                                  {pct}%
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div className="xl:col-span-3 nexus-glass-card rounded-2xl p-4 flex flex-col justify-between">
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-[#7c3aed]" />
                          6 AI Agents Live
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('agents')}
                          className="text-[11px] font-bold text-[#4f46e5] hover:underline cursor-pointer"
                        >
                          Trace &rarr;
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {[
                          { name: 'Inventory Agent', desc: 'BOM & burn-rate', tab: 'inventory' },
                          { name: 'Procurement Agent', desc: 'Quotes & split-order', tab: 'procurement' },
                          { name: 'Transport Agent', desc: 'Fleet & corridor CO₂', tab: 'transport' },
                          { name: 'Finance Agent', desc: 'Z-score & >15% audit', tab: 'finance' },
                          { name: 'Operations Agent', desc: '2-line EDD & QA', tab: 'operations' },
                          { name: 'Orchestrator Agent', desc: 'Consensus & gates', tab: 'agents' },
                        ].map((ag) => (
                          <button
                            key={ag.name}
                            type="button"
                            onClick={() => redirectToAgent(ag.tab, ag.name)}
                            className="w-full flex items-center justify-between rounded-xl border border-indigo-100 bg-white/85 px-3 py-1.5 text-left hover:bg-indigo-50 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-bold text-[#091138] truncate">
                                {ag.name}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">{ag.desc}</div>
                            </div>
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700">
                              Active
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Operations Chart + AI Copilot Q&A + Executive Briefing */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-5 nexus-glass-card rounded-2xl p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <h2 className="font-display text-sm font-bold text-[#091138]">
                            Operations Pipeline Trend
                          </h2>
                          <div className="mt-1 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-blue-600" /> Orders
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-violet-600" /> Deliveries
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Production
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 rounded-full bg-indigo-50 p-1">
                          {['7D', '30D', '90D', '1Y'].map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setChartRange(r)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                chartRange === r
                                  ? 'bg-[#5b46f6] text-white shadow-sm'
                                  : 'text-slate-600 hover:text-[#091138]'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                      <OperationsMultiLineChart
                        range={chartRange}
                        ordersBoost={state.kpis.total_orders}
                        shipmentsBoost={state.shipments.length}
                      />
                    </div>

                    {/* Grounded AI Copilot Q&A */}
                    <div className="lg:col-span-4 nexus-glass-card rounded-2xl p-5 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-sm font-bold text-[#091138] flex items-center gap-1.5">
                            <Bot className="h-4 w-4 text-[#7c3aed]" />
                            NEXUS AI Operations Copilot
                          </h2>
                          <span className="text-[10.5px] font-bold text-indigo-600">
                            Grounded Telemetry
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Ask about stock shortages, pending approvals, delayed orders, or ROI savings.
                        </p>
                      </div>

                      <form onSubmit={handleAskCopilot} className="flex gap-2">
                        <input
                          type="text"
                          value={copilotQuery}
                          onChange={(e) => setCopilotQuery(e.target.value)}
                          placeholder="e.g. Which orders or materials are at risk?"
                          className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={copilotBusy}
                          className="nexus-purple-btn rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>

                      <div className="flex flex-wrap gap-1.5">
                        {['Stock shortages?', 'Pending approvals?', 'Order SLA risk?', 'ROI savings?'].map(
                          (q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => setCopilotQuery(q)}
                              className="rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1 text-[10.5px] font-semibold text-[#4f46e5] hover:bg-indigo-100 cursor-pointer"
                            >
                              {q}
                            </button>
                          )
                        )}
                      </div>

                      {copilotReply && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/75 p-3 text-xs space-y-1">
                          <div className="flex justify-between text-[10px] font-bold text-[#5b46f6] uppercase">
                            <span>Copilot Answer</span>
                            <span>Mode: {copilotReply.mode}</span>
                          </div>
                          <p className="text-[#091138] leading-relaxed">{copilotReply.answer}</p>
                        </div>
                      )}
                    </div>

                    {/* Executive Briefing Robot Card */}
                    <div className="lg:col-span-3 nexus-cta-dark-card relative overflow-hidden rounded-2xl p-5 text-white flex flex-col justify-between">
                      <img
                        src="/assets/nexus-robot.png"
                        alt="NEXUS OPS AI Enterprise Partner"
                        className="pointer-events-none absolute -right-4 bottom-0 h-44 w-auto object-contain opacity-85"
                      />
                      <div className="relative z-10 max-w-[85%]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                          Engine: {state.ai_summary.mode}
                        </span>
                        <h3 className="mt-2 font-display text-base font-extrabold leading-tight">
                          Executive Briefing
                        </h3>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-indigo-100/90">
                          {state.ai_summary.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="relative z-10 mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#091138] shadow-md hover:bg-indigo-50 cursor-pointer"
                      >
                        Manage Orders &rarr;
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  2. BUTTERFLY EFFECT AI TAB
                 ============================================================ */}
              {activeTab === 'butterfly' && (
                <ButterflyEffectPanel
                  state={state}
                  onStateUpdate={(next) => setState(next)}
                  onLaunchNegotiation={(seed) => {
                    setNegSeed(seed);
                    setActiveTab('negotiate');
                  }}
                  pushToast={pushToast}
                />
              )}

              {/* ============================================================
                  3. MULTI-AGENT NEGOTIATION ENGINE TAB
                 ============================================================ */}
              {activeTab === 'negotiate' && (
                <NegotiationEnginePanel
                  state={state}
                  initialSeed={negSeed}
                  onStateUpdate={(next) => setState(next)}
                  onGoToApprovals={() => setActiveTab('approvals')}
                  pushToast={pushToast}
                />
              )}

              {/* ============================================================
                  4. ORCHESTRATOR BRAIN & AUDIT CENTER TAB
                 ============================================================ */}
              {activeTab === 'agents' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 nexus-cta-dark-card rounded-3xl p-6 text-white flex flex-col items-center justify-center">
                      <h2 className="font-display text-base font-bold mb-1">
                        Orchestrator Multi-Agent Neural Mesh
                      </h2>
                      <p className="text-xs text-indigo-200/80 mb-3 text-center">
                        Click any specialist agent node to open its department intelligence console
                      </p>
                      <AgentOrbitHubSvg
                        onSelectAgent={(dest, agentName) =>
                          redirectToAgent(dest, agentName || 'Orchestrator Agent')
                        }
                      />
                    </div>

                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {[
                        {
                          name: 'Inventory Agent',
                          role: 'BOM Explosion & EWMA Forecasting',
                          detail:
                            'Computes Required = BOM × Qty, Available = On Hand − Reserved, predicts stockouts, and sends shortages to Procurement.',
                          tab: 'inventory',
                        },
                        {
                          name: 'Procurement Agent',
                          role: 'Urgency Scoring & Split Sourcing',
                          detail:
                            'Compares vendor quotes on cost, lead time, MOQ & reliability, evaluates split-orders, and prepares PO approvals.',
                          tab: 'procurement',
                        },
                        {
                          name: 'Transport Agent',
                          role: 'Corridor Milk-Run & Delay Cascade',
                          detail:
                            'Groups POs into shipments, sizes vehicles/trips, optimizes regional corridors, and triggers backup re-sourcing on delays.',
                          tab: 'transport',
                        },
                        {
                          name: 'Finance Agent',
                          role: 'Invoice Audit & Z-Score Outliers',
                          detail:
                            'Blocks duplicate invoices, >15% price variances, and >30d overdue payables behind mandatory human holds.',
                          tab: 'finance',
                        },
                        {
                          name: 'Operations Agent',
                          role: '2-Line EDD Capacity & QA Dispatch',
                          detail:
                            'Enforces material arrival before production, tracks 2-line floor queues, QA checks, and customer dispatches.',
                          tab: 'operations',
                        },
                        {
                          name: 'Orchestrator Agent',
                          role: 'Central AI Brain & Negotiation Mediator',
                          detail:
                            'Coordinates inter-agent Propose-Critique-Negotiate consensus inside atomic SQLite transactions with human governance.',
                          tab: 'negotiate',
                        },
                      ].map((card) => {
                        const latestCardLog = (state.agent_log || []).find(
                          (l) => l.agent_name === card.name
                        );
                        return (
                          <div
                            key={card.name}
                            onClick={() => redirectToAgent(card.tab, card.name, latestCardLog)}
                            className="nexus-glass-card rounded-2xl p-4 flex flex-col justify-between cursor-pointer hover:border-indigo-300 transition-colors"
                          >
                            <div>
                              <div className="flex items-center justify-between">
                                <span className="font-display text-sm font-bold text-[#091138]">
                                  {card.name}
                                </span>
                                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  Active
                                </span>
                              </div>
                              <div className="text-[11px] font-bold text-[#5b46f6] mt-0.5">
                                {card.role}
                              </div>
                              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                                {card.detail}
                              </p>
                              {latestCardLog && (
                                <div className="mt-2 rounded-lg bg-indigo-50/75 border border-indigo-100 px-2.5 py-1.5 text-[11px] text-[#312e81]">
                                  <span className="font-bold">
                                    Latest ({latestCardLog.order_id || latestCardLog.action}):{' '}
                                  </span>
                                  {latestCardLog.message}
                                </div>
                              )}
                            </div>
                            <span className="mt-3 text-left text-xs font-bold text-[#4f46e5]">
                              Open Console &rarr;
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Agent Activity & Audit Center (Search, Filter, Sort, Pagination, Export, Detail Modal) */}
                  <div className="nexus-glass-card rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138]">
                          Agent Activity &amp; Audit Center ({filteredAgentLogs.length} events)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Click any event to inspect Input JSON, Output JSON, Error Details &amp; Decision Classification.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAgentSortAsc((p) => !p)}
                          className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer"
                        >
                          Sort: {agentSortAsc ? 'Oldest First' : 'Newest First'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportCsv(
                              'nexus-agent-audit.csv',
                              ['ID', 'Timestamp', 'Agent', 'Order', 'Action', 'Status', 'Message'],
                              filteredAgentLogs.map((l) => [
                                l.id,
                                l.created_at,
                                `"${l.agent_name}"`,
                                l.order_id || '',
                                l.action,
                                l.status,
                                `"${String(l.message || '').replace(/"/g, '""')}"`,
                              ])
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export CSV
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={agentSearch}
                        onChange={(e) => {
                          setAgentSearch(e.target.value);
                          setAgentPage(1);
                        }}
                        placeholder="Search order ID, action, or reasoning..."
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      />
                      <select
                        value={agentStatusFilter}
                        onChange={(e) => {
                          setAgentStatusFilter(e.target.value);
                          setAgentPage(1);
                        }}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="ALL">All Execution Statuses</option>
                        <option value="success">Success</option>
                        <option value="warning">Warning</option>
                        <option value="error">Error</option>
                      </select>
                      <div className="flex flex-wrap gap-1">
                        {distinctAgents.map((ag) => (
                          <button
                            key={ag}
                            type="button"
                            onClick={() => {
                              setAgentFilter(ag);
                              setAgentPage(1);
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              agentFilter === ag
                                ? 'bg-[#5b46f6] text-white'
                                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                            }`}
                          >
                            {ag.replace(' Agent', '')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pr-3">Time</th>
                            <th className="py-2.5 pr-3">Agent</th>
                            <th className="py-2.5 pr-3">Order</th>
                            <th className="py-2.5 pr-3">Action</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5 pr-3">Decision &amp; Telemetry</th>
                            <th className="py-2.5 text-right">Inspect</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50">
                          {pagedAgentLogs.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-slate-500">
                                No agent events match your filters.
                              </td>
                            </tr>
                          ) : (
                            pagedAgentLogs.map((log) => (
                              <tr
                                key={log.id}
                                onClick={() => setInspectedLog(log)}
                                className="hover:bg-indigo-50/70 align-top cursor-pointer transition-colors"
                              >
                                <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                  {log.created_at}
                                </td>
                                <td className="py-2.5 pr-3 font-bold text-[#4f46e5] whitespace-nowrap">
                                  {log.agent_name}
                                </td>
                                <td className="py-2.5 pr-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                  {log.order_id || '—'}
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600">
                                  {log.action}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${statusBadgeClass(
                                      log.level || log.status
                                    )}`}
                                  >
                                    {log.status}
                                  </span>
                                </td>
                                <td className="py-2.5 text-slate-700 max-w-lg">{log.message}</td>
                                <td className="py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectedLog(log);
                                    }}
                                    className="rounded-lg border border-indigo-200 bg-white p-1.5 text-[#5b46f6] hover:bg-indigo-50 cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Controls */}
                    <div className="flex items-center justify-between pt-2 border-t border-indigo-100 text-xs">
                      <span className="text-slate-500">
                        Page {agentPage} of {totalAgentPages}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={agentPage <= 1}
                          onClick={() => setAgentPage((p) => Math.max(1, p - 1))}
                          className="rounded-lg border border-indigo-200 bg-white px-3 py-1 font-semibold disabled:opacity-45 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={agentPage >= totalAgentPages}
                          onClick={() => setAgentPage((p) => Math.min(totalAgentPages, p + 1))}
                          className="rounded-lg border border-indigo-200 bg-white px-3 py-1 font-semibold disabled:opacity-45 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  5. ENTERPRISE ORDER MANAGEMENT TAB (With Full Lifecycle Inspector)
                 ============================================================ */}
              {activeTab === 'orders' && (
                <div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                          <Plus className="h-4 w-4 text-[#7c3aed]" />
                          Place New Customer Order (Triggers Full 6-Agent Workflow)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Validates fields, generates Order ID, reserves BOM stock, scores vendors, schedules transport &amp; routes approvals in SQLite.
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={handleOrderSubmit}
                      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end"
                    >
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Catalog (5 Industrial SKUs)
                        </label>
                        <select
                          value={productId}
                          onChange={(e) => setProductId(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-medium text-[#091138]"
                        >
                          {state.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.id} &ndash; {p.name} ({formatINR(p.unit_price)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Quantity (1–10,000)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          required
                          value={qty}
                          onChange={(e) => setQty(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-mono font-semibold text-[#091138]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Delivery Deadline
                        </label>
                        <input
                          type="date"
                          required
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm font-mono text-[#091138]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Delivery Place
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Chennai"
                          value={deliveryPlace}
                          onChange={(e) => setDeliveryPlace(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm text-[#091138]"
                        />
                      </div>

                      <div>
                        <button
                          type="submit"
                          disabled={busyAction === 'create_order'}
                          className="nexus-purple-btn w-full rounded-xl py-2.5 px-4 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
                        >
                          {busyAction === 'create_order' ? 'Orchestrating...' : 'Place Order'}
                        </button>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Customer Organization
                        </label>
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
                        />
                      </div>
                    </form>

                    {orderError && (
                      <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                        {orderError}
                      </div>
                    )}

                    <DeliveryMapPicker
                      deliveryPlace={deliveryPlace}
                      selectedLocation={selectedLocation}
                      factoryHub={state.geo?.factory_hub}
                      vendors={state.geo?.vendors}
                      onLocationChange={(loc) => {
                        setSelectedLocation(loc);
                        setDeliveryPlace(loc.name);
                        setOrderError('');
                      }}
                      onError={(msg) => pushToast(msg, 'error')}
                    />
                  </div>

                  {/* Order Cards + Complete Lifecycle View */}
                  <div className="space-y-4">
                    {state.orders.map((o) => {
                      const isExpanded = expandedOrderId === o.id;
                      const orderPOs = state.purchase_orders.filter((p) => p.order_id === o.id);
                      const orderShips = state.shipments.filter((s) => s.order_id === o.id);
                      const orderAps = state.approvals.filter((a) => a.order_id === o.id);
                      const orderTraces = state.agent_log.filter((l) => l.order_id === o.id);

                      return (
                        <div key={o.id} className="nexus-glass-card rounded-2xl p-5 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-extrabold text-[#5b46f6]">
                                  {o.id}
                                </span>
                                <span className="font-display text-base font-bold text-[#091138]">
                                  {o.product_name} ({o.product_id})
                                </span>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(
                                    o.status
                                  )}`}
                                >
                                  {o.status.replace('_', ' ').toUpperCase()}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-3.5 text-xs text-slate-600">
                                <span>
                                  Customer: <strong className="text-[#091138]">{o.customer_name}</strong>
                                </span>
                                <span>
                                  Qty: <strong className="font-mono text-[#091138]">{o.qty}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 text-[#7c3aed]" />
                                  <strong className="text-[#091138]">{o.delivery_place}</strong>
                                </span>
                                <span>
                                  Deadline: <strong className="font-mono text-[#091138]">{o.due_date}</strong>
                                </span>
                                <span>
                                  Slack:{' '}
                                  <strong
                                    className={`font-mono ${
                                      o.slack_days < 0 ? 'text-rose-600' : 'text-emerald-600'
                                    }`}
                                  >
                                    {o.slack_days >= 0 ? `+${o.slack_days}d` : `${o.slack_days}d`}
                                  </strong>
                                </span>
                                <span>
                                  Value:{' '}
                                  <strong className="font-mono text-emerald-700">
                                    {formatINR(o.total_value)}
                                  </strong>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                                className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                              >
                                {isExpanded ? 'Hide Lifecycle Trace' : 'Inspect Lifecycle & Trace'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNegSeed({ orderId: o.id, preset: 'balanced' });
                                  setActiveTab('negotiate');
                                }}
                                className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-[#6d28d9] hover:bg-violet-100 cursor-pointer"
                              >
                                Negotiate
                              </button>

                              {o.status === 'pending_approval' && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('approvals')}
                                  className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                                >
                                  Review Approval &rarr;
                                </button>
                              )}
                              {(o.status === 'in_transit' ||
                                o.status === 'at_risk' ||
                                o.status === 'procurement_approved') && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdvanceOrder(o.id, 'receive_materials')}
                                  disabled={busyAction === `advance_${o.id}`}
                                  className="nexus-purple-btn rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                                >
                                  Mark Materials Arrived &amp; Start Production
                                </button>
                              )}
                              {o.status === 'in_production' && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdvanceOrder(o.id, 'complete_production')}
                                  disabled={busyAction === `advance_${o.id}`}
                                  className="rounded-xl bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                                >
                                  Complete Production (100%)
                                </button>
                              )}
                              {o.status === 'production_completed' && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdvanceOrder(o.id, 'quality_check')}
                                  disabled={busyAction === `advance_${o.id}`}
                                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                                >
                                  Pass Quality Check
                                </button>
                              )}
                              {(o.status === 'quality_checked' ||
                                o.status === 'production_completed') && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdvanceOrder(o.id, 'dispatch_order')}
                                  disabled={busyAction === `advance_${o.id}`}
                                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                                >
                                  Create Final Dispatch
                                </button>
                              )}
                              {o.status === 'dispatched' && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdvanceOrder(o.id, 'confirm_delivery')}
                                  disabled={busyAction === `advance_${o.id}`}
                                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                                >
                                  Confirm Customer Delivery &rarr; Complete
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 7-Stage Stepper */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                            {SEVEN_STAGES.map((stage, idx) => {
                              const stageNum = idx + 1;
                              const done = o.stage_index > stageNum || o.status === 'completed';
                              const current = o.stage_index === stageNum && o.status !== 'completed';
                              return (
                                <div
                                  key={stage}
                                  className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                                    done
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                      : current
                                      ? 'bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] border-indigo-400 text-white shadow-sm'
                                      : 'bg-slate-50/80 border-slate-200/80 text-slate-400'
                                  }`}
                                >
                                  {stage}
                                </div>
                              );
                            })}
                          </div>

                          {/* Production & Dispatch Row */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-xl border border-indigo-100 bg-white/85 p-3 flex items-center gap-3.5">
                              <CircularGauge
                                percent={o.production_progress}
                                color={o.production_progress >= 100 ? '#10b981' : '#6366f1'}
                                label="Prod"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-bold text-[#091138]">
                                  Manufacturing Schedule ({o.production_days}d cycle)
                                </div>
                                <div className="mt-1 text-slate-600">
                                  Start:{' '}
                                  <span className="font-mono font-semibold">
                                    {o.production_start_date || 'Awaiting Materials'}
                                  </span>{' '}
                                  &middot; Finish:{' '}
                                  <span className="font-mono font-semibold">
                                    {o.expected_completion_date || 'TBD'}
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] text-slate-500">
                                  Linked POs: <strong>{o.po_count}</strong> &middot; Inbound Shipments:{' '}
                                  <strong>{o.shipment_count}</strong>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-xl border border-indigo-100 bg-white/85 p-3 flex flex-col justify-center">
                              <div className="font-bold text-[#091138] flex items-center gap-1.5">
                                <Truck className="h-3.5 w-3.5 text-[#5b46f6]" />
                                Finished-Goods Dispatch Manifest
                              </div>
                              {o.dispatch ? (
                                <div className="mt-1 space-y-0.5 text-slate-600">
                                  <div>
                                    <span className="font-mono font-bold text-[#5b46f6]">
                                      {o.dispatch.id}
                                    </span>{' '}
                                    &middot; {o.dispatch.vehicle_type} ({o.dispatch.carrier})
                                  </div>
                                  <div>
                                    To: <strong>{o.dispatch.delivery_place}</strong> &middot; ETA:{' '}
                                    <strong className="font-mono">{o.dispatch.customer_eta}</strong> &middot;{' '}
                                    <span className="font-bold text-emerald-700">
                                      {o.dispatch.status}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="mt-1 text-slate-500">
                                  Dispatch vehicle assigned automatically after QA completion.
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Expandable Complete Order Lifecycle Trace */}
                          {isExpanded && (
                            <div className="rounded-2xl border border-indigo-200 bg-[#f6f8ff] p-4 space-y-3 text-xs">
                              <div className="font-display font-bold text-[#091138]">
                                Complete Order Lifecycle Trace ({o.id})
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="rounded-xl bg-white p-3 border border-indigo-100">
                                  <div className="font-bold text-[#5b46f6] mb-1">
                                    Purchase Orders ({orderPOs.length})
                                  </div>
                                  {orderPOs.length === 0 ? (
                                    <div className="text-slate-500">Covered 100% from stock.</div>
                                  ) : (
                                    orderPOs.map((p) => (
                                      <div key={p.id} className="text-[11px] py-0.5">
                                        <strong>{p.id}</strong>: {p.qty} &times; {p.material_code} via{' '}
                                        {p.vendor_name} ({p.status})
                                      </div>
                                    ))
                                  )}
                                </div>
                                <div className="rounded-xl bg-white p-3 border border-indigo-100">
                                  <div className="font-bold text-[#5b46f6] mb-1">
                                    Inbound Shipments ({orderShips.length})
                                  </div>
                                  {orderShips.length === 0 ? (
                                    <div className="text-slate-500">No inbound shipments required.</div>
                                  ) : (
                                    orderShips.map((s) => (
                                      <div key={s.id} className="text-[11px] py-0.5">
                                        <strong>{s.id}</strong>: {s.status} (ETA {s.eta_date})
                                      </div>
                                    ))
                                  )}
                                </div>
                                <div className="rounded-xl bg-white p-3 border border-indigo-100">
                                  <div className="font-bold text-[#5b46f6] mb-1">
                                    Approvals ({orderAps.length})
                                  </div>
                                  {orderAps.length === 0 ? (
                                    <div className="text-slate-500">No approvals required.</div>
                                  ) : (
                                    orderAps.map((a) => (
                                      <div key={a.id} className="text-[11px] py-0.5">
                                        <strong>{a.id}</strong>: {a.status} ({formatINR(a.amount)})
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                              <div className="rounded-xl bg-white p-3 border border-indigo-100 max-h-40 overflow-y-auto space-y-1">
                                <div className="font-bold text-[#091138]">
                                  Inter-Agent Execution Trace ({orderTraces.length})
                                </div>
                                {orderTraces.map((tr) => (
                                  <div key={tr.id} className="text-[11px] text-slate-600">
                                    <span className="font-bold text-[#5b46f6]">{tr.agent_name}</span>{' '}
                                    [{tr.action}]: {tr.message}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ============================================================
                  6-10. DEPARTMENT INTELLIGENCE DASHBOARDS
                 ============================================================ */}
              {activeTab === 'inventory' && (
                <InventoryDashboard
                  state={state}
                  statusBadgeClass={statusBadgeClass}
                  redirectToAgent={redirectToAgent}
                  onNavigateTab={setActiveTab}
                  onRefreshState={fetchState}
                  onPrefillProcurement={(materialCode, qty) =>
                    setProcPrefill({ materialCode, qty })
                  }
                  pushToast={pushToast}
                />
              )}

              {activeTab === 'procurement' && (
                <ProcurementDashboard
                  state={state}
                  statusBadgeClass={statusBadgeClass}
                  prefill={procPrefill}
                  onNavigateTab={setActiveTab}
                  onLaunchNegotiation={(seed) => {
                    setNegSeed(seed);
                    setActiveTab('negotiate');
                  }}
                  onRefreshState={fetchState}
                  pushToast={pushToast}
                />
              )}

              {activeTab === 'transport' && (
                <TransportDashboard
                  state={state}
                  statusBadgeClass={statusBadgeClass}
                  onRefreshState={fetchState}
                  pushToast={pushToast}
                />
              )}

              {activeTab === 'finance' && (
                <FinanceDashboard
                  state={state}
                  statusBadgeClass={statusBadgeClass}
                  onRefreshState={fetchState}
                  pushToast={pushToast}
                />
              )}

              {activeTab === 'operations' && (
                <OperationsDashboard
                  state={state}
                  opsTasks={opsTasks}
                  statusBadgeClass={statusBadgeClass}
                  onNavigateTab={setActiveTab}
                  onRefreshState={fetchState}
                  pushToast={pushToast}
                />
              )}

              {/* ============================================================
                  11. HUMAN APPROVAL CENTER (With AI Decision Brief & Debate)
                 ============================================================ */}
              {activeTab === 'approvals' && (
                <div className="space-y-5">
                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                        <ShieldAlert className="h-5 w-5 text-[#7c3aed]" />
                        Human-in-the-Loop Approval Center ({pendingApprovals.length} Pending)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Inspect rule-based guardrails, multi-agent debate rounds, estimated costs &amp; risks before authorizing.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-600">Reviewer:</label>
                      <input
                        type="text"
                        value={managerName}
                        onChange={(e) => setManagerName(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-[#091138]"
                      />
                    </div>
                  </div>

                  {pendingApprovals.length === 0 ? (
                    <div className="nexus-glass-card rounded-2xl p-8 text-center">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                      <h3 className="mt-2 font-display text-lg font-bold text-[#091138]">
                        All Approvals Cleared
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Place a high-value order, run Agent Negotiation, or simulate a shipment delay to generate a new approval request.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {pendingApprovals.map((ap) => {
                        const brief = ap.metadata?.decision_brief;
                        const debate = ap.metadata?.debate || [];
                        const conf = ap.metadata?.confidence_score;
                        return (
                          <div
                            key={ap.id}
                            className="nexus-glass-card rounded-2xl p-5 space-y-4 border-l-4 border-l-[#7c3aed]"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-extrabold text-[#5b46f6]">
                                    {ap.id}
                                  </span>
                                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10.5px] font-bold text-indigo-700 uppercase">
                                    {ap.entity_type.replace('_', ' ')}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${statusBadgeClass(
                                      ap.risk_level
                                    )}`}
                                  >
                                    {ap.risk_level} risk
                                  </span>
                                  {ap.status === 'changes_requested' && (
                                    <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                                      CHANGES REQUESTED
                                    </span>
                                  )}
                                  {conf && (
                                    <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10.5px] font-bold text-sky-700">
                                      Consensus Score: {conf}%
                                    </span>
                                  )}
                                  {ap.order_id && (
                                    <span className="font-mono text-xs text-slate-500">
                                      Order {ap.order_id}
                                    </span>
                                  )}
                                </div>
                                <h3 className="mt-1 font-display text-base font-bold text-[#091138]">
                                  {ap.title}
                                </h3>
                                <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-3xl">
                                  {ap.summary}
                                </p>
                              </div>
                              <div className="text-right">
                                <div className="text-[11px] font-semibold text-slate-500">
                                  Financial Exposure
                                </div>
                                <div className="font-display text-xl font-extrabold font-mono text-[#091138]">
                                  {formatINR(ap.amount)}
                                </div>
                              </div>
                            </div>

                            {/* AI Decision Brief & Debate Transparency */}
                            {(brief || debate.length > 0) && (
                              <div className="rounded-xl border border-indigo-100 bg-[#f6f8ff] p-3.5 space-y-2 text-xs">
                                {brief && (
                                  <div>
                                    <div className="flex items-center justify-between text-[10.5px] font-bold text-[#5b46f6]">
                                      <span>AI Decision Brief ({brief.mode || 'deterministic'})</span>
                                      <span>Rule Trigger: Policy Threshold &gt;₹50,000 / SLA Risk</span>
                                    </div>
                                    <div className="font-bold text-[#091138] mt-0.5">
                                      {brief.headline}
                                    </div>
                                    <div className="text-slate-600 mt-0.5">{brief.rationale}</div>
                                  </div>
                                )}
                                {debate.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-indigo-100">
                                    {debate.map((d, i) => (
                                      <div key={i} className="rounded-lg bg-white p-2 border border-indigo-100">
                                        <div className="font-bold text-[11px] text-[#091138]">
                                          {d.agent} <span className="text-[#5b46f6]">[{d.stance}]</span>
                                        </div>
                                        <div className="text-[10.5px] text-slate-600 mt-0.5">
                                          {d.note}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-indigo-100">
                              <input
                                type="text"
                                placeholder="Reviewer audit comment..."
                                value={approvalNotes[ap.id] || ''}
                                onChange={(e) =>
                                  setApprovalNotes((prev) => ({
                                    ...prev,
                                    [ap.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-[200px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                              />

                              {ap.alt_vendors && ap.alt_vendors.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={selectedAltVendor[ap.id] || ''}
                                    onChange={(e) =>
                                      setSelectedAltVendor((prev) => ({
                                        ...prev,
                                        [ap.id]: e.target.value,
                                      }))
                                    }
                                    className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#091138]"
                                  >
                                    <option value="">Swap vendor...</option>
                                    {ap.alt_vendors.map((v) => (
                                      <option key={v.vendor_id} value={v.vendor_id}>
                                        {v.vendor_name} ({formatINR(v.unit_price)} &middot;{' '}
                                        {v.lead_days}d)
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={busyAction === `ap_${ap.id}`}
                                    onClick={() => void handleDecideApproval(ap.id, 'change_vendor')}
                                    className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                  >
                                    Change Vendor
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                disabled={busyAction === `ap_${ap.id}`}
                                onClick={() => void handleDecideApproval(ap.id, 'approve')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </button>

                              <button
                                type="button"
                                disabled={busyAction === `ap_${ap.id}`}
                                onClick={() => void handleDecideApproval(ap.id, 'request_changes')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-800 cursor-pointer"
                              >
                                <MessageSquareWarning className="h-3.5 w-3.5" />
                                Request Changes
                              </button>

                              <button
                                type="button"
                                disabled={busyAction === `ap_${ap.id}`}
                                onClick={() => void handleDecideApproval(ap.id, 'reject')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-4 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* MongoDB Department Approval Requests */}
                  {mongoApprovals.filter((m) => !m.sqlite_approval_id).length > 0 && (
                    <div className="nexus-glass-card rounded-2xl p-5">
                      <h3 className="font-display text-sm font-bold text-[#091138] mb-3">
                        Department Approval Requests (MongoDB)
                      </h3>
                      <div className="space-y-2.5">
                        {mongoApprovals
                          .filter((m) => !m.sqlite_approval_id)
                          .map((m) => (
                            <div
                              key={m.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white/90 px-4 py-3 text-xs"
                            >
                              <div>
                                <span className="font-mono font-bold text-[#5b46f6] mr-2">
                                  {m.entity_id}
                                </span>
                                <span className="font-bold text-[#091138]">{m.title}</span>
                                <span
                                  className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                                    m.status
                                  )}`}
                                >
                                  {m.status}
                                </span>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {m.summary} &bull; Amount: {formatINR(m.amount)}
                                </div>
                              </div>
                              {m.status === 'pending' || m.status === 'changes_requested' ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busyAction === `map_${m.id}`}
                                    onClick={() => void handleMongoApprovalDecision(m.id, 'approve')}
                                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction === `map_${m.id}`}
                                    onClick={() => void handleMongoApprovalDecision(m.id, 'reject')}
                                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500">
                                  Decided by {m.decided_by} ({m.decided_at})
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Audit Trail of Decided Approvals */}
                  {decidedApprovals.length > 0 && (
                    <div className="nexus-glass-card rounded-2xl p-5">
                      <h3 className="font-display text-sm font-bold text-[#091138] mb-3">
                        Completed Approval Audit History ({decidedApprovals.length})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-indigo-100 text-[11px] uppercase tracking-wider text-slate-500">
                              <th className="py-2 pr-3">ID</th>
                              <th className="py-2 pr-3">Title</th>
                              <th className="py-2 pr-3 text-right">Amount</th>
                              <th className="py-2 pr-3">Decision</th>
                              <th className="py-2 pr-3">Decided By</th>
                              <th className="py-2">Note / Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-indigo-50">
                            {decidedApprovals.map((ap) => (
                              <tr key={ap.id}>
                                <td className="py-2.5 pr-3 font-mono font-bold text-[#5b46f6]">
                                  {ap.id}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-[#091138]">
                                  {ap.title}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-mono">
                                  {formatINR(ap.amount)}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${statusBadgeClass(
                                      ap.status
                                    )}`}
                                  >
                                    {ap.status}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-medium">{ap.decided_by || '—'}</td>
                                <td className="py-2.5 text-slate-500">
                                  {ap.decision_note || '—'} ({ap.decided_at})
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================
                  12. REPORTS, ROI METRICS & AI GOVERNANCE DOCS TAB
                 ============================================================ */}
              {activeTab === 'reports' && (
                <div className="space-y-5">
                  {/* ROI Banner */}
                  {state.roi_metrics && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                      {[
                        {
                          label: 'Est. Cost Saved',
                          val: formatINR(state.roi_metrics.estimated_cost_saved_rs),
                        },
                        {
                          label: 'Procurement Savings',
                          val: formatINR(state.roi_metrics.procurement_savings_rs),
                        },
                        {
                          label: 'Corridor Freight Saved',
                          val: formatINR(state.roi_metrics.freight_savings_rs),
                        },
                        {
                          label: 'Anomalies Blocked',
                          val: formatINR(state.roi_metrics.anomalies_blocked_rs),
                        },
                        {
                          label: 'Projected On-Time SLA',
                          val: `${state.roi_metrics.projected_on_time_sla_pct}%`,
                        },
                      ].map((m) => (
                        <div key={m.label} className="nexus-glass-card rounded-2xl p-4">
                          <div className="text-xs font-semibold text-slate-500">{m.label}</div>
                          <div className="mt-1 font-display text-xl font-extrabold text-[#5b46f6]">
                            {m.val}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-[#091138]">
                        Export Enterprise Operational Reports (CSV)
                      </h2>
                      <p className="text-xs text-slate-600">
                        Download live SQLite operational snapshots for executive audit or offline analysis.
                      </p>
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            exportCsv(
                              'nexus-orders.csv',
                              ['OrderID', 'Product', 'Qty', 'Customer', 'Place', 'DueDate', 'Status', 'Value'],
                              state.orders.map((o) => [
                                o.id,
                                o.product_id,
                                o.qty,
                                `"${o.customer_name}"`,
                                `"${o.delivery_place}"`,
                                o.due_date,
                                o.status,
                                o.total_value,
                              ])
                            )
                          }
                          className="nexus-purple-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export Orders CSV
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportCsv(
                              'nexus-inventory.csv',
                              ['Code', 'Name', 'OnHand', 'Reserved', 'Available', 'SafetyStock', 'Status'],
                              state.inventory.map((m) => [
                                m.code,
                                `"${m.name}"`,
                                m.on_hand,
                                m.reserved,
                                m.available,
                                m.safety_stock,
                                `"${m.stock_status}"`,
                              ])
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export Inventory CSV
                        </button>
                      </div>
                    </div>

                    <div className="nexus-glass-card rounded-2xl p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-[#091138] flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-[#7c3aed]" />
                        AI Transparency: Rule-Based vs. Predictive vs. Human Governance
                      </h2>
                      <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4">
                        <li>
                          <strong>Deterministic Rules:</strong> BOM explosion, SQLite reservation locks, MOQ enforcement, &gt;15% invoice variance, &gt;30d overdue audit, and &gt;₹50k human approval gates execute strictly deterministically.
                        </li>
                        <li>
                          <strong>Predictive &amp; Multi-Agent Engines:</strong> EWMA burn-rate stockout forecasting, Z-score invoice outlier detection, Butterfly Effect 4-tier cascade propagation, and 4-round Nash Agent Negotiation Engine.
                        </li>
                        <li>
                          <strong>Generative AI Copilot (<code>llm.py</code>):</strong> Optional Gemini synthesis over verified SQLite + MongoDB snapshots with zero-error deterministic offline fallback.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* AGENT ACTIVITY JSON INSPECTOR MODAL */}
      {inspectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md">
          <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-2xl">
            <div className="nexus-cta-dark-card px-6 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold">
                  {inspectedLog.agent_name} &bull; {inspectedLog.action}
                </h3>
                <p className="text-xs text-indigo-200">
                  {inspectedLog.created_at} {inspectedLog.order_id ? `• Order ${inspectedLog.order_id}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedLog(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <div className="font-bold text-slate-500 uppercase text-[10.5px]">Decision Explanation</div>
                <p className="mt-1 text-sm font-semibold text-[#091138]">{inspectedLog.message}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="font-bold text-slate-500 uppercase text-[10.5px] mb-1">Input Data JSON</div>
                  <pre className="rounded-xl bg-slate-50 border border-indigo-100 p-3 font-mono text-[11px] overflow-x-auto max-h-40">
                    {inspectedLog.input_json || '{}'}
                  </pre>
                </div>
                <div>
                  <div className="font-bold text-slate-500 uppercase text-[10.5px] mb-1">Output Data JSON</div>
                  <pre className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3 font-mono text-[11px] overflow-x-auto max-h-40">
                    {inspectedLog.output_json || '{}'}
                  </pre>
                </div>
              </div>
              {inspectedLog.error_details && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-rose-700 font-mono">
                  Error Details: {inspectedLog.error_details}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
