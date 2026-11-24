import React from "react";
import logo from "../../assets/LCCB-Logo.jpeg";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ResetIcon,
  XIcon,
} from "../Icons";

export const uiInputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-500";

export const uiSelectClass =
  "h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition cursor-pointer focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 hover:border-slate-300";

export const uiBtnPrimary =
  "inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm shadow-blue-600/15 transition hover:bg-blue-700 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export const uiBtnSecondary =
  "inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:border-slate-300 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export const uiBtnDanger =
  "inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-rose-600 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

const TONE_MAP = {
  blue: "bg-blue-50 text-blue-600 ring-blue-600/15",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-600/15",
  amber: "bg-amber-50 text-amber-600 ring-amber-600/15",
  indigo: "bg-indigo-50 text-indigo-600 ring-indigo-600/15",
  rose: "bg-rose-50 text-rose-600 ring-rose-600/15",
  orange: "bg-orange-50 text-orange-600 ring-orange-600/15",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/15",
};

const BADGE_TONES = {
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  orange: "bg-orange-50 text-orange-700 ring-orange-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

const ACTIVE_TONE_MAP = {
  blue: "bg-blue-50/40 border-blue-500 ring-2 ring-blue-500/20 shadow-sm",
  emerald: "bg-emerald-50/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm",
  amber: "bg-amber-50/40 border-amber-500 ring-2 ring-amber-500/20 shadow-sm",
  indigo: "bg-indigo-50/40 border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm",
  rose: "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/20 shadow-sm",
  orange: "bg-orange-50/40 border-orange-500 ring-2 ring-orange-500/20 shadow-sm",
  slate: "bg-slate-100/70 border-slate-500 ring-2 ring-slate-500/20 shadow-sm",
};

const CARD_SURFACE = "rounded-2xl border shadow-[0_1px_3px_rgba(15,23,42,0.04)]";

/** Hairline-bordered SaaS card surface. */
export function Card({ children, className = "" }) {
  return (
    <div className={`${CARD_SURFACE} bg-white border-slate-200/80 ${className}`}>
      {children}
    </div>
  );
}

/** Consistent page title bar with optional subtitle and right-aligned actions. */
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

/** Unified KPI / summary metric card. Pass onClick/active to use as a filter control. */
export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  valueClass = "",
  onClick,
  active = false,
}) {
  const content = (
    <>
      {Icon && (
        <div
          className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ring-1 ring-inset ${
            TONE_MAP[tone] || TONE_MAP.blue
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
        <p className={`mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 tabular-nums truncate ${valueClass}`}>
          {value}
        </p>
        {sub && <p className="mt-0.5 text-xs text-slate-400 truncate">{sub}</p>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`${CARD_SURFACE} w-full text-left p-4 sm:p-5 flex items-center gap-4 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
          active
            ? ACTIVE_TONE_MAP[tone] || ACTIVE_TONE_MAP.blue
            : "bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-sm"
        }`}
      >
        {content}
      </button>
    );
  }

  return (
    <Card className="p-4 sm:p-5 flex items-center gap-4 transition hover:border-slate-300/80 hover:shadow-sm">
      {content}
    </Card>
  );
}

/** Pill status indicator with hairline ring. */
export function StatusBadge({ children, tone = "slate", dot = false, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ring-inset ${
        BADGE_TONES[tone] || BADGE_TONES.slate
      } ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Centered empty placeholder inside cards and tables. */
export function EmptyState({ icon: Icon, title, description, action, className = "" }) {
  return (
    <div className={`flex flex-col items-center justify-center py-12 px-4 text-center ${className}`}>
      {Icon && (
        <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      {description && <p className="text-xs text-slate-400 mt-1 max-w-xs">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Branded orbital spinner + shimmer skeleton loading experience. */
export function LoadingState({ label = "Loading...", variant = "page" }) {
  const brandedBadge = (
    <div className="flex flex-col items-center justify-center text-center">
      <div className="relative h-16 w-16 flex items-center justify-center mb-3">
        {/* Outer glowing halo */}
        <div className="absolute inset-0 rounded-full bg-blue-500/10 animate-ping" style={{ animationDuration: "2.2s" }} />
        {/* Outer clockwise ring */}
        <div className="absolute inset-0 rounded-full border-[2.5px] border-slate-200/80 border-t-blue-600 border-r-blue-500 animate-spin" />
        {/* Inner counter-clockwise ring */}
        <div className="absolute inset-1.5 rounded-full border-2 border-slate-100 border-b-sky-400 border-l-indigo-500 animate-spin-reverse" />
        {/* Center LCCB logo badge */}
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-white shadow-sm ring-1 ring-slate-200/80 flex items-center justify-center">
          <img
            src={logo}
            alt="LCCB Bookstore"
            className="h-full w-full object-cover scale-125"
          />
        </div>
      </div>

      <p className="text-sm font-semibold text-slate-800 tracking-tight">{label}</p>
      <p className="text-[11px] font-medium text-slate-400 mt-0.5">
        LCCB Bookstore System
      </p>

      {/* Indeterminate sliding shimmer progress bar */}
      <div className="mt-3 h-1 w-36 rounded-full bg-slate-200/80 overflow-hidden">
        <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-sky-400 animate-progress-slide" />
      </div>
    </div>
  );

  if (variant === "compact") {
    return <div className="py-12 px-4 flex items-center justify-center">{brandedBadge}</div>;
  }

  if (variant === "catalog") {
    return (
      <div className="p-4 space-y-5 animate-fadeIn">
        <div className="py-3 flex justify-center">{brandedBadge}</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200/70 bg-white overflow-hidden flex flex-col"
            >
              <div className="h-32 animate-shimmer border-b border-slate-100" />
              <div className="p-3.5 space-y-2.5">
                <div className="h-3.5 w-4/5 rounded-md animate-shimmer" />
                <div className="h-3 w-1/2 rounded-md animate-shimmer" />
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="h-4 w-16 rounded-md animate-shimmer" />
                  <div className="h-7 w-14 rounded-lg animate-shimmer" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto animate-fadeIn">
      {/* Header + Branded Orbital Loader Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] py-7 px-4 flex flex-col items-center justify-center">
        {brandedBadge}
      </div>

      {/* Skeleton KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200/70 bg-white p-4 sm:p-5 flex items-center gap-4"
          >
            <div className="h-11 w-11 rounded-xl animate-shimmer shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-20 rounded-md animate-shimmer" />
              <div className="h-6 w-28 rounded-lg animate-shimmer" />
            </div>
          </div>
        ))}
      </div>

      {/* Skeleton Table / Content Card */}
      <div className="rounded-2xl border border-slate-200/70 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-36 rounded-md animate-shimmer" />
            <div className="h-3 w-52 rounded-md animate-shimmer" />
          </div>
          <div className="h-8 w-24 rounded-xl animate-shimmer" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="h-9 w-9 rounded-xl animate-shimmer shrink-0" />
                <div className="space-y-2 flex-1 max-w-xs">
                  <div className="h-3.5 w-3/4 rounded-md animate-shimmer" />
                  <div className="h-2.5 w-1/2 rounded-md animate-shimmer" />
                </div>
              </div>
              <div className="h-6 w-20 rounded-full animate-shimmer hidden sm:block" />
              <div className="h-4 w-16 rounded-md animate-shimmer" />
              <div className="h-8 w-20 rounded-lg animate-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Inline error state kept within the page shell. */
export function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <div className="max-w-md mx-auto my-16">
      <Card className="p-6 text-center">
        <div className="h-11 w-11 rounded-xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-600/15 flex items-center justify-center mx-auto mb-3">
          <AlertTriangleIcon className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {message && <p className="text-sm text-rose-600 mt-1">{message}</p>}
        {onRetry && (
          <button type="button" onClick={onRetry} className={`${uiBtnPrimary} mt-4`}>
            <ResetIcon className="w-4 h-4" />
            Retry
          </button>
        )}
      </Card>
    </div>
  );
}

/** Consistent pagination bar with item range summary. */
export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  onPageChange,
}) {
  if (totalPages <= 1) return null;

  const getPages = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 4) return [1, 2, 3, 4, 5, "...", totalPages];
    if (currentPage >= totalPages - 3) {
      return [1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
  };

  const start = (currentPage - 1) * itemsPerPage + 1;
  const end = Math.min(currentPage * itemsPerPage, totalItems ?? currentPage * itemsPerPage);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/60">
      {typeof totalItems === "number" ? (
        <p className="text-xs text-slate-500 tabular-nums">
          Showing <span className="font-semibold text-slate-700">{start}</span>–
          <span className="font-semibold text-slate-700">{end}</span> of{" "}
          <span className="font-semibold text-slate-700">{totalItems}</span>
        </p>
      ) : (
        <span />
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
          disabled={currentPage === 1}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition"
        >
          <ChevronLeftIcon className="w-3.5 h-3.5" />
          Prev
        </button>

        {getPages().map((page, idx) =>
          page === "..." ? (
            <span key={`dots-${idx}`} className="px-2 text-xs text-slate-400">
              ...
            </span>
          ) : (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold transition tabular-nums ${
                currentPage === page
                  ? "bg-blue-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {page}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
          disabled={currentPage === totalPages}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition"
        >
          Next
          <ChevronRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

const MODAL_SIZES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

/** Unified accessible modal container. */
export function Modal({ open, onClose, title, subtitle, icon: Icon, iconTone = "blue", size = "md", children, footer }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${MODAL_SIZES[size] || MODAL_SIZES.md} bg-white rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden my-auto animate-fadeIn`}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || onClose) && (
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              {Icon && (
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ring-1 ring-inset ${
                    TONE_MAP[iconTone] || TONE_MAP.blue
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                {title && <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h2>}
                {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition shrink-0"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="p-6 max-h-[75vh] overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** Unified confirmation modal. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Confirm Action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "blue",
}) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" onClick={onClose} className={uiBtnSecondary}>
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={tone === "danger" ? uiBtnDanger : uiBtnPrimary}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
    </Modal>
  );
}

/** Floating toast notification stack. */
export function ToastStack({ items = [], onDismiss }) {
  if (!items.length) return null;

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] sm:w-80 pointer-events-none">
      {items.map((n) => {
        const isSuccess = n.type === "success";
        const isError = n.type === "error";
        return (
          <div
            key={n.id}
            className="pointer-events-auto bg-white rounded-xl border border-slate-200 shadow-lg px-4 py-3 flex items-start justify-between gap-3 animate-fadeIn"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  isSuccess
                    ? "bg-emerald-50 text-emerald-600"
                    : isError
                    ? "bg-rose-50 text-rose-600"
                    : "bg-blue-50 text-blue-600"
                }`}
              >
                {isSuccess ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : isError ? (
                  <AlertTriangleIcon className="w-3.5 h-3.5" />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                )}
              </div>
              <p className="text-sm font-medium text-slate-700 leading-snug break-words">
                {n.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(n.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition shrink-0"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
