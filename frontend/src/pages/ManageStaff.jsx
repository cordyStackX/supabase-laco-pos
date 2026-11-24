import React, { useEffect, useState } from "react";
import Layout from "./Layout";
import { api } from "../lib/api";
import { UsersIcon } from "../components/Icons";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
  uiBtnPrimary,
  uiInputClass,
} from "../components/ui/Primitives";

export default function ManageStaff() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [canViewInventoryLogs, setCanViewInventoryLogs] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [confirmAccess, setConfirmAccess] = useState(null);

  const loadStaff = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await api.get("/admin/staff");
      setStaff(data.staff || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const createStaff = async (event) => {
    event.preventDefault();
    setFormError("");
    setFormSuccess("");
    setCreating(true);

    try {
      const data = await api.post("/admin/staff", {
        username: username.trim(),
        password,
        role: "sub",
        canViewInventoryLogs,
      });
      setStaff((current) =>
        [...current, data.staff].sort((a, b) => a.username.localeCompare(b.username))
      );
      setUsername("");
      setPassword("");
      setCanViewInventoryLogs(false);
      setFormSuccess(data.message || "Account created");
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const toggleAccess = async (id, allow) => {
    setFormError("");
    try {
      await api.put(`/admin/staff/${id}/access`, { allow });
      setStaff((prev) =>
        prev.map((member) =>
          member.id === id ? { ...member, canViewInventoryLogs: allow } : member
        )
      );
    } catch (err) {
      setFormError(err.message || "Failed to update permission");
    } finally {
      setConfirmAccess(null);
    }
  };

  if (loading) {
    return (
      <Layout title="Manage Staff">
        <LoadingState label="Loading staff members..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Manage Staff">
        <div className="p-4 sm:p-6">
          <ErrorState title="Unable to load staff" message={error} onRetry={loadStaff} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Manage Staff">
      <div className="p-4 sm:p-6 space-y-6 max-w-[1400px] mx-auto">
        <PageHeader
          title="Manage Staff"
          subtitle="Create sub-admin accounts and control inventory log permissions"
        />

        {/* CREATE STAFF CARD */}
        <Card className="p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900">Create Sub-Admin Account</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Only sub-admin staff accounts can be provisioned here.
            </p>
          </div>

          <form onSubmit={createStaff} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <div>
                <label htmlFor="staff-username" className="block mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Username
                </label>
                <input
                  id="staff-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="off"
                  required
                  className={uiInputClass}
                  placeholder="Enter username"
                />
              </div>

              <div>
                <label htmlFor="staff-password" className="block mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Password
                </label>
                <input
                  id="staff-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  className={uiInputClass}
                  placeholder="At least 8 characters"
                />
              </div>

              <div>
                <span className="block mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Account Role
                </span>
                <div className="h-10 flex items-center rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 text-sm font-medium text-blue-700">
                  Sub-admin
                </div>
              </div>

              <button type="submit" disabled={creating} className={`${uiBtnPrimary} w-full`}>
                {creating ? "Creating..." : "Create Account"}
              </button>
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={canViewInventoryLogs}
                onChange={(event) => setCanViewInventoryLogs(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Allow this sub-admin to view Inventory Logs
            </label>

            {(formError || formSuccess) && (
              <div
                role="status"
                className={`rounded-xl px-4 py-2.5 text-sm font-medium border ${
                  formError
                    ? "bg-rose-50 border-rose-200 text-rose-700"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                {formError || formSuccess}
              </div>
            )}
          </form>
        </Card>

        {/* STAFF DIRECTORY */}
        <Card className="overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Staff Members</h2>
              <p className="text-xs text-slate-500 mt-0.5">Active POS and inventory accounts</p>
            </div>
            <StatusBadge tone="slate" className="tabular-nums">
              {staff.length} member{staff.length === 1 ? "" : "s"}
            </StatusBadge>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Username
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Inventory Log Access
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState icon={UsersIcon} title="No staff accounts yet" />
                    </td>
                  </tr>
                ) : (
                  staff.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">
                        {member.username}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                        <StatusBadge tone={member.role === "sub" ? "blue" : "indigo"}>
                          {member.role === "sub" ? "Sub-admin" : "Admin"}
                        </StatusBadge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <StatusBadge tone={member.canViewInventoryLogs ? "emerald" : "rose"} dot>
                          {member.canViewInventoryLogs ? "Allowed" : "Denied"}
                        </StatusBadge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        {member.role === "sub" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAccess({
                                id: member.id,
                                username: member.username,
                                allow: !member.canViewInventoryLogs,
                              })
                            }
                            className={`inline-flex items-center h-8 px-3 rounded-lg text-xs font-semibold transition ${
                              member.canViewInventoryLogs
                                ? "border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                                : "bg-blue-600 text-white hover:bg-blue-700"
                            }`}
                          >
                            {member.canViewInventoryLogs ? "Revoke Access" : "Grant Access"}
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">Full access</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAccess)}
        onClose={() => setConfirmAccess(null)}
        onConfirm={() => {
          if (confirmAccess) {
            toggleAccess(confirmAccess.id, confirmAccess.allow);
          }
        }}
        title={confirmAccess?.allow ? "Grant Inventory Log Access" : "Revoke Inventory Log Access"}
        message={
          confirmAccess
            ? `Are you sure you want to ${confirmAccess.allow ? "grant" : "revoke"} inventory log access for "${confirmAccess.username}"?`
            : ""
        }
        confirmLabel="Yes"
        cancelLabel="No"
        tone={confirmAccess?.allow ? "blue" : "danger"}
      />
    </Layout>
  );
}
