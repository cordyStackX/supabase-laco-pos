import React from "react";
import { Link, useLocation } from "react-router-dom";
import LccbLogo from "../assets/LCCB-Logo.jpeg";
import {
  DashboardGridIcon,
  StoreOrdersIcon,
  CustomersIcon,
  OnlineReportIcon,
  PosTerminalIcon,
  SalesReceiptIcon,
  SalesReportIcon,
  InventoryLayersIcon,
  RestockTruckIcon,
  AuditLogIcon,
  StaffShieldIcon,
  XIcon,
} from "../components/Icons";

const NAV_SECTIONS = [
  {
    label: null,
    items: [
      { to: "/admin-dashboard", icon: DashboardGridIcon, label: "Dashboard", adminOnly: true },
    ],
  },
  {
    label: "Online Store",
    items: [
      { to: "/orders", icon: StoreOrdersIcon, label: "Orders", adminOnly: true },
      { to: "/customers", icon: CustomersIcon, label: "Customers", adminOnly: true },
      { to: "/online-reports", icon: OnlineReportIcon, label: "Online Reports", adminOnly: true },
    ],
  },
  {
    label: "Point of Sale",
    items: [
      { to: "/dashboard", icon: PosTerminalIcon, label: "POS Terminal", adminOnly: false },
      { to: "/sales", icon: SalesReceiptIcon, label: "Sales", adminOnly: true },
      { to: "/sales-report", icon: SalesReportIcon, label: "Sales Report", adminOnly: true },
    ],
  },
  {
    label: "Inventory",
    items: [
      { to: "/stock", icon: InventoryLayersIcon, label: "Inventory", adminOnly: false, staffAllowed: true },
      { to: "/restock", icon: RestockTruckIcon, label: "Restock", adminOnly: true },
      { to: "/inventory-log", icon: AuditLogIcon, label: "Inventory Log", adminOnly: false, inventoryLog: true },
    ],
  },
  {
    label: "Administration",
    items: [
      { to: "/manage-staff", icon: StaffShieldIcon, label: "Manage Staff", adminOnly: true },
    ],
  },
];

function SidebarContent({ isAdmin, isItemVisible, isActive, onNavigate, collapsed = false }) {
  return (
    <>
      <nav className={`flex-1 overflow-y-auto py-4 ${collapsed ? "px-2 space-y-3" : "px-3 space-y-5"}`}>
        {NAV_SECTIONS.map((section, idx) => {
          const visibleItems = section.items.filter(isItemVisible);
          if (visibleItems.length === 0) return null;
          return (
            <div key={section.label || "root"}>
              {section.label && !collapsed && (
                <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {section.label}
                </p>
              )}
              {collapsed && idx > 0 && (
                <div className="mx-3 mb-2 border-t border-slate-100" />
              )}
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      className={`group flex items-center ${
                        collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
                      } rounded-xl text-sm font-medium transition-all duration-150 ${
                        active
                          ? "bg-blue-50 text-blue-700 font-semibold ring-1 ring-inset ring-blue-600/15"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 shrink-0 transition-colors ${
                          active ? "text-blue-600" : "text-slate-500 group-hover:text-slate-800"
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className={`${collapsed ? "px-2 py-3 text-center" : "px-4 py-3.5"} border-t border-slate-100`}>
        {collapsed ? (
          <span className="text-[10px] font-semibold text-slate-400">
            {isAdmin ? "ADM" : "STF"}
          </span>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium text-slate-500">LCCB Bookstore</span>
            <span>{isAdmin ? "Admin" : "Staff"} v1.0</span>
          </div>
        )}
      </div>
    </>
  );
}

export default function Sidebar({
  sidebarOpen,
  setSidebarOpen,
  collapsed = false,
  onToggleCollapse,
}) {
  const location = useLocation();

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();

  const isAdmin = user?.role === "admin";
  const canViewInventoryLogs = isAdmin || user?.canViewInventoryLogs;

  const isItemVisible = (item) => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.inventoryLog && !canViewInventoryLogs) return false;
    if (item.staffAllowed && !isAdmin && user?.role !== "sub") return false;
    return true;
  };

  const isActive = (path) => location.pathname === path;

  const brandBlock = (isCompact = false, onBrandClick = null) => {
    const content = (
      <>
        <div className="w-9 h-9 rounded-xl overflow-hidden bg-white ring-1 ring-slate-200 group-hover:ring-blue-400 shadow-xs shrink-0 transition">
          <img
            src={LccbLogo}
            alt="LCCB Logo"
            className="w-full h-full object-cover scale-125"
          />
        </div>
        {!isCompact && (
          <div className="min-w-0 text-left">
            <p className="text-sm font-bold text-slate-900 leading-tight truncate">
              LCCB Bookstore
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              {isAdmin ? "Admin Console" : "Staff Terminal"}
            </p>
          </div>
        )}
      </>
    );

    if (onBrandClick) {
      return (
        <button
          type="button"
          onClick={onBrandClick}
          title={isCompact ? "Expand sidebar" : "Minimize sidebar"}
          aria-label={isCompact ? "Expand sidebar" : "Minimize sidebar"}
          className={`group flex items-center ${
            isCompact ? "justify-center" : "gap-3 min-w-0"
          } rounded-xl cursor-pointer transition active:scale-95 focus:outline-none`}
        >
          {content}
        </button>
      );
    }

    return (
      <div className={`flex items-center ${isCompact ? "justify-center" : "gap-3 min-w-0"}`}>
        {content}
      </div>
    );
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex fixed top-0 left-0 h-full bg-white border-r border-slate-200/80 flex-col z-40 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div
          className={`h-16 flex items-center ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          } border-b border-slate-100 shrink-0`}
        >
          {brandBlock(collapsed, onToggleCollapse)}
          {!collapsed && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Minimize sidebar"
              aria-label="Minimize sidebar"
              className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              </svg>
            </button>
          )}
        </div>
        <SidebarContent
          isAdmin={isAdmin}
          isItemVisible={isItemVisible}
          isActive={isActive}
          collapsed={collapsed}
        />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed top-0 left-0 h-full w-72 bg-white border-r border-slate-200 shadow-2xl flex flex-col animate-slideIn">
            <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100 shrink-0">
              {brandBlock(false)}
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
                className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <SidebarContent
              isAdmin={isAdmin}
              isItemVisible={isItemVisible}
              isActive={isActive}
              onNavigate={() => setSidebarOpen(false)}
              collapsed={false}
            />
          </aside>
        </div>
      )}
    </>
  );
}
