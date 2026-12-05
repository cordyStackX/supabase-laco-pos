import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearSession } from "../lib/api";
import { LogOutIcon } from "../components/Icons";
import { ConfirmDialog } from "../components/ui/Primitives";
import LccbLogo from "../assets/LCCB-Logo.jpeg";

export default function TopNavbar({ title, onMenuToggle }) {
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();

  const confirmLogout = () => {
    clearSession();
    navigate("/");
  };

  const initials = (user?.name || "A")
    .split(" ")
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shrink-0">
      <div className="flex items-center justify-between px-4 sm:px-6 h-full">
        {/* Left: mobile logo toggle + title */}
        <div className="flex items-center gap-3 min-w-0">
          {onMenuToggle && (
            <button
              type="button"
              onClick={onMenuToggle}
              title="Open sidebar"
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl overflow-hidden bg-white ring-1 ring-slate-200 hover:ring-blue-400 shadow-xs shrink-0 transition active:scale-95 cursor-pointer"
            >
              <img
                src={LccbLogo}
                alt="LCCB Logo"
                className="w-full h-full object-cover scale-125"
              />
            </button>
          )}
          <h1 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
        </div>

        {/* Right: profile + logout */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shadow-xs">
              {initials}
            </div>
            <div className="hidden sm:flex flex-col pr-1">
              <p className="text-xs font-semibold text-slate-800 leading-tight">
                {user?.name || "Admin"}
              </p>
              <p className="text-[10px] font-medium text-slate-400">
                {user?.role === "admin" ? "Administrator" : "Staff"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition"
          >
            <LogOutIcon className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={confirmLogout}
        title="Confirm logout"
        message="Are you sure you want to log out of your current session?"
        confirmLabel="Log out"
        cancelLabel="Cancel"
        tone="danger"
      />
    </header>
  );
}
