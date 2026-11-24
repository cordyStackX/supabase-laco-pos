export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function toLocalDateStr(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function toLocalMonthStr(value) {
  return toLocalDateStr(value).slice(0, 7);
}

export function openPrintWindow(html, onBlocked) {
  const win = window.open("", "_blank");
  if (!win) {
    if (onBlocked) onBlocked();
    return false;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}

const ALIGN_CLASS = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function renderCell(cell, defaultAlign = "left") {
  const isObj = cell !== null && typeof cell === "object";
  const value = isObj ? cell.value : cell;
  const align = (isObj && cell.align) || defaultAlign;
  const colspan = isObj && cell.colspan ? ` colspan="${Number(cell.colspan)}"` : "";
  const classes = [ALIGN_CLASS[align] || "text-left"];
  if (isObj && cell.muted) classes.push("cell-muted");
  if (isObj && cell.strike) classes.push("cell-strike");
  if (isObj && cell.mono) classes.push("cell-mono");
  return `<td${colspan} class="${classes.join(" ")}">${escapeHtml(value)}</td>`;
}

function renderSection({ title, columns = [], rows = [], footerCells = [] }) {
  const headingHtml = title ? `<h2 class="section-title">${escapeHtml(title)}</h2>` : "";
  const theadHtml = columns
    .map(
      (col) =>
        `<th class="${ALIGN_CLASS[col.align] || "text-left"}">${escapeHtml(col.label)}</th>`
    )
    .join("");
  const tbodyHtml = rows
    .map((row) => {
      const cells = Array.isArray(row) ? row : row.cells || [];
      return `<tr>${cells
        .map((cell, idx) => renderCell(cell, columns[idx]?.align || "left"))
        .join("")}</tr>`;
    })
    .join("");
  const tfootHtml =
    footerCells.length > 0
      ? `<tfoot><tr class="total-row">${footerCells
          .map((cell) => renderCell(cell, "left"))
          .join("")}</tr></tfoot>`
      : "";

  return `
    <section class="report-section">
      ${headingHtml}
      <table>
        <thead><tr>${theadHtml}</tr></thead>
        <tbody>${tbodyHtml}</tbody>
        ${tfootHtml}
      </table>
    </section>
  `;
}

export function buildPrintReportHtml({
  docTitle,
  heading,
  subtitle,
  summaryCards = [],
  sections = [],
  footerText = `LCCB Bookstore — Generated ${new Date().toLocaleString()}`,
}) {
  const summaryHtml =
    summaryCards.length > 0
      ? `<div class="summary">${summaryCards
          .map(
            (card) =>
              `<div class="summary-card"><div class="label">${escapeHtml(card.label)}</div><div class="value">${escapeHtml(card.value)}</div></div>`
          )
          .join("")}</div>`
      : "";

  return `<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(docTitle)}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; padding: 36px; color: #1f2937; background: #fff; }
        .header { text-align: center; margin-bottom: 28px; padding-bottom: 16px; border-bottom: 2px solid #2563eb; }
        .header h1 { font-size: 24px; color: #1e3a8a; }
        .header p { color: #6b7280; margin-top: 4px; font-size: 14px; }
        .summary { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; margin-bottom: 24px; }
        .summary-card { min-width: 140px; text-align: center; padding: 12px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; }
        .summary-card .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
        .summary-card .value { font-size: 19px; font-weight: 700; color: #1e3a8a; margin-top: 4px; }
        .report-section { margin-top: 22px; }
        .section-title { font-size: 14px; font-weight: 700; color: #1e293b; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 10px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #2563eb; color: #fff; padding: 9px 12px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
        td { padding: 9px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; vertical-align: top; }
        tr:nth-child(even) td { background: #f9fafb; }
        tr { page-break-inside: avoid; break-inside: avoid; }
        .total-row td { font-weight: 700; font-size: 14px; border-top: 2px solid #2563eb; border-bottom: none; background: #eff6ff; color: #1e3a8a; }
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right { text-align: right; white-space: nowrap; }
        .cell-muted { color: #64748b; }
        .cell-strike { color: #94a3b8; text-decoration: line-through; }
        .cell-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
        .footer { text-align: center; margin-top: 30px; padding-top: 14px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; }
        @media print {
          body { padding: 16px; }
          .report-section { margin-top: 18px; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${escapeHtml(heading)}</h1>
        <p>${escapeHtml(subtitle)}</p>
      </div>
      ${summaryHtml}
      ${sections.map(renderSection).join("")}
      <div class="footer">${escapeHtml(footerText)}</div>
    </body>
  </html>`;
}
