import React from 'react';

export const MiniSparkline = ({ color, points }) => {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);
  const width = 84;
  const height = 28;
  const coords = points.map((p, i) => {
    const x = (i / Math.max(points.length - 1, 1)) * width;
    const y = height - ((p - min) / range) * (height - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${height} ${coords.join(' ')} ${width},${height}`;
  const gradId = `spark-${color.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
};

export const DonutRingChart = ({ segments, centerValue, centerLabel, size = 148 }) => {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0) || 1;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex items-center gap-5 flex-wrap sm:flex-nowrap">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => {
            const pct = Math.max(0, seg.value) / total;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            if (dash <= 0.1) return null;
            return (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-extrabold text-slate-900 leading-none">{centerValue}</span>
          <span className="text-[11px] font-medium text-slate-500 mt-1">{centerLabel}</span>
        </div>
      </div>

      <div className="flex-1 min-w-[130px] space-y-2">
        {segments.map((seg) => {
          const pct = Math.round((Math.max(0, seg.value) / total) * 100);
          return (
            <div key={seg.label} className="flex items-center justify-between text-xs gap-2">
              <div className="flex items-center gap-2 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="font-medium">{seg.label}</span>
              </div>
              <span className="font-bold text-slate-900">
                {seg.value} <span className="text-slate-400 font-normal">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const OperationsMultiLineChart = ({ range, ordersBoost, shipmentsBoost }) => {
  const labels =
    range === '7D'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : range === '30D'
        ? ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'Now']
        : range === '90D'
          ? ['M1', 'M1.5', 'M2', 'M2.5', 'M3', 'M3.5', 'Now']
          : ['Q1', 'Q2', 'Q3', 'Q4', 'Jan', 'Feb', 'Now'];

  const mult = range === '7D' ? 1 : range === '30D' ? 1.4 : range === '90D' ? 2.1 : 3.2;
  const ordersSeries = [42, 54, 68, 72, 64, 76, 84 + ordersBoost * 8].map((v) => Math.round(v * mult));
  const deliveriesSeries = [32, 41, 56, 51, 54, 60, 68 + shipmentsBoost * 7].map((v) => Math.round(v * mult));
  const productionSeries = [24, 30, 44, 46, 40, 56, 58 + ordersBoost * 6].map((v) => Math.round(v * mult));

  const maxY = Math.max(...ordersSeries, 100) * 1.15;
  const w = 520;
  const h = 190;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toPoints = (arr) =>
    arr.map((val, i) => ({
      x: padL + (i / (arr.length - 1)) * plotW,
      y: padT + plotH - (val / maxY) * plotH,
    }));

  const pathFor = (pts) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const areaFor = (pts) =>
    `${pathFor(pts)} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const pOrders = toPoints(ordersSeries);
  const pDeliveries = toPoints(deliveriesSeries);
  const pProduction = toPoints(productionSeries);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto min-w-[360px]">
        <defs>
          <linearGradient id="opsBlueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((t, idx) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                {Math.round(maxY * t)}
              </text>
            </g>
          );
        })}

        <path d={areaFor(pOrders)} fill="url(#opsBlueFill)" />
        <path d={pathFor(pOrders)} fill="none" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathFor(pDeliveries)} fill="none" stroke="#7c3aed" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathFor(pProduction)} fill="none" stroke="#10b981" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />

        {pOrders.map((p, i) => (
          <circle key={`o-${i}`} cx={p.x} cy={p.y} r="3.4" fill="#ffffff" stroke="#2563eb" strokeWidth="2" />
        ))}
        {pDeliveries.map((p, i) => (
          <circle key={`d-${i}`} cx={p.x} cy={p.y} r="3" fill="#ffffff" stroke="#7c3aed" strokeWidth="2" />
        ))}
        {pProduction.map((p, i) => (
          <circle key={`p-${i}`} cx={p.x} cy={p.y} r="3" fill="#ffffff" stroke="#10b981" strokeWidth="2" />
        ))}

        {labels.map((lbl, i) => {
          const x = padL + (i / (labels.length - 1)) * plotW;
          return (
            <text key={lbl} x={x} y={h - 6} textAnchor="middle" fontSize="10.5" fill="#64748b" fontWeight="600">
              {lbl}
            </text>
          );
        })}
      </svg>
    </div>
  );
};

export const AgentOrbitHubSvg = ({ onSelectAgent }) => {
  const nodes = [
    { id: 'inventory', label: 'Inventory', sub: 'Agent', x: 185, y: 36, stroke: '#22d3ee', glow: '#06b6d4', agentName: 'Inventory Agent' },
    { id: 'transport', label: 'Transport', sub: 'Agent', x: 312, y: 92, stroke: '#818cf8', glow: '#6366f1', agentName: 'Transport Agent' },
    { id: 'agents', label: 'Orchestrator', sub: 'Brain', x: 312, y: 204, stroke: '#a855f7', glow: '#9333ea', agentName: 'Orchestrator Agent' },
    { id: 'operations', label: 'Operations', sub: 'Agent', x: 185, y: 256, stroke: '#38bdf8', glow: '#0284c7', agentName: 'Operations Agent' },
    { id: 'finance', label: 'Finance', sub: 'Agent', x: 58, y: 204, stroke: '#2dd4bf', glow: '#0d9488', agentName: 'Finance Agent' },
    { id: 'procurement', label: 'Procurement', sub: 'Agent', x: 58, y: 92, stroke: '#60a5fa', glow: '#2563eb', agentName: 'Procurement Agent' },
  ];

  return (
    <svg viewBox="0 0 370 296" className="w-full max-w-[370px] h-auto select-none drop-shadow-[0_12px_32px_rgba(37,99,235,0.35)]">
      <defs>
        <radialGradient id="hubCoreGrad" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#07163b" />
        </radialGradient>
        <radialGradient id="orbitGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="185" cy="148" r="126" fill="url(#orbitGlow)" />
      <circle cx="185" cy="148" r="108" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeDasharray="5 5" strokeWidth="1.4" />
      <circle cx="185" cy="148" r="74" fill="none" stroke="#60a5fa" strokeOpacity="0.25" strokeWidth="1.2" />

      {nodes.map((n) => (
        <line
          key={`line-${n.id}`}
          x1="185"
          y1="148"
          x2={n.x}
          y2={n.y}
          stroke={n.stroke}
          strokeWidth="2"
          strokeOpacity="0.65"
          strokeDasharray="4 4"
        />
      ))}

      <g>
        <circle cx="185" cy="148" r="46" fill="url(#hubCoreGrad)" stroke="#38bdf8" strokeWidth="2.5" />
        <circle cx="185" cy="148" r="52" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />
        <text x="185" y="144" textAnchor="middle" fill="#ffffff" fontSize="13.5" fontWeight="800" letterSpacing="0.06em">
          NEXUS
        </text>
        <text x="185" y="161" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="800" letterSpacing="0.1em">
          OPS AI
        </text>
      </g>

      {nodes.map((n) => (
        <g
          key={n.id}
          onClick={() => onSelectAgent?.(n.id, n.agentName)}
          className="cursor-pointer transition-opacity hover:opacity-95"
        >
          <circle cx={n.x} cy={n.y} r="33" fill="#091d4a" fillOpacity="0.92" stroke={n.stroke} strokeWidth="2.4" />
          <circle cx={n.x} cy={n.y} r="37" fill="none" stroke={n.glow} strokeOpacity="0.32" strokeWidth="2" />
          <text x={n.x} y={n.y - 1} textAnchor="middle" fill="#ffffff" fontSize="9.8" fontWeight="700">
            {n.label}
          </text>
          <text x={n.x} y={n.y + 12} textAnchor="middle" fill="#7dd3fc" fontSize="8.8" fontWeight="600">
            {n.sub}
          </text>
        </g>
      ))}
    </svg>
  );
};

export const CircularGauge = ({ percent, color, label }) => {
  const size = 62;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const dash = (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-xs font-extrabold text-slate-900">{clamped}%</span>
        {label && <span className="text-[8px] text-slate-500 mt-0.5">{label}</span>}
      </div>
    </div>
  );
};

export const LiveOperationsMap = ({
  warehouseHealthPct,
  activeShipments,
  delayedCount,
  latestEta,
  latestVendor,
  onNavigate,
}) => {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b1f4e] via-[#17367a] to-[#0d285c] border border-blue-400/25 min-h-[292px] flex flex-col justify-between p-4 shadow-inner">
      <svg
        viewBox="0 0 640 310"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-95"
      >
        <defs>
          <linearGradient id="mapWater" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id="routeGlow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <filter id="neonRoute">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g stroke="#60a5fa" strokeOpacity="0.14" strokeWidth="1">
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`g1-${i}`} x1={-80 + i * 70} y1="0" x2={120 + i * 70} y2="310" />
          ))}
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`g2-${i}`} x1={80 + i * 70} y1="0" x2={-120 + i * 70} y2="310" />
          ))}
        </g>

        <path
          d="M0,195 Q110,180 185,235 T375,270 T640,210 L640,310 L0,310 Z"
          fill="url(#mapWater)"
        />

        <g transform="translate(150,74)">
          <polygon points="0,18 46,0 92,18 46,36" fill="#3b82f6" fillOpacity="0.45" stroke="#93c5fd" strokeWidth="1" />
          <polygon points="0,18 46,36 46,56 0,38" fill="#1d4ed8" fillOpacity="0.7" />
          <polygon points="92,18 46,36 46,56 92,38" fill="#1e3a8a" fillOpacity="0.8" />
        </g>
        <g transform="translate(365,62)">
          <polygon points="0,20 58,0 116,20 58,40" fill="#6366f1" fillOpacity="0.45" stroke="#a5b4fc" strokeWidth="1" />
          <polygon points="0,20 58,40 58,64 0,44" fill="#4338ca" fillOpacity="0.72" />
          <polygon points="116,20 58,40 58,64 116,44" fill="#312e81" fillOpacity="0.82" />
        </g>
        <g transform="translate(220,162)">
          <polygon points="0,22 64,0 128,22 64,44" fill="#0ea5e9" fillOpacity="0.42" stroke="#7dd3fc" strokeWidth="1.2" />
          <polygon points="0,22 64,44 64,72 0,50" fill="#0369a1" fillOpacity="0.78" />
          <polygon points="128,22 64,44 64,72 128,50" fill="#0c4a6e" fillOpacity="0.88" />
        </g>
        <g transform="translate(465,188)">
          <polygon points="0,16 44,0 88,16 44,32" fill="#14b8a6" fillOpacity="0.45" stroke="#5eead4" strokeWidth="1" />
          <polygon points="0,16 44,32 44,50 0,34" fill="#0f766e" fillOpacity="0.78" />
          <polygon points="88,16 44,32 44,50 88,34" fill="#115e59" fillOpacity="0.85" />
        </g>

        <path
          d="M198,108 Q305,95 412,96"
          fill="none"
          stroke="url(#routeGlow)"
          strokeWidth="3.5"
          strokeDasharray="7 5"
          filter="url(#neonRoute)"
        />
        <path d="M198,112 Q245,152 280,185" fill="none" stroke="#38bdf8" strokeWidth="3" filter="url(#neonRoute)" />
        <path d="M418,118 Q365,155 312,188" fill="none" stroke="#818cf8" strokeWidth="3" filter="url(#neonRoute)" />
        <path
          d="M326,204 Q415,172 505,204"
          fill="none"
          stroke={delayedCount > 0 ? '#f43f5e' : '#22d3ee'}
          strokeWidth="3.8"
          strokeDasharray="8 5"
          filter="url(#neonRoute)"
        />

        <circle cx="92" cy="144" r="7" fill="#ef4444" fillOpacity="0.95" stroke="#fecaca" strokeWidth="2" />
        <circle cx="566" cy="136" r="6.5" fill="#f59e0b" fillOpacity="0.95" stroke="#fde68a" strokeWidth="2" />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs font-bold text-white">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          Live Operations Map
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 text-[10px]">Live</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('transport')}
          className="rounded-full bg-blue-950/75 hover:bg-blue-700 backdrop-blur-md border border-blue-400/35 px-3.5 py-1.5 text-[11.5px] font-bold text-white transition-colors cursor-pointer"
        >
          View Fleet &rarr;
        </button>
      </div>

      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-5">
        <button
          type="button"
          onClick={() => onNavigate('procurement')}
          className="text-left rounded-xl bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-indigo-400/35 px-3 py-2 text-white transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-[11px] font-extrabold text-indigo-200 truncate">{latestVendor}</div>
          <div className="text-[10.5px] font-bold text-emerald-400">Supplier (On Track)</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-left rounded-xl bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-sky-400/35 px-3 py-2 text-white transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-[11px] font-extrabold text-sky-200">Warehouse</div>
          <div className="text-[10.5px] font-bold text-amber-300">Stock Health ({warehouseHealthPct}%)</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('operations')}
          className="text-left rounded-xl bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-cyan-400/35 px-3 py-2 text-white transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-[11px] font-extrabold text-cyan-200">Factory Plant</div>
          <div className="text-[10.5px] font-bold text-emerald-400">Production (Active)</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('transport')}
          className="text-left rounded-xl bg-slate-950/75 hover:bg-slate-900/90 backdrop-blur-md border border-blue-400/35 px-3 py-2 text-white transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-[11px] font-extrabold text-blue-200">
            {activeShipments > 0 ? `${activeShipments} Truck(s) En Route` : 'Fleet Standby'}
          </div>
          <div className={`text-[10.5px] font-bold ${delayedCount > 0 ? 'text-rose-400' : 'text-cyan-300'}`}>
            {delayedCount > 0 ? `${delayedCount} Delayed • Alert` : `ETA: ${latestEta}`}
          </div>
        </button>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/10 px-3 py-1.5 text-[10.5px] font-semibold text-slate-200">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Vehicle</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-400" /> Warehouse</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-violet-400" /> Supplier</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Customer</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500" /> Risk Zone</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-cyan-300 hover:underline font-bold cursor-pointer"
        >
          Customer Orders &rarr;
        </button>
      </div>
    </div>
  );
};
