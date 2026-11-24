import React from "react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/LCCB-Logo.jpeg";
import cover from "../assets/cover.jpg";
import {
  ShoppingBagIcon,
  ChartIcon,
  PackageIcon,
} from "../components/Icons";

const HIGHLIGHTS = [
  { icon: ShoppingBagIcon, label: "Track sales and transactions" },
  { icon: PackageIcon, label: "Manage inventory and stock" },
  { icon: ChartIcon, label: "View analytics and reports" },
];

export default function StartPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full flex bg-slate-50 text-slate-900">
      {/* LEFT SIDE BRANDING */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-slate-950">
        <img
          src={cover}
          alt="LCCB Bookstore Cover"
          className="absolute inset-0 w-full h-full object-cover"
        />

        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-blue-950/85 to-blue-800/75" />

        <div className="relative z-10 flex flex-col justify-center px-14 xl:px-16 text-white">
          <div className="flex items-center gap-3.5 mb-10">
            <div className="w-12 h-12 rounded-2xl overflow-hidden bg-white shadow-lg ring-4 ring-white/20 shrink-0">
              <img
                src={logo}
                alt="LCCB Logo"
                className="w-full h-full object-cover scale-125"
              />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">LCCB Bookstore</p>
              <p className="text-xs text-blue-200/80 font-medium">Point of Sale System</p>
            </div>
          </div>

          <h2 className="text-4xl font-bold mb-4 leading-tight tracking-tight">
            Welcome to LCCB Bookstore
          </h2>
          <p className="text-base text-blue-100/90 mb-10 max-w-md leading-relaxed">
            Manage sales, inventory, online orders, and reports cleanly from one workspace.
          </p>

          <div className="space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-white/12 border border-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-blue-100" />
                  </div>
                  <span className="text-sm text-blue-50/90 font-medium">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT SIDE ACTIONS */}
      <div className="w-full lg:w-1/2 min-h-screen overflow-y-auto flex items-center justify-center px-4 sm:px-8 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-7 sm:p-9">
          {/* Header */}
          <div className="flex items-center gap-3.5 mb-7">
            <div className="lg:hidden w-11 h-11 rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-xs shrink-0">
              <img
                src={logo}
                alt="LCCB Logo"
                className="w-full h-full object-cover scale-125"
              />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Get Started
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Access your LCCB Bookstore register and dashboard
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Log In
            </button>

            <button
              type="button"
              onClick={() => navigate("/signin")}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 hover:border-slate-300 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Sign Up
            </button>
          </div>

          <p className="mt-6 text-xs text-slate-400 text-center">
            First-time setup? Use Sign Up to create the initial administrator account.
          </p>
        </div>
      </div>
    </div>
  );
}
