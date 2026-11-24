import React, { useId } from "react";

export default function Sparkline({ data, color = "#2563EB", width = 92, height = 42, strokeWidth = 2.2 }) {
  const gradId = useId();

  if (!data || data.length === 0) {
    return (
      <div className="w-20 h-10 flex items-center justify-center">
        <span className="text-[10px] text-slate-300 font-medium">no data</span>
      </div>
    );
  }

  const nums = data.map(Number);
  const pts = nums.length === 1 ? [nums[0], nums[0]] : nums;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const padX = 3;
  const padY = 4;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const stepX = usableW / Math.max(pts.length - 1, 1);

  const points = pts.map((n, i) => {
    const x = padX + i * stepX;
    const y = padY + usableH - ((n - min) / range) * usableH;
    return [x, y];
  });

  // Smooth cubic bezier path
  const buildSmoothPath = (coords) => {
    if (coords.length === 0) return "";
    if (coords.length === 1) return `M ${coords[0][0]} ${coords[0][1]}`;
    let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const [x0, y0] = coords[i];
      const [x1, y1] = coords[i + 1];
      const cpx = (x0 + x1) / 2;
      d += ` C ${cpx.toFixed(1)} ${y0.toFixed(1)}, ${cpx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(points);
  const lastPt = points[points.length - 1];
  const firstPt = points[0];
  const areaPath = `${linePath} L ${lastPt[0].toFixed(1)} ${height} L ${firstPt[0].toFixed(1)} ${height} Z`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={lastPt[0]}
        cy={lastPt[1]}
        r={2.8}
        fill="#ffffff"
        stroke={color}
        strokeWidth={2}
      />
    </svg>
  );
}
