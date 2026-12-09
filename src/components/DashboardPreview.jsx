import React, { useState } from 'react';
import {
  Home,
  Users,
  BarChart3,
  FileText,
  Settings,
  TrendingUp,
  Target,
  Lightbulb,
  Maximize2,
  MoreHorizontal,
} from 'lucide-react';

const TAB_DATA = {
  Dashboard: {
    kpi1: { label: 'Total Orders', value: '1,248', delta: '+12.9%', positive: true },
    kpi2: { label: 'On-Time Delivery', value: '96.7%', delta: '+1.3%', positive: true },
    kpi3: { label: 'Avg Response', value: '2.3 sec', delta: '-18.2%', positive: false },
    chartTitle: 'Operations Overview',
    points: [
      { day: 'Mon', value: 185 },
      { day: 'Tue', value: 268 },
      { day: 'Wed', value: 365 },
      { day: 'Thu', value: 335 },
      { day: 'Fri', value: 425 },
      { day: 'Sat', value: 405 },
      { day: 'Sun', value: 492 },
    ],
  },
  Agents: {
    kpi1: { label: 'Active Agents', value: '6 / 6', delta: '+100%', positive: true },
    kpi2: { label: 'Tasks Automated', value: '94.2%', delta: '+6.4%', positive: true },
    kpi3: { label: 'Agent Consensus', value: '1.8 sec', delta: '-22.4%', positive: false },
    chartTitle: 'Multi-Agent Collaboration',
    points: [
      { day: 'Mon', value: 240 },
      { day: 'Tue', value: 310 },
      { day: 'Wed', value: 390 },
      { day: 'Thu', value: 410 },
      { day: 'Fri', value: 465 },
      { day: 'Sat', value: 448 },
      { day: 'Sun', value: 505 },
    ],
  },
  Analytics: {
    kpi1: { label: 'Forecast Lift', value: '+28.4%', delta: '+4.2%', positive: true },
    kpi2: { label: 'Stock Accuracy', value: '99.1%', delta: '+2.1%', positive: true },
    kpi3: { label: 'Risk Latency', value: '1.4 sec', delta: '-14.0%', positive: false },
    chartTitle: 'Predictive Signal Velocity',
    points: [
      { day: 'Mon', value: 210 },
      { day: 'Tue', value: 295 },
      { day: 'Wed', value: 325 },
      { day: 'Thu', value: 380 },
      { day: 'Fri', value: 440 },
      { day: 'Sat', value: 472 },
      { day: 'Sun', value: 498 },
    ],
  },
  Reports: {
    kpi1: { label: 'Executive Briefs', value: '42', delta: '+18.0%', positive: true },
    kpi2: { label: 'Audit Coverage', value: '100%', delta: '+0.4%', positive: true },
    kpi3: { label: 'Compile Time', value: '1.9 sec', delta: '-11.5%', positive: false },
    chartTitle: 'Automated Reporting Cadence',
    points: [
      { day: 'Mon', value: 195 },
      { day: 'Tue', value: 255 },
      { day: 'Wed', value: 345 },
      { day: 'Thu', value: 375 },
      { day: 'Fri', value: 418 },
      { day: 'Sat', value: 432 },
      { day: 'Sun', value: 470 },
    ],
  },
  Settings: {
    kpi1: { label: 'Connected APIs', value: '14', delta: '+2 New', positive: true },
    kpi2: { label: 'SLA Guardrails', value: '99.9%', delta: '+0.2%', positive: true },
    kpi3: { label: 'Sync Delay', value: '0.9 sec', delta: '-24.1%', positive: false },
    chartTitle: 'Workflow Pipeline Health',
    points: [
      { day: 'Mon', value: 310 },
      { day: 'Tue', value: 340 },
      { day: 'Wed', value: 385 },
      { day: 'Thu', value: 405 },
      { day: 'Fri', value: 438 },
      { day: 'Sat', value: 460 },
      { day: 'Sun', value: 490 },
    ],
  },
};

