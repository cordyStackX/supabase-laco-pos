import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/LCCB-Logo.jpeg";
import cover from "../assets/gg.jpg";
import { api } from "../lib/api";
import {
  UserIcon,
  LockIcon,
  ShoppingBagIcon,
  ChartIcon,
  PackageIcon,
  EyeIcon,
  EyeOffIcon,
} from "../components/Icons";

const fieldClass =
  "w-full h-11 pl-10 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 " +
  "focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition";

export default function SignUp() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const flashError = (message) => {
    setError(message);
    setTimeout(() => setError(""), 4000);
  };

  const handleSignUp = async (e) => {
    e.preventDefault();

    if (!username || !password || !confirmPassword) {
      flashError("Please fill in all fields.");
      return;
    }

    if (password.length < 8) {
      flashError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      flashError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      // Bootstrap only: the server rejects this once any admin exists, and
      // always creates an admin. Additional staff accounts are created by a
      // signed-in admin from Manage Staff.
      const data = await api.post("/register", { username, password });

      if (data.success) {
        setSuccess("Administrator account created successfully!");
        setTimeout(() => navigate("/login"), 1200);
      } else {
        flashError(data.message || "Registration failed.");
      }
    } catch (err) {
      flashError(err.message || "Server error. Try again later.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-50 text-slate-900">
      {/* LEFT SIDE BRANDING */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-slate-950">
        <img
          src={cover}
          alt="Signup Cover"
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
            Create Your Account
          </h2>
          <p className="text-base text-blue-100/90 mb-10 max-w-md leading-relaxed">
            Set up the initial administrator account. An administrator can add sub-admins later.
          </p>

          <div className="space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/12 border border-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <ShoppingBagIcon className="w-5 h-5 text-blue-100" />
              </div>
              <span className="text-sm text-blue-50/90 font-medium">Track sales and transactions</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/12 border border-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <PackageIcon className="w-5 h-5 text-blue-100" />
              </div>
              <span className="text-sm text-blue-50/90 font-medium">Manage inventory and stock</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/12 border border-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <ChartIcon className="w-5 h-5 text-blue-100" />
              </div>
              <span className="text-sm text-blue-50/90 font-medium">View analytics and reports</span>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDE FORM */}
      <div className="w-full lg:w-1/2 min-h-screen overflow-y-auto flex items-center justify-center px-4 sm:px-8 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-7 sm:p-9">
          {/* Header */}
          <div className="flex items-center gap-3.5 mb-6">
            <div className="lg:hidden w-11 h-11 rounded-2xl overflow-hidden shadow-xs bg-white border border-slate-200 shrink-0">
              <img
                src={logo}
                alt="LCCB Logo"
                className="w-full h-full object-cover scale-125"
              />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Sign Up
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Create the initial administrator account
              </p>
            </div>
          </div>

          {/* Notification Banners */}
          {error && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSignUp} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-900 text-xs leading-relaxed">
              First-run setup only. This form creates the initial administrator
              account and stops working once one exists. To add staff later, sign
              in as an administrator and use <strong>Manage Staff</strong>.
            </div>

            <div>
              <label className="block mb-1.5 text-sm font-medium text-slate-700">
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className={`${fieldClass} pr-3.5`}
                />
              </div>
            </div>

            <div>
              <label className="block mb-1.5 text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <LockIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={`${fieldClass} pr-11`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                >
                  {showPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block mb-1.5 text-sm font-medium text-slate-700">
                Confirm Password
              </label>
              <div className="relative">
                <LockIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={`${fieldClass} pr-11`}
                />
                <button
                  type="button"
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                >
                  {showConfirmPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {submitting ? "Creating..." : "Create Administrator"}
            </button>
          </form>

          {/* Links */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="text-slate-500 hover:text-slate-900 transition"
            >
              &larr; Back to Home
            </button>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="text-blue-600 hover:text-blue-700 transition"
            >
              Already have an account? Log in
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
