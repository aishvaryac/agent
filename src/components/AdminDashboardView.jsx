import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  Boxes,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  Factory,
  GitBranch,
  History,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Rocket,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import { DonutRingChart } from './ControlTowerCharts.jsx';
import { authFetch } from '../utils/api.js';

const DEPARTMENTS = [
  'Executive',
  'Inventory',
  'Procurement',
  'Transport',
  'Finance',
  'Operations',
];

const ROLES = [
  { value: 'employee', label: 'Employee' },
  { value: 'manager', label: 'Department Manager' },
  { value: 'admin', label: 'Admin' },
];

const DEPT_COLORS = {
  Operations: '#7c3aed',
  Procurement: '#2563eb',
  Finance: '#06b6d4',
  Transport: '#f59e0b',
  Inventory: '#6366f1',
  Executive: '#10b981',
  General: '#8b5cf6',
};

const DEPT_ICONS = {
  Operations: Factory,
  Finance: IndianRupee,
  Inventory: Boxes,
  Procurement: ShoppingCart,
  Transport: Truck,
};

function formatINR(val) {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export const AdminDashboardView = ({
  currentUser,
  onOpenControlTower,
  onBackHome,
  onLogout,
}) => {
  const [section, setSection] = useState('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [globalSearch, setGlobalSearch] = useState('');

  // Data stores
  const [stats, setStats] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loginHistory, setLoginHistory] = useState([]);
  const [activities, setActivities] = useState([]);
  const [agentActivities, setAgentActivities] = useState([]);
  const [approvals, setApprovals] = useState([]);

  // Employee filters
  const [empSearch, setEmpSearch] = useState('');
  const [empDept, setEmpDept] = useState('ALL');
  const [empStatusFilter, setEmpStatusFilter] = useState('all');

  // Login history filters
  const [loginSearch, setLoginSearch] = useState('');
  const [loginDept, setLoginDept] = useState('ALL');
  const [loginStatusFilter, setLoginStatusFilter] = useState('ALL');

  // Activity filters
  const [actEmployee, setActEmployee] = useState('');
  const [actDept, setActDept] = useState('ALL');
  const [actType, setActType] = useState('ALL');
  const [actStatus, setActStatus] = useState('ALL');
  const [actStartDate, setActStartDate] = useState('');
  const [actEndDate, setActEndDate] = useState('');
  const [actSearch, setActSearch] = useState('');
  const [actViewMode, setActViewMode] = useState('table');
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Agent monitoring filters
  const [agentDeptFilter, setAgentDeptFilter] = useState('ALL');
  const [agentDecisionFilter, setAgentDecisionFilter] = useState('all');

  // Approvals
  const [approvalStatusFilter, setApprovalStatusFilter] = useState('all');
  const [approvalNotes, setApprovalNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  // Modals: Create / Edit / Profile / Reset Password
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    username: '',
    name: '',
    email: '',
    password: '',
    department: 'Inventory',
    role: 'employee',
    department_role: '',
  });
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    username: '',
    name: '',
    email: '',
    department: 'Inventory',
    role: 'employee',
    department_role: '',
  });
  const [profileData, setProfileData] = useState(null);
  const [resetUser, setResetUser] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const showToast = useCallback((msg, tone = 'success') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const loadAllAdminData = useCallback(async () => {
    try {
      const empParams = new URLSearchParams();
      if (empSearch.trim()) empParams.set('search', empSearch.trim());
      if (empDept !== 'ALL') empParams.set('department', empDept);
      if (empStatusFilter !== 'all') empParams.set('status', empStatusFilter);

      const loginParams = new URLSearchParams();
      if (loginSearch.trim()) loginParams.set('username', loginSearch.trim());
      if (loginDept !== 'ALL') loginParams.set('department', loginDept);
      if (loginStatusFilter !== 'ALL') loginParams.set('login_status', loginStatusFilter);

      const actParams = new URLSearchParams();
      if (actEmployee.trim()) actParams.set('employee', actEmployee.trim());
      if (actDept !== 'ALL') actParams.set('department', actDept);
      if (actType !== 'ALL') actParams.set('activity_type', actType);
      if (actStatus !== 'ALL') actParams.set('status', actStatus);
      if (actStartDate) actParams.set('start_date', actStartDate);
      if (actEndDate) actParams.set('end_date', actEndDate);
      if (actSearch.trim()) actParams.set('search', actSearch.trim());

      const agParams = new URLSearchParams();
      if (agentDeptFilter !== 'ALL') agParams.set('department', agentDeptFilter);
      if (agentDecisionFilter !== 'all') agParams.set('human_decision', agentDecisionFilter);

      const apParams = new URLSearchParams();
      if (approvalStatusFilter !== 'all') apParams.set('status', approvalStatusFilter);

      const [rStats, rUsers, rLogins, rActs, rAgents, rApprovals] = await Promise.all([
        authFetch('/api/admin/stats'),
        authFetch(`/api/admin/users?${empParams.toString()}`),
        authFetch(`/api/admin/login-history?${loginParams.toString()}`),
        authFetch(`/api/admin/activities?${actParams.toString()}`),
        authFetch(`/api/admin/agent-activities?${agParams.toString()}`),
        authFetch(`/api/admin/approvals?${apParams.toString()}`),
      ]);

      const [dStats, dUsers, dLogins, dActs, dAgents, dApprovals] = await Promise.all([
        rStats.json(),
        rUsers.json(),
        rLogins.json(),
        rActs.json(),
        rAgents.json(),
        rApprovals.json(),
      ]);

      if (dStats.ok) setStats(dStats.stats);
      if (dUsers.ok) setEmployees(dUsers.users || []);
      if (dLogins.ok) setLoginHistory(dLogins.login_history || []);
      if (dActs.ok) setActivities(dActs.activities || []);
      if (dAgents.ok) setAgentActivities(dAgents.agent_activities || []);
      if (dApprovals.ok) setApprovals(dApprovals.approvals || []);
    } catch {
      showToast('Failed to load Admin monitoring data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    actDept,
    actEmployee,
    actEndDate,
    actSearch,
    actStartDate,
    actStatus,
    actType,
    agentDecisionFilter,
    agentDeptFilter,
    approvalStatusFilter,
    empDept,
    empSearch,
    empStatusFilter,
    loginDept,
    loginSearch,
    loginStatusFilter,
    showToast,
  ]);

  useEffect(() => {
    void loadAllAdminData();
  }, [loadAllAdminData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadAllAdminData();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadAllAdminData]);

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    const q = globalSearch.trim().toLowerCase();
    if (!q) return;
    if (q.includes('user') || q.includes('emp') || q.includes('mgr')) {
      setEmpSearch(globalSearch.trim());
      setSection('employees');
    } else if (q.includes('login') || q.includes('role') || q.includes('session')) {
      setSection('logins');
    } else if (q.includes('approv')) {
      setSection('approvals');
    } else if (q.includes('agent')) {
      setSection('agents');
    } else if (q.includes('butterfly')) {
      onOpenControlTower('butterfly');
    } else if (q.includes('negot')) {
      onOpenControlTower('negotiate');
    } else {
      setActSearch(globalSearch.trim());
      setSection('activities');
    }
  };

  const handleExportAuditCsv = () => {
    if (!activities.length) {
      showToast('No audit records to export.', 'error');
      return;
    }
    const headers = ['Date', 'Time', 'Username', 'Department', 'Action', 'Record ID', 'Status', 'Description'];
    const rows = activities.map((a) =>
      [
        a.date,
        a.time,
        a.username,
        a.department,
        a.action_performed,
        a.related_record_id || '',
        a.action_status,
        `"${String(a.description || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexus-ops-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Audit feed exported to CSV.');
  };

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    setBusyId('create_emp');
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Could not create employee.', 'error');
        return;
      }
      setCreateOpen(false);
      setCreateForm({
        username: '',
        name: '',
        email: '',
        password: '',
        department: 'Inventory',
        role: 'employee',
        department_role: '',
      });
      showToast(`Employee '${data.user.username}' created successfully.`);
      await loadAllAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEdit = (u) => {
    setEditingUser(u);
    setEditForm({
      username: u.username,
      name: u.name,
      email: u.email,
      department: u.department,
      role: u.role,
      department_role: u.department_role,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusyId(`edit_${editingUser.id}`);
    try {
      const res = await authFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Update failed.', 'error');
        return;
      }
      setEditingUser(null);
      showToast(`Updated '${data.user.username}'.`);
      await loadAllAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    setBusyId(`status_${u.id}`);
    try {
      const res = await authFetch(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Status update failed.', 'error');
        return;
      }
      showToast(`${u.username} marked as ${nextStatus}.`);
      await loadAllAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetUser) return;
    setBusyId(`pw_${resetUser.id}`);
    try {
      const res = await authFetch(`/api/admin/users/${resetUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: resetPasswordVal }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Password reset failed.', 'error');
        return;
      }
      setResetUser(null);
      setResetPasswordVal('');
      showToast(data.message || 'Password reset complete.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete employee '${u.username}' (${u.name})? This cannot be undone.`)) {
      return;
    }
    setBusyId(`del_${u.id}`);
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Delete blocked.', 'error');
        return;
      }
      showToast(data.message || 'Account deleted.');
      await loadAllAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleViewProfile = async (userId) => {
    setBusyId(`prof_${userId}`);
    try {
      const res = await authFetch(`/api/admin/users/${userId}`);
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Could not load profile.', 'error');
        return;
      }
      setProfileData({
        user: data.user,
        recent_logins: data.recent_logins || [],
        recent_activities: data.recent_activities || [],
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleApprovalDecision = async (approvalId, decision) => {
    setBusyId(`ap_${approvalId}`);
    try {
      const res = await authFetch(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: approvalNotes[approvalId] || '' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Approval action failed.', 'error');
        return;
      }
      const label =
        decision === 'approve'
          ? 'approved'
          : decision === 'request_changes'
          ? 'marked for changes'
          : 'rejected';
      showToast(`Approval ${label} and logged.`);
      await loadAllAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      id: 'employees',
      label: 'User Management',
      icon: <Users className="h-4 w-4" />,
      badge: stats?.total_employees,
    },
    { id: 'logins', label: 'Role & Access', icon: <History className="h-4 w-4" /> },
    {
      id: 'activities',
      label: 'Activity Monitor',
      icon: <Activity className="h-4 w-4" />,
      badge: stats?.total_activities,
    },
    { id: 'agents', label: 'AI Agent Monitor', icon: <Bot className="h-4 w-4" /> },
    {
      id: 'approvals',
      label: 'Approval Queue',
      icon: <ClipboardCheck className="h-4 w-4" />,
      badge: stats?.pending_approvals,
    },
  ];

  const donutSegments = useMemo(() => {
    const raw = stats?.dept_activities || [];
    if (!raw.length) {
      return [
        { label: 'Operations', value: 32, color: '#7c3aed' },
        { label: 'Procurement', value: 28, color: '#2563eb' },
        { label: 'Finance', value: 20, color: '#06b6d4' },
        { label: 'Transport', value: 12, color: '#f59e0b' },
        { label: 'Inventory', value: 8, color: '#8b5cf6' },
      ];
    }
    return raw.map((item) => ({
      label: item.department,
      value: item.count,
      color: DEPT_COLORS[item.department] || '#6366f1',
    }));
  }, [stats]);

  const ent = stats?.enterprise || {};
  const deptHealthMap = ent.department_health || {
    Operations: 100,
    Finance: 100,
    Inventory: 100,
    Procurement: 100,
    Transport: 100,
  };

  const nowLabel = useMemo(() => {
    return new Date().toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, []);

  const actionPillStyle = (action) => {
    const a = String(action || '').toUpperCase();
    if (a.includes('LOGIN') || a.includes('CREATED') || a.includes('APPROVED')) {
      return 'bg-violet-50 text-[#6d28d9] border-violet-200';
    }
    if (a.includes('ALERT') || a.includes('DELAY') || a.includes('REJECT') || a.includes('ANOMALY')) {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    if (a.includes('AI') || a.includes('AGENT') || a.includes('BUTTERFLY') || a.includes('NEGOTIAT')) {
      return 'bg-sky-50 text-sky-700 border-sky-200';
    }
    return 'bg-indigo-50 text-[#4f46e5] border-indigo-200';
  };

  const sidebarContent = (
    <div className="flex h-full flex-col nexus-sidebar-bg text-white">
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
          onClick={() => setMobileMenu(false)}
          className="lg:hidden rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenu(false);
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
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    item.id === 'approvals'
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

        <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
          <button
            type="button"
            onClick={() => onOpenControlTower('butterfly')}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-indigo-100/90 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <GitBranch className="h-4 w-4 text-sky-300" />
              <span>Butterfly Effect AI</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 opacity-60" />
          </button>
          <button
            type="button"
            onClick={() => onOpenControlTower('negotiate')}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-indigo-100/90 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Scale className="h-4 w-4 text-violet-300" />
              <span>Negotiation Engine</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 opacity-60" />
          </button>
        </div>
      </nav>

      <div className="p-3.5 border-t border-white/10 space-y-2.5">
        <div className="rounded-2xl border border-indigo-400/25 bg-white/[0.07] p-3.5 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 text-white shadow-md">
            <Rocket className="h-4 w-4" />
          </div>
          <div className="mt-2 font-display text-xs font-extrabold text-white leading-snug">
            Smarter Control.
            <br />
            Stronger Decisions.
          </div>
          <button
            type="button"
            onClick={() => onOpenControlTower('overview')}
            className="nexus-purple-btn mt-3 w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-bold text-white cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            6-Agent Control Tower
          </button>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Homepage
        </button>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/20 hover:bg-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-100 transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen nexus-page-bg text-[#091138] flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col sticky top-0 h-screen shadow-[8px_0_32px_rgba(15,23,82,0.22)]">
        {sidebarContent}
      </aside>

      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#060b28]/60 backdrop-blur-sm"
            onClick={() => setMobileMenu(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Luminous Bar matching Image 1 */}
        <header className="sticky top-0 z-30 border-b border-indigo-200/70 bg-white/80 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 flex-1 min-w-[220px] max-w-md">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="lg:hidden rounded-xl border border-indigo-200 bg-white p-2 text-[#091138] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search anything... (users, roles, butterfly, approvals)"
                className="w-full rounded-full border border-indigo-200/80 bg-[#f6f8ff] pl-10 pr-4 py-2 text-xs text-[#091138] placeholder:text-slate-400 focus:border-[#6366f1] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#312e81] hover:bg-indigo-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="nexus-purple-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>New Employee</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('approvals')}
              aria-label="Approval Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-indigo-200 bg-white text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {(stats?.pending_approvals ?? 0) > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {stats?.pending_approvals}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white pl-1.5 pr-3 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#091138] text-xs font-bold text-white">
                {currentUser.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-bold text-[#091138]">{currentUser.name.split(' ')[0]}</span>
            </div>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-5 right-5 z-50">
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xl backdrop-blur-md ${
                toast.tone === 'error'
                  ? 'border-rose-400/50 bg-rose-950/95 text-rose-100'
                  : 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
              }`}
            >
              {toast.msg}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1460px] w-full mx-auto space-y-6">
          {loading ? (
            <div className="nexus-glass-card rounded-2xl p-12 text-center text-sm text-[#475580]">
              Loading Control Tower telemetry from MongoDB + SQLite...
            </div>
          ) : (
            <>
              {/* A. OVERVIEW (Matching Image 1 Layout + Section 3 Enterprise Metrics) */}
              {section === 'overview' && stats && (
                <div className="space-y-6">
                  {/* Welcome Header + Date/Online Status */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#091138] flex items-center gap-2">
                        <span>Welcome, {currentUser.name.split(' ')[0]}!</span>
                      </h1>
                      <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#475580]">
                        Here&apos;s what&apos;s happening in your Control Tower today.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-4 py-2 text-xs font-semibold text-[#312e81] shadow-sm">
                        <Calendar className="h-3.5 w-3.5 text-[#5b46f6]" />
                        <span>{nowLabel}</span>
                        <span className="h-3 w-[1px] bg-indigo-200" />
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          System Online
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Top 5 KPI Cards (Matching Image 1) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {[
                      {
                        label: 'Total Users',
                        value: stats.total_employees,
                        trend: `${stats.active_employees} active`,
                        trendUp: true,
                        icon: Users,
                        iconBg: 'bg-violet-100 text-[#6d28d9]',
                        glow: 'from-violet-500/10 to-transparent',
                        onClick: () => setSection('employees'),
                      },
                      {
                        label: 'Active Sessions',
                        value: stats.online_employees,
                        trend: `${stats.total_login_sessions} logins`,
                        trendUp: true,
                        icon: UserCheck,
                        iconBg: 'bg-blue-100 text-blue-600',
                        glow: 'from-blue-500/10 to-transparent',
                        onClick: () => setSection('logins'),
                      },
                      {
                        label: 'Total Records',
                        value: stats.total_activities + (ent.total_orders || 0),
                        trend: `${ent.total_orders || 0} orders`,
                        trendUp: true,
                        icon: Activity,
                        iconBg: 'bg-emerald-100 text-emerald-600',
                        glow: 'from-emerald-500/10 to-transparent',
                        onClick: () => setSection('activities'),
                      },
                      {
                        label: 'Pending Alerts',
                        value: (stats.pending_approvals || 0) + (ent.stock_shortage_alerts || 0),
                        trend: `${stats.pending_approvals} approvals`,
                        trendUp: false,
                        icon: ShieldAlert,
                        iconBg: 'bg-amber-100 text-amber-600',
                        glow: 'from-amber-500/10 to-transparent',
                        onClick: () => setSection('approvals'),
                      },
                      {
                        label: 'Agent Uptime',
                        value: `${ent.agent_health_pct ?? 99.9}%`,
                        trend: `${ent.total_ai_recommendations || 0} AI recs`,
                        trendUp: true,
                        icon: Bot,
                        iconBg: 'bg-indigo-100 text-[#5b46f6]',
                        glow: 'from-indigo-500/10 to-transparent',
                        onClick: () => setSection('agents'),
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.label}
                          type="button"
                          onClick={card.onClick}
                          className="nexus-glass-card relative overflow-hidden rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 cursor-pointer"
                        >
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute -right-6 -bottom-6 h-20 w-20 rounded-full bg-gradient-to-tl ${card.glow}`}
                          />
                          <div className="flex items-center justify-between">
                            <span
                              className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconBg}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <span
                              className={`text-[11px] font-bold ${
                                card.trendUp ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {card.trendUp ? '↑' : '•'} {card.trend}
                            </span>
                          </div>
                          <div className="mt-3 font-display text-2xl font-extrabold text-[#091138] tabular-nums">
                            {card.value}
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-500">
                            {card.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Enterprise Control Tower Live Operational Strip (All Section 3 KPIs + AI Engines) */}
                  <div className="nexus-glass-card rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h2 className="font-display text-sm font-extrabold text-[#091138] flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-[#7c3aed]" />
                        Enterprise Control Tower Telemetry (Live SQLite + MongoDB)
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenControlTower('butterfly')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-[#5b46f6] hover:bg-indigo-100 cursor-pointer"
                        >
                          <GitBranch className="h-3 w-3" />
                          Launch Butterfly Effect AI
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenControlTower('negotiate')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-[11px] font-bold text-[#6d28d9] hover:bg-violet-100 cursor-pointer"
                        >
                          <Scale className="h-3 w-3" />
                          Launch Agent Negotiation Engine
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                      {[
                        { label: 'Enterprise Orders', val: ent.total_orders ?? 0, tab: 'orders' },
                        { label: 'Inventory SKUs', val: ent.total_inventory_items ?? 0, tab: 'inventory' },
                        { label: 'Stock Shortages', val: ent.stock_shortage_alerts ?? 0, tab: 'inventory', alert: (ent.stock_shortage_alerts ?? 0) > 0 },
                        { label: 'Pending PRs', val: ent.pending_procurement_requests ?? 0, tab: 'procurement' },
                        { label: 'Active Deliveries', val: ent.active_transport_deliveries ?? 0, tab: 'transport' },
                        { label: 'Total Expenses', val: formatINR(ent.total_financial_expenses ?? 0), tab: 'finance' },
                        { label: 'Finance Flags', val: ent.pending_financial_approvals ?? 0, tab: 'finance', alert: (ent.pending_financial_approvals ?? 0) > 0 },
                        { label: 'Delayed Workflows', val: ent.delayed_workflows ?? 0, tab: 'operations', alert: (ent.delayed_workflows ?? 0) > 0 },
                      ].map((m) => (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => onOpenControlTower(m.tab)}
                          className="rounded-xl border border-indigo-100 bg-white/90 px-3 py-2.5 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition cursor-pointer"
                        >
                          <div className="text-[10.5px] font-semibold text-slate-500 truncate">
                            {m.label}
                          </div>
                          <div
                            className={`mt-0.5 font-display text-base font-extrabold tabular-nums ${
                              m.alert ? 'text-rose-600' : 'text-[#091138]'
                            }`}
                          >
                            {m.val}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Middle 2-Column Gradient-Header Cards (Exact Image 1 Layout) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-6 nexus-glass-card rounded-2xl overflow-hidden">
                      <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-5 py-3.5 text-white flex items-center justify-between">
                        <span className="font-display text-sm font-bold flex items-center gap-2">
                          <Activity className="h-4 w-4 text-sky-200" />
                          Department-wise Activity Distribution
                        </span>
                        <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">
                          Live Audit
                        </span>
                      </div>
                      <div className="p-5">
                        <DonutRingChart
                          centerValue="100%"
                          centerLabel="Total Activity"
                          size={168}
                          segments={donutSegments}
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-6 nexus-glass-card rounded-2xl overflow-hidden">
                      <div className="bg-gradient-to-r from-[#7c3aed] via-[#5b46f6] to-[#2563eb] px-5 py-3.5 text-white flex items-center justify-between">
                        <span className="font-display text-sm font-bold flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-sky-200" />
                          Department Incident &amp; Health Status
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenControlTower('overview')}
                          className="text-xs font-bold text-indigo-100 hover:text-white cursor-pointer"
                        >
                          View Details &rarr;
                        </button>
                      </div>
                      <div className="p-5 space-y-3.5">
                        {['Operations', 'Finance', 'Inventory', 'Procurement', 'Transport'].map(
                          (dept) => {
                            const pct = Math.max(0, Math.min(100, Number(deptHealthMap[dept] ?? 100)));
                            const DeptIcon = DEPT_ICONS[dept] || Factory;
                            const barGrad =
                              dept === 'Finance'
                                ? 'from-indigo-500 to-cyan-400'
                                : dept === 'Inventory'
                                ? 'from-sky-500 to-teal-400'
                                : dept === 'Procurement'
                                ? 'from-amber-400 to-orange-500'
                                : 'from-[#7c3aed] to-[#2563eb]';
                            return (
                              <div key={dept} className="flex items-center gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-[#5b46f6]">
                                  <DeptIcon className="h-3.5 w-3.5" />
                                </span>
                                <span className="w-24 shrink-0 text-xs font-bold text-[#091138]">
                                  {dept}
                                </span>
                                <div className="flex-1 h-2.5 rounded-full bg-indigo-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full bg-gradient-to-r ${barGrad}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                    pct >= 85
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {pct}%
                                </span>
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Latest Real-Time Audit Events (Matching Image 1 Bottom Panel) */}
                  <div className="nexus-glass-card rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-3.5">
                      <h2 className="font-display text-base font-extrabold text-[#091138] flex items-center gap-2">
                        <Zap className="h-4 w-4 text-amber-500" />
                        Latest Real-Time Audit Events
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSection('activities')}
                        className="text-xs font-bold text-[#5b46f6] hover:text-[#7c3aed] cursor-pointer"
                      >
                        View All Activity &rarr;
                      </button>
                    </div>
                    <div className="space-y-2">
                      {activities.slice(0, 6).map((a) => (
                        <div
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100/90 bg-white/90 px-4 py-2.5 text-xs hover:bg-indigo-50/40 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`shrink-0 rounded-md border px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${actionPillStyle(
                                a.action_performed
                              )}`}
                            >
                              {a.action_performed}
                            </span>
                            <span className="font-extrabold text-[#091138] shrink-0">
                              {a.username}
                            </span>
                            <span className="text-slate-600 truncate">{a.description}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {a.time || a.date}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                                a.action_status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              }`}
                            >
                              &bull; {a.action_status === 'completed' ? 'Success' : a.action_status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* B. USER MANAGEMENT */}
              {section === 'employees' && (
                <div className="space-y-4">
                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                      <div className="relative min-w-[220px] flex-1 max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-indigo-400" />
                        <input
                          type="text"
                          value={empSearch}
                          onChange={(e) => setEmpSearch(e.target.value)}
                          placeholder="Search name, username, email..."
                          className="w-full rounded-xl border border-indigo-200 bg-white pl-9 pr-3 py-2 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"
                        />
                      </div>
                      <select
                        value={empDept}
                        onChange={(e) => setEmpDept(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
                      >
                        <option value="ALL">All Departments</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <select
                        value={empStatusFilter}
                        onChange={(e) => setEmpStatusFilter(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
                      >
                        <option value="all">All Account Status</option>
                        <option value="active">Active Only</option>
                        <option value="inactive">Inactive Only</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="nexus-purple-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Employee Account
                    </button>
                  </div>

                  <div className="nexus-glass-card rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-indigo-100 bg-indigo-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-4 py-3">Email</th>
                            <th className="px-4 py-3">Department &amp; Role</th>
                            <th className="px-4 py-3">Login Status</th>
                            <th className="px-4 py-3">Last Login</th>
                            <th className="px-4 py-3">Logins</th>
                            <th className="px-4 py-3">Account</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50 bg-white/60">
                          {employees.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                                No matching employees found.
                              </td>
                            </tr>
                          ) : (
                            employees.map((u) => (
                              <tr key={u.id} className="hover:bg-indigo-50/50">
                                <td className="px-4 py-3">
                                  <div className="font-bold text-[#091138]">{u.name}</div>
                                  <div className="font-mono text-[11px] text-[#5b46f6]">
                                    @{u.username} &bull; {u.employee_code}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-600">{u.email}</td>
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-[#091138]">{u.department}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {u.department_role} ({u.role})
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                      u.is_online
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        u.is_online ? 'bg-emerald-500' : 'bg-slate-400'
                                      }`}
                                    />
                                    {u.is_online ? 'Online' : 'Offline'}
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                                  {u.last_login_date ? (
                                    <>
                                      <div>{u.last_login_date}</div>
                                      <div className="text-slate-400">{u.last_login_time}</div>
                                    </>
                                  ) : (
                                    <span className="text-slate-400">Never</span>
                                  )}
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-[#091138]">
                                  {u.login_count}
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                      u.status === 'active'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                    }`}
                                  >
                                    {u.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleViewProfile(u.id)}
                                      title="View Employee Profile"
                                      className="rounded-lg border border-indigo-200 bg-white p-1.5 text-slate-600 hover:text-[#5b46f6] cursor-pointer"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(u)}
                                      title="Edit Employee"
                                      className="rounded-lg border border-indigo-200 bg-white p-1.5 text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setResetUser(u)}
                                      title="Reset Password"
                                      className="rounded-lg border border-indigo-200 bg-white p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                                    >
                                      <KeyRound className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === `status_${u.id}`}
                                      onClick={() => void handleToggleStatus(u)}
                                      title={u.status === 'active' ? 'Deactivate' : 'Activate'}
                                      className="rounded-lg border border-indigo-200 bg-white p-1.5 hover:bg-indigo-50 cursor-pointer"
                                    >
                                      {u.status === 'active' ? (
                                        <UserX className="h-3.5 w-3.5 text-rose-600" />
                                      ) : (
                                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === `del_${u.id}`}
                                      onClick={() => void handleDeleteUser(u)}
                                      title="Delete Employee"
                                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* C. ROLE & ACCESS / LOGIN HISTORY */}
              {section === 'logins' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      {
                        role: 'Admin',
                        scope: 'Full Enterprise Control Tower + User/RBAC Admin + Reset + Approvals',
                        badge: 'bg-violet-100 text-[#6d28d9] border-violet-200',
                      },
                      {
                        role: 'Department Manager',
                        scope: 'All 6 AI Consoles + Butterfly Effect + Negotiation + Approvals',
                        badge: 'bg-indigo-100 text-[#4338ca] border-indigo-200',
                      },
                      {
                        role: 'Employee',
                        scope: 'Department Operations + Orders + AI Simulations (Admin Console Restricted)',
                        badge: 'bg-sky-50 text-sky-700 border-sky-200',
                      },
                    ].map((r) => (
                      <div key={r.role} className="nexus-glass-card rounded-2xl p-4">
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${r.badge}`}>
                          {r.role}
                        </span>
                        <p className="mt-2 text-xs text-slate-600 leading-relaxed">{r.scope}</p>
                      </div>
                    ))}
                  </div>

                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      value={loginSearch}
                      onChange={(e) => setLoginSearch(e.target.value)}
                      placeholder="Filter by username..."
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"
                    />
                    <select
                      value={loginDept}
                      onChange={(e) => setLoginDept(e.target.value)}
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
                    >
                      <option value="ALL">All Departments</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={loginStatusFilter}
                      onChange={(e) => setLoginStatusFilter(e.target.value)}
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-[#091138]"
                    >
                      <option value="ALL">All Session States</option>
                      <option value="Online">Online</option>
                      <option value="Offline">Offline</option>
                    </select>
                  </div>

                  <div className="nexus-glass-card rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-indigo-100 bg-indigo-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Username</th>
                            <th className="px-4 py-3">Department</th>
                            <th className="px-4 py-3">Login Date</th>
                            <th className="px-4 py-3">Login Time</th>
                            <th className="px-4 py-3">Logout Time</th>
                            <th className="px-4 py-3">Duration</th>
                            <th className="px-4 py-3">IP Address</th>
                            <th className="px-4 py-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50 bg-white/60">
                          {loginHistory.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                                No login sessions recorded yet.
                              </td>
                            </tr>
                          ) : (
                            loginHistory.map((row) => (
                              <tr key={row.id} className="hover:bg-indigo-50/50">
                                <td className="px-4 py-3">
                                  <div className="font-mono font-bold text-[#5b46f6]">
                                    @{row.username}
                                  </div>
                                  <div className="text-[11px] text-slate-500">{row.employee_name}</div>
                                </td>
                                <td className="px-4 py-3 text-slate-700 font-medium">
                                  {row.department} ({row.role})
                                </td>
                                <td className="px-4 py-3 font-mono text-[#091138]">{row.login_date}</td>
                                <td className="px-4 py-3 font-mono text-[#091138]">{row.login_time}</td>
                                <td className="px-4 py-3 font-mono text-slate-500">
                                  {row.logout_at || 'Still Active'}
                                </td>
                                <td className="px-4 py-3 font-mono font-semibold text-[#091138]">
                                  {row.duration_label}
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-500">{row.ip_address}</td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                      row.login_status === 'Online'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {row.login_status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* D. ACTIVITY MONITORING */}
              {section === 'activities' && (
                <div className="space-y-4">
                  <div className="nexus-glass-card rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-bold text-[#091138]">
                        Centralized Employee Activity Log (Immutable Audit Feed)
                      </h2>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoRefresh}
                            onChange={(e) => setAutoRefresh(e.target.checked)}
                            className="accent-[#6d28d9]"
                          />
                          Auto-refresh (8s)
                        </label>
                        <button
                          type="button"
                          onClick={handleExportAuditCsv}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export CSV
                        </button>
                        <div className="flex rounded-xl border border-indigo-200 overflow-hidden text-xs bg-white">
                          <button
                            type="button"
                            onClick={() => setActViewMode('table')}
                            className={`px-3 py-1.5 font-semibold cursor-pointer ${
                              actViewMode === 'table'
                                ? 'bg-[#5b46f6] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Table
                          </button>
                          <button
                            type="button"
                            onClick={() => setActViewMode('timeline')}
                            className={`px-3 py-1.5 font-semibold cursor-pointer ${
                              actViewMode === 'timeline'
                                ? 'bg-[#5b46f6] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Timeline
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                      <input
                        type="text"
                        value={actEmployee}
                        onChange={(e) => setActEmployee(e.target.value)}
                        placeholder="Employee username/ID..."
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      />
                      <select
                        value={actDept}
                        onChange={(e) => setActDept(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="ALL">All Departments</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <select
                        value={actType}
                        onChange={(e) => setActType(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="ALL">All Activity Types</option>
                        <option value="auth">Login / Logout</option>
                        <option value="order">Orders</option>
                        <option value="inventory">Inventory</option>
                        <option value="procurement">Procurement</option>
                        <option value="transport">Transport</option>
                        <option value="finance">Finance</option>
                        <option value="operations">Operations</option>
                        <option value="task">Tasks</option>
                        <option value="approval">Approvals</option>
                        <option value="ai_agent">AI Agents</option>
                        <option value="simulation">Simulations</option>
                        <option value="user_management">User Mgmt</option>
                      </select>
                      <select
                        value={actStatus}
                        onChange={(e) => setActStatus(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="ALL">All Status</option>
                        <option value="completed">Completed</option>
                        <option value="pending">Pending</option>
                      </select>
                      <input
                        type="date"
                        value={actStartDate}
                        onChange={(e) => setActStartDate(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      />
                      <input
                        type="date"
                        value={actEndDate}
                        onChange={(e) => setActEndDate(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      />
                    </div>

                    <input
                      type="text"
                      value={actSearch}
                      onChange={(e) => setActSearch(e.target.value)}
                      placeholder="Search description, action, or related record ID (e.g. ORD-1001, MAT-STEEL)..."
                      className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                    />
                  </div>

                  {actViewMode === 'table' ? (
                    <div className="nexus-glass-card rounded-2xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-indigo-100 bg-indigo-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Employee</th>
                              <th className="px-4 py-3">Department</th>
                              <th className="px-4 py-3">Action</th>
                              <th className="px-4 py-3">Description</th>
                              <th className="px-4 py-3">Record ID</th>
                              <th className="px-4 py-3">Date &amp; Time</th>
                              <th className="px-4 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-indigo-50 bg-white/60">
                            {activities.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                                  No activities match the selected filters.
                                </td>
                              </tr>
                            ) : (
                              activities.map((a) => (
                                <tr key={a.id} className="hover:bg-indigo-50/50">
                                  <td className="px-4 py-3">
                                    <div className="font-mono font-bold text-[#5b46f6]">
                                      @{a.username}
                                    </div>
                                    <div className="text-[11px] text-slate-500">{a.employee_id}</div>
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-[#091138]">
                                    {a.department}
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#5b46f6]">
                                      {a.action_performed}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-slate-700 max-w-md">
                                    {a.description}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-[11px] text-[#4338ca]">
                                    {a.related_record_id || '—'}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                                    {a.date} {a.time}
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                        a.action_status === 'completed'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-amber-50 text-amber-700 border-amber-200'
                                      }`}
                                    >
                                      {a.action_status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="nexus-glass-card rounded-2xl p-5 space-y-4">
                      {activities.map((a) => (
                        <div key={a.id} className="flex gap-3.5 border-l-2 border-[#7c3aed]/50 pl-4">
                          <div className="flex-1 rounded-xl border border-indigo-100 bg-white/90 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#5b46f6]">
                                  @{a.username}
                                </span>
                                <span className="text-xs text-slate-500">({a.department})</span>
                                <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-[10px] font-bold text-[#4f46e5]">
                                  {a.action_performed}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                                <Clock className="h-3 w-3" /> {a.date} {a.time}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-[#091138]">{a.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* E. AI AGENT MONITORING */}
              {section === 'agents' && (
                <div className="space-y-4">
                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={agentDeptFilter}
                        onChange={(e) => setAgentDeptFilter(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="ALL">All Departments</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <select
                        value={agentDecisionFilter}
                        onChange={(e) => setAgentDecisionFilter(e.target.value)}
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                      >
                        <option value="all">All Human Decisions</option>
                        <option value="pending">Pending Human Review</option>
                        <option value="approved">Approved by Human</option>
                        <option value="rejected">Rejected by Human</option>
                        <option value="auto">Autonomous Execution</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenControlTower('agents')}
                      className="nexus-purple-btn rounded-full px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Open Orchestrator Neural Mesh &rarr;
                    </button>
                  </div>

                  <div className="nexus-glass-card rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-indigo-100 bg-indigo-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3">AI Agent</th>
                            <th className="px-4 py-3">Department</th>
                            <th className="px-4 py-3">Recommendation / Analysis</th>
                            <th className="px-4 py-3">Human Decision</th>
                            <th className="px-4 py-3">Execution Status</th>
                            <th className="px-4 py-3">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-50 bg-white/60">
                          {agentActivities.map((ag) => (
                            <tr key={ag.id} className="hover:bg-indigo-50/50">
                              <td className="px-4 py-3 font-bold text-[#091138]">{ag.agent_name}</td>
                              <td className="px-4 py-3 text-[#5b46f6] font-semibold">
                                {ag.department}
                              </td>
                              <td className="px-4 py-3 text-slate-700 max-w-lg">
                                <div className="font-mono text-[10.5px] text-slate-500">
                                  {ag.action} {ag.order_id ? `• ${ag.order_id}` : ''}
                                </div>
                                <div className="mt-0.5">{ag.recommendation}</div>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                    ag.human_decision === 'approved'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : ag.human_decision === 'rejected'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : ag.human_decision === 'pending'
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  }`}
                                >
                                  {ag.human_decision}
                                </span>
                                {ag.decided_by && (
                                  <div className="text-[10.5px] text-slate-500 mt-0.5">
                                    by {ag.decided_by}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                    ag.execution_status === 'warning'
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {ag.execution_status}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                                {ag.timestamp}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* F. APPROVAL MANAGEMENT */}
              {section === 'approvals' && (
                <div className="space-y-4">
                  <div className="nexus-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-sm font-bold text-[#091138]">
                      Centralized Approval Queue &amp; Audit History
                    </h2>
                    <select
                      value={approvalStatusFilter}
                      onChange={(e) => setApprovalStatusFilter(e.target.value)}
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                    >
                      <option value="all">All Approvals</option>
                      <option value="pending">Pending Only</option>
                      <option value="changes_requested">Changes Requested</option>
                      <option value="approved">Approved Only</option>
                      <option value="rejected">Rejected Only</option>
                    </select>
                  </div>

                  <div className="space-y-3">
                    {approvals.length === 0 ? (
                      <div className="nexus-glass-card rounded-2xl p-8 text-center text-xs text-slate-500">
                        No approval records found.
                      </div>
                    ) : (
                      approvals.map((ap) => (
                        <div
                          key={ap.id}
                          className="nexus-glass-card rounded-2xl p-5 space-y-3 border-l-4 border-l-[#7c3aed]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-[#5b46f6]">
                                  {ap.sqlite_approval_id || ap.entity_id}
                                </span>
                                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#4338ca]">
                                  {ap.department}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                                    ap.status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : ap.status === 'rejected'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {ap.status.replace('_', ' ').toUpperCase()}
                                </span>
                              </div>
                              <h3 className="mt-1.5 font-display text-sm font-bold text-[#091138]">
                                {ap.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-600">{ap.summary}</p>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-sm font-extrabold text-[#091138]">
                                ₹{Number(ap.amount || 0).toLocaleString('en-IN')}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Risk: <span className="uppercase font-semibold">{ap.risk_level}</span>
                              </div>
                            </div>
                          </div>

                          {ap.status === 'pending' || ap.status === 'changes_requested' ? (
                            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-indigo-100">
                              <input
                                type="text"
                                value={approvalNotes[ap.id] || ''}
                                onChange={(e) =>
                                  setApprovalNotes((prev) => ({
                                    ...prev,
                                    [ap.id]: e.target.value,
                                  }))
                                }
                                placeholder="Reviewer audit comment (optional)..."
                                className="flex-1 min-w-[200px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-[#091138]"
                              />
                              <button
                                type="button"
                                disabled={busyId === `ap_${ap.id}`}
                                onClick={() => void handleApprovalDecision(ap.id, 'approve')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `ap_${ap.id}`}
                                onClick={() => void handleApprovalDecision(ap.id, 'request_changes')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-800 cursor-pointer"
                              >
                                <MessageSquareWarning className="h-3.5 w-3.5" />
                                Request Changes
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `ap_${ap.id}`}
                                onClick={() => void handleApprovalDecision(ap.id, 'reject')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-4 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <div className="pt-2 border-t border-indigo-100 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                              <span>
                                Decided by{' '}
                                <strong className="text-[#091138]">{ap.decided_by || 'Manager'}</strong>
                                {ap.decision_note ? ` — "${ap.decision_note}"` : ''}
                              </span>
                              <span className="font-mono">{ap.decided_at}</span>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* CREATE EMPLOYEE MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)]">
            <div className="nexus-cta-dark-card px-6 py-5 text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Create Employee Account</h3>
                <p className="text-xs text-indigo-100/80">
                  Assign department, role, and bcrypt-hashed credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} className="p-6 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    placeholder="e.g. ananya_fin"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    placeholder="Ananya Krishnan"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email *</label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="ananya@nexusops.ai"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Access Role</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Initial Password (min 6 chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#6366f1] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-full border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create_emp'}
                  className="nexus-purple-btn rounded-full px-6 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT EMPLOYEE MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)]">
            <div className="nexus-cta-dark-card px-6 py-5 text-white flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                Edit Employee: @{editingUser.username}
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    value={editForm.username}
                    onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-full border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nexus-purple-btn rounded-full px-6 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)]">
            <div className="nexus-cta-dark-card px-6 py-5 text-white">
              <h3 className="font-display text-lg font-bold">
                Reset Password: @{resetUser.username}
              </h3>
              <p className="mt-0.5 text-xs text-indigo-100/80">
                Password will be hashed with bcrypt before saving to MongoDB.
              </p>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <input
                type="password"
                required
                minLength={6}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="rounded-full border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nexus-purple-btn rounded-full px-6 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EMPLOYEE PROFILE MODAL */}
      {profileData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b28]/70 p-4 backdrop-blur-md">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-3xl border border-indigo-200/70 bg-white shadow-[0_30px_80px_rgba(15,23,82,0.45)] flex flex-col">
            <div className="nexus-cta-dark-card px-6 py-5 text-white flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {profileData.user.name} (@{profileData.user.username})
                </h3>
                <p className="text-xs text-indigo-100/85">
                  {profileData.user.email} &bull; {profileData.user.department_role} &bull;{' '}
                  {profileData.user.employee_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileData(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b46f6] mb-2">
                  Recent Login Sessions
                </h4>
                <div className="space-y-1.5 text-xs">
                  {profileData.recent_logins.length === 0 ? (
                    <p className="text-slate-500">No login sessions yet.</p>
                  ) : (
                    profileData.recent_logins.map((l) => (
                      <div
                        key={l.id}
                        className="flex justify-between rounded-xl border border-indigo-100 bg-[#f6f8ff] px-3 py-2 font-mono text-[11px]"
                      >
                        <span className="text-[#091138]">
                          {l.login_date} {l.login_time} &rarr; {l.logout_at || 'Active'}
                        </span>
                        <span className="font-semibold text-[#5b46f6]">
                          {l.duration_label} ({l.ip_address})
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b46f6] mb-2">
                  Employee Activity History
                </h4>
                <div className="space-y-1.5 text-xs">
                  {profileData.recent_activities.length === 0 ? (
                    <p className="text-slate-500">No activities logged yet.</p>
                  ) : (
                    profileData.recent_activities.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-indigo-100 bg-[#f6f8ff] px-3 py-2"
                      >
                        <div className="flex justify-between">
                          <span className="font-mono text-[10.5px] font-bold text-[#5b46f6]">
                            {a.action_performed}
                          </span>
                          <span className="font-mono text-[10.5px] text-slate-500">
                            {a.date} {a.time}
                          </span>
                        </div>
                        <p className="text-[#091138] mt-0.5">{a.description}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