export function DashboardPreview({ onOpenPlatform }) {
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const data = TAB_DATA[activeTab];

  const sidebarItems = [
    { id: 'Dashboard', icon: Home },
    { id: 'Agents', icon: Users },
    { id: 'Analytics', icon: BarChart3 },
    { id: 'Reports', icon: FileText },
    { id: 'Settings', icon: Settings },
  ];

  const svgW = 360;
  const svgH = 128;
  const padX = 24;
  const padY = 16;
  const maxVal = 530;
  const minVal = 90;

  const coords = data.points.map((pt, idx) => {
    const x = padX + (idx * (svgW - padX * 2)) / (data.points.length - 1);
    const y = svgH - padY - ((pt.value - minVal) / (maxVal - minVal)) * (svgH - padY * 2);
    return { ...pt, x, y };
  });

  const buildSmoothPath = (pts) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${svgH} L ${coords[0].x} ${svgH} Z`;

  return (
    <div className="nexus-dark-dashboard relative overflow-hidden rounded-[24px] p-3.5 sm:p-4 text-white">
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
        <aside className="flex flex-row items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 md:col-span-3 md:flex-col md:items-stretch md:justify-start md:p-3">
          <div className="flex items-center gap-2 px-1.5 py-1">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8b5cf6] via-[#3b82f6] to-[#06b6d4] font-display text-[11px] font-extrabold text-white shadow-[0_0_12px_rgba(56,189,248,0.6)]">
              N
            </span>
            <span className="font-display text-[12.5px] font-bold tracking-wide text-white whitespace-nowrap">
              NEXUS OPS
            </span>
          </div>

          <div className="flex flex-row gap-1 overflow-x-auto md:mt-3 md:flex-col md:gap-1.5">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white shadow-[0_4px_16px_rgba(37,99,235,0.6)]'
                      : 'text-blue-200/75 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.id}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="flex flex-col gap-3 md:col-span-9">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onOpenPlatform?.('orders')}
              title="Open Live Orders & BOM Planner"
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#101c4f]/80 px-3.5 py-3 text-left shadow-inner transition-all hover:border-sky-400/50 cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b82f6]/35 to-[#6366f1]/45 border border-sky-400/35 text-sky-300 shadow-[0_0_16px_rgba(59,130,246,0.35)]">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-blue-200/75 truncate">
                  {data.kpi1.label}
                </div>
                <div className="font-display text-[19px] font-bold leading-tight text-white tabular-nums">
                  {data.kpi1.value}
                </div>
                <div className="text-[10.5px] font-semibold text-emerald-400 tabular-nums">
                  &#9650; {data.kpi1.delta}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenPlatform?.('transport')}
              title="Open Live Transport & Fleet Tracking"
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#101c4f]/80 px-3.5 py-3 text-left shadow-inner transition-all hover:border-cyan-400/50 cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#06b6d4]/35 to-[#2563eb]/45 border border-cyan-300/35 text-cyan-300 shadow-[0_0_16px_rgba(6,182,212,0.35)]">
                <Target className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-blue-200/75 truncate">
                  {data.kpi2.label}
                </div>
                <div className="font-display text-[19px] font-bold leading-tight text-white tabular-nums">
                  {data.kpi2.value}
                </div>
                <div className="text-[10.5px] font-semibold text-emerald-400 tabular-nums">
                  &#9650; {data.kpi2.delta}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenPlatform?.('agents')}
              title="Open Live AI Agents Control"
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#101c4f]/80 px-3.5 py-3 text-left shadow-inner transition-all hover:border-amber-400/50 cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/35 to-orange-500/40 border border-amber-300/35 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.35)]">
                <Lightbulb className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-blue-200/75 truncate">
                  {data.kpi3.label}
                </div>
                <div className="font-display text-[19px] font-bold leading-tight text-white tabular-nums">
                  {data.kpi3.value}
                </div>
                <div className="text-[10.5px] font-semibold text-amber-400 tabular-nums">
                  &#9660; {data.kpi3.delta}
                </div>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative rounded-2xl border border-white/10 bg-[#0c1745]/85 p-3.5 sm:col-span-8">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-white">
                  {data.chartTitle}
                </span>
                <div className="flex items-center gap-1.5 text-blue-300/60">
                  <button
                    type="button"
                    onClick={() => onOpenPlatform?.('overview')}
                    title="Open Live Control Tower Dashboard"
                    aria-label="Open Live Control Tower Dashboard"
                    className="rounded p-0.5 transition-colors hover:text-sky-300 cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </div>
              </div>

              <div className="relative mt-2">
                <svg viewBox={`0 0 ${svgW} ${svgH + 18}`} className="h-[146px] w-full overflow-visible">
                  <defs>
                    <linearGradient id="dashAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.48" />
                      <stop offset="55%" stopColor="#2563eb" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="dashLineStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="50%" stopColor="#60a5fa" />
                      <stop offset="100%" stopColor="#67e8f9" />
                    </linearGradient>
                  </defs>

                  {[0, 1, 2, 3].map((row) => {
                    const y = padY + (row * (svgH - padY * 2)) / 3;
                    const labelVal = 500 - row * 120;
                    return (
                      <g key={row}>
                        <line
                          x1={padX}
                          y1={y}
                          x2={svgW - padX}
                          y2={y}
                          stroke="rgba(148,163,184,0.14)"
                          strokeDasharray="3 3"
                        />
                        <text x={2} y={y + 3} fill="rgba(191,219,254,0.55)" fontSize="9">
                          {labelVal}
                        </text>
                      </g>
                    );
                  })}

                  <path d={areaPath} fill="url(#dashAreaFill)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="url(#dashLineStroke)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />

                  {coords.map((pt, idx) => {
                    const isHover = hoveredIdx === idx;
                    return (
                      <g
                        key={pt.day}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        className="cursor-pointer"
                      >
                        {isHover && (
                          <line
                            x1={pt.x}
                            y1={padY}
                            x2={pt.x}
                            y2={svgH}
                            stroke="rgba(125,211,252,0.45)"
                            strokeDasharray="2 2"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHover ? 6.5 : 4}
                          fill="#38bdf8"
                          fillOpacity="0.28"
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHover ? 3.8 : 2.6}
                          fill="#e0f2fe"
                          stroke="#38bdf8"
                          strokeWidth="1.4"
                        />
                        {isHover && (
                          <g transform={`translate(${Math.min(svgW - 58, Math.max(20, pt.x - 26))}, ${Math.max(2, pt.y - 28)})`}>
                            <rect
                              width="52"
                              height="20"
                              rx="6"
                              fill="#1d4ed8"
                              stroke="#7dd3fc"
                              strokeWidth="0.8"
                            />
                            <text
                              x="26"
                              y="13"
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="9.5"
                              fontWeight="700"
                            >
                              {pt.value} ops
                            </text>
                          </g>
                        )}
                        <text
                          x={pt.x}
                          y={svgH + 14}
                          textAnchor="middle"
                          fill="rgba(219,234,254,0.72)"
                          fontSize="9.5"
                        >
                          {pt.day}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div
              onClick={() => onOpenPlatform?.('overview')}
              role={onOpenPlatform ? 'button' : undefined}
              tabIndex={onOpenPlatform ? 0 : undefined}
              onKeyDown={(e) => {
                if (onOpenPlatform && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onOpenPlatform('overview');
                }
              }}
              title="Open Live NEXUS OPS Control Tower"
              className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-indigo-400/25 bg-gradient-to-b from-[#111955]/90 via-[#151e64]/85 to-[#0b103b]/95 p-4 sm:col-span-4 cursor-pointer transition-all hover:border-sky-400/60"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-28 w-28 rounded-full bg-[#6366f1]/45 blur-2xl"
              />
              <svg
                viewBox="0 0 110 110"
                className="relative z-10 h-24 w-24 drop-shadow-[0_0_18px_rgba(99,102,241,0.85)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="cubeEdge" x1="15" y1="15" x2="95" y2="95" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#c084fc" />
                    <stop offset="50%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                  <linearGradient id="cubeFace" x1="20" y1="20" x2="90" y2="90" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.35" />
                  </linearGradient>
                </defs>
                <polygon
                  points="55,10 96,31 55,52 14,31"
                  fill="url(#cubeFace)"
                  stroke="url(#cubeEdge)"
                  strokeWidth="2.2"
                />
                <polygon
                  points="14,31 55,52 55,98 14,77"
                  fill="#312e81"
                  fillOpacity="0.5"
                  stroke="url(#cubeEdge)"
                  strokeWidth="2.2"
                />
                <polygon
                  points="96,31 55,52 55,98 96,77"
                  fill="#1d4ed8"
                  fillOpacity="0.48"
                  stroke="url(#cubeEdge)"
                  strokeWidth="2.2"
                />
                <path
                  d="M44 68L50 43H55L61 59L65 43H70L64 68H59L53 52L49 68H44Z"
                  fill="#ffffff"
                />
              </svg>
              <div className="relative z-10 mt-1 text-center">
                <div className="font-display text-[13px] font-bold tracking-wider text-white">
                  NEXUS OPS
                </div>
                <div className="font-display text-[15px] font-extrabold tracking-widest text-sky-300">
                  AI
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
