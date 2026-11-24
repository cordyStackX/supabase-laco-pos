import React, { useId } from "react";

export default function MiniDonut({ percent = 0, color = "#2563EB", size = 64, strokeWidth = 7 }) {
  const gradId = useId();
  const R = (size - strokeWidth) / 2;
  const C = 2 * Math.PI * R;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const offset = C * (1 - clamped / 100);
  const c = size / 2;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={1} />
          <stop offset="100%" stopColor={color} stopOpacity={0.75} />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={R} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${c} ${c})`}
        className="transition-all duration-700"
      />
      <text
        x={c}
        y={c}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size / 4.8}
        fontWeight={800}
        fill="#0f172a"
      >
        {clamped}%
      </text>
    </svg>
  );
}
