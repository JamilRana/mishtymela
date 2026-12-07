"use client";

import React, { useState } from "react";
import {
  Users,
  UserPlus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  AlertCircle,
  X,
  Phone,
  Mail,
  User,
  Key,
} from "lucide-react";
import { Role } from "@prisma/client";
import {
  createUserAction,
  updateUserAction,
  toggleUserStatusAction,
  deleteUserAction,
  resetUserPasswordAction,
} from "@/actions/users";
import { useRoleStore } from "@/stores/role";
import { useHydratedLanguage } from "@/stores/language";
import { cn } from "@/lib/utils";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export const UserManagerSection: React.FC<{ users: StaffUser[] }> = ({
  users: initialUsers,
}) => {
  const { language } = useHydratedLanguage();
  const isBn = language === "bn";

  const [users, setUsers] = useState<StaffUser[]>(initialUsers);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<StaffUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetPasswordSuccess, setResetPasswordSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Global role store for simulator
  const { activeRole, setActiveRole } = useRoleStore();

  // New User Form State
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    role: "CASHIER" as Role,
    password: "",
    active: true,
  });

  const [editPassword, setEditPassword] = useState("");

  const resetForm = () => {
    setFormData({
      name: "",
      email: "",
      phone: "",
      role: "CASHIER",
      password: "",
      active: true,
    });
    setError(null);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const res = await createUserAction({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      role: formData.role,
      password: formData.password,
      active: formData.active,
    });

    setIsSubmitting(false);
    if (res.success) {
      setUsers([...users, res.user]);
      setIsAddModalOpen(false);
      resetForm();
    } else {
      setError(res.error);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordUser) return;

    if (resetPasswordValue.trim().length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setResetPasswordSuccess(null);

    const res = await resetUserPasswordAction({
      userId: resetPasswordUser.id,
      newPassword: resetPasswordValue.trim(),
    });

    setIsSubmitting(false);
    if (res.success) {
      setResetPasswordSuccess(res.message || "Password reset successfully.");
      setTimeout(() => {
        setResetPasswordUser(null);
        setResetPasswordValue("");
        setResetPasswordSuccess(null);
      }, 1500);
    } else {
      setError(res.error);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setIsSubmitting(true);
    setError(null);

    const res = await updateUserAction({
      id: editingUser.id,
      name: editingUser.name,
      email: editingUser.email,
      phone: editingUser.phone,
      role: editingUser.role,
      password: editPassword || undefined,
      active: editingUser.active,
    });

    setIsSubmitting(false);
    if (res.success) {
      setUsers(users.map((u) => (u.id === res.user.id ? res.user : u)));
      setEditingUser(null);
      setEditPassword("");
    } else {
      setError(res.error);
    }
  };

  const handleToggleStatus = async (user: StaffUser) => {
    const newStatus = !user.active;
    const res = await toggleUserStatusAction(user.id, newStatus);
    if (res.success) {
      setUsers(
        users.map((u) => (u.id === user.id ? { ...u, active: newStatus } : u))
      );
    } else {
      alert(res.error);
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm("Are you sure you want to remove this staff user?")) return;
    const res = await deleteUserAction(id);
    if (res.success) {
      setUsers(users.filter((u) => u.id !== id));
    } else {
      alert(res.error);
    }
  };

  const getRoleBadge = (role: Role) => {
    switch (role) {
      case "ADMIN":
      case "OWNER":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            <ShieldAlert className="w-3 h-3 text-purple-600" />
            Admin / Owner
          </span>
        );
      case "MANAGER":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <ShieldCheck className="w-3 h-3 text-[var(--accent)]" />
            Manager
          </span>
        );
      case "CASHIER":
      case "STAFF":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-[var(--green-soft)]">
            <Shield className="w-3 h-3 text-[var(--green)]" />
            POS Cashier
          </span>
        );
    }
  };

  return (
    <div className="bg-[var(--sheet)] border border-[var(--rule)] rounded-lg p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--rule)]">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-sm font-bold text-[var(--ink)]">Role-Based Staff Management</h2>
            <p className="text-xs text-[var(--ink-3)]">
              Manage cashiers, sweet production/store managers, and shop administrators
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsAddModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent)] hover:opacity-90 text-white rounded-md text-xs font-semibold transition-colors self-start sm:self-auto"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{isBn ? "নতুন কর্মী যোগ" : "Add Staff Member"}</span>
        </button>
      </div>

      {/* Role Simulation Banner: Allows testing navigation restrictions */}
      <div className="p-3 bg-[var(--accent)]/50 border border-[var(--rule)] rounded-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div>
          <span className="font-bold text-[var(--ink)] block sm:inline mr-2">
            {isBn ? "বর্তমান রোল প্রিভিউ:" : "Active Preview Role:"}
          </span>
          <span className="text-[var(--ink-2)] text-xs">
            {activeRole === "ADMIN" || activeRole === "OWNER"
              ? (isBn ? "সকল মডিউল উন্মুক্ত (সম্পূর্ণ সিস্টেম এক্সেস)" : "All Modules Unlocked (Full System Access)")
              : activeRole === "MANAGER"
              ? (isBn ? "শুধুমাত্র পিওএস, পণ্য ও স্টক ব্যবস্থাপনায় প্রবেশাধিকার" : "Access to POS Terminal, Products, and Inventory ONLY")
              : (isBn ? "শুধুমাত্র পিওএস কাউন্টারে প্রবেশাধিকার" : "Access to POS Terminal ONLY")}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-[var(--ink-2)] font-semibold">
            {isBn ? "পরীক্ষা করুন:" : "Test As:"}
          </span>
          {(["ADMIN", "MANAGER", "CASHIER"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setActiveRole(r)}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-bold transition-all border",
                activeRole === r
                  ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                  : "bg-[var(--sheet)] text-[var(--ink-2)] border-[var(--rule-strong)] hover:bg-[var(--well)]"
              )}
            >
              {r === "ADMIN" ? (isBn ? "অ্যাডমিন" : "Admin") : r === "MANAGER" ? (isBn ? "ম্যানেজার" : "Manager") : (isBn ? "ক্যাশিয়ার" : "Cashier")}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Table */}
      <div className="overflow-x-auto border border-[var(--rule)] rounded-md">
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead className="bg-[var(--well)] border-b border-[var(--rule)] text-[var(--ink-2)] font-semibold text-xs">
            <tr>
              <th className="py-2.5 px-3">{isBn ? "কর্মীর নাম" : "Staff Member"}</th>
              <th className="py-2.5 px-3">{isBn ? "যোগাযোগ" : "Contact"}</th>
              <th className="py-2.5 px-3">{isBn ? "দায়িত্ব / রোল" : "Assigned Role"}</th>
              <th className="py-2.5 px-3">{isBn ? "অবস্থা" : "Status"}</th>
              <th className="py-2.5 px-3 text-right">{isBn ? "অ্যাকশন" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule)]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[var(--well)]/70 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[var(--well)] border border-[var(--rule)] flex items-center justify-center font-bold text-[var(--ink-2)] text-xs">
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <span className="font-semibold text-[var(--ink)] block leading-tight">{u.name}</span>
                      <span className="text-xs text-[var(--ink-3)] font-mono mt-0.5">{u.email}</span>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <span className="text-[var(--ink-2)] font-mono text-xs">
                    {u.phone || "—"}
                  </span>
                </td>
                <td className="py-2.5 px-3">{getRoleBadge(u.role)}</td>
                <td className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(u)}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold transition-colors",
                      u.active
                        ? "bg-[var(--green-soft)] text-[var(--green)] hover:bg-emerald-100"
                        : "bg-[var(--well)] text-[var(--ink-3)] hover:bg-[var(--rule)]"
                    )}
                    title="Click to toggle active status"
                  >
                    {u.active ? (
                      <>
                        <CheckCircle className="w-3 h-3 text-[var(--green)]" /> Active
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3 h-3 text-[var(--ink-3)]" /> Disabled
                      </>
                    )}
                  </button>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUser({ ...u });
                        setError(null);
                      }}
                      className="p-1 text-[var(--ink-3)] hover:text-[var(--accent)] rounded transition-colors"
                      title="Edit staff details"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPasswordUser({ ...u });
                        setResetPasswordValue("");
                        setError(null);
                        setResetPasswordSuccess(null);
                      }}
                      className="p-1 text-[var(--ink-3)] hover:text-[var(--amber)] rounded transition-colors"
                      title={isBn ? "পাসওয়ার্ড রিসেট করুন" : "Reset Password"}
                    >
                      <Key className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.id)}
                      className="p-1 text-[var(--ink-3)] hover:text-[var(--red)] rounded transition-colors"
                      title="Remove staff member"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role Capabilities Reference Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 text-xs">
        <div className="p-3 bg-[var(--well)] border border-[var(--rule)] rounded-md space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-purple-900">
            <ShieldAlert className="w-3.5 h-3.5 text-purple-600" />
            <span>Admin / Owner</span>
          </div>
          <p className="text-[var(--ink-2)] text-xs leading-relaxed">
            Full system control. View financial accounts, manage bank balances, staff roles, and shop configuration.
          </p>
        </div>

        <div className="p-3 bg-[var(--well)] border border-[var(--rule)] rounded-md space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-blue-900">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Store / Kitchen Manager</span>
          </div>
          <p className="text-[var(--ink-2)] text-xs leading-relaxed">
            Permitted access to POS Terminal, Products/Sweets Catalog, and Inventory Stock management only.
          </p>
        </div>

        <div className="p-3 bg-[var(--well)] border border-[var(--rule)] rounded-md space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-emerald-900">
            <Shield className="w-3.5 h-3.5 text-[var(--green)]" />
            <span>Counter POS Cashier</span>
          </div>
          <p className="text-[var(--ink-2)] text-xs leading-relaxed">
            Permitted access to POS Checkout Counter only. Restricted from all back-office admin and reports.
          </p>
        </div>
      </div>

      {/* Add Staff Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-[var(--sheet)] rounded-lg shadow-xl w-full max-w-md p-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)] mb-4">
              <h3 className="font-bold text-[var(--ink)] text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--accent)]" />
                Add New Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-[var(--ink-3)] hover:text-[var(--ink-2)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 p-2.5 bg-[var(--red-soft)] border border-[var(--red-soft)] rounded text-xs text-[var(--red)] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--red)]" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kamal Uddin"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Email (Login ID)</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. kamal@mouchaksweets.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-medium block mb-1">Contact Phone</label>
                <input
                  type="text"
                  placeholder="e.g. 017xxxxxxxx"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)] font-mono"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Assigned Role</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as Role })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-[var(--sheet)]"
                >
                  <option value="CASHIER">POS Cashier (Counter Checkout Only)</option>
                  <option value="MANAGER">Store / Kitchen Manager (Inventory, Sweet Production & Reports)</option>
                  <option value="ADMIN">Administrator / Owner (Full System Control)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="active-toggle"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="rounded text-[var(--accent)] focus:ring-[var(--accent)] w-4 h-4"
                />
                <label htmlFor="active-toggle" className="text-[var(--ink-2)] font-medium cursor-pointer">
                  Account is Active & Permitted to Login
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--rule)] mt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] hover:bg-[var(--well)] text-[var(--ink-2)] rounded-md font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-[var(--accent)] hover:opacity-90 disabled:opacity-50 text-white rounded-md font-bold"
                >
                  {isSubmitting ? "Creating..." : "Create Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-[var(--sheet)] rounded-lg shadow-xl w-full max-w-md p-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)] mb-4">
              <h3 className="font-bold text-[var(--ink)] text-sm flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-[var(--accent)]" />
                Edit Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-[var(--ink-3)] hover:text-[var(--ink-2)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 p-2.5 bg-[var(--red-soft)] border border-[var(--red-soft)] rounded text-xs text-[var(--red)] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--red)]" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleUpdateUser} className="space-y-3 text-xs">
              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingUser.name}
                  onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editingUser.email}
                  onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-medium block mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={editingUser.phone}
                  onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)] font-mono"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-medium block mb-1">New Password (leave blank to keep current)</label>
                <input
                  type="password"
                  minLength={6}
                  placeholder="Leave empty to keep unchanged"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-semibold block mb-1">Assigned Role</label>
                <select
                  value={editingUser.role}
                  onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value as Role })}
                  className="w-full px-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-[var(--sheet)]"
                >
                  <option value="CASHIER">POS Cashier (Counter Checkout Only)</option>
                  <option value="MANAGER">Store / Kitchen Manager (Inventory & Reports)</option>
                  <option value="ADMIN">Administrator / Owner (Full Control)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="edit-active-toggle"
                  checked={editingUser.active}
                  onChange={(e) => setEditingUser({ ...editingUser, active: e.target.checked })}
                  className="rounded text-[var(--accent)] focus:ring-[var(--accent)] w-4 h-4"
                />
                <label htmlFor="edit-active-toggle" className="text-[var(--ink-2)] font-medium cursor-pointer">
                  Account is Active
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--rule)] mt-4">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] hover:bg-[var(--well)] text-[var(--ink-2)] rounded-md font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-[var(--accent)] hover:opacity-90 disabled:opacity-50 text-white rounded-md font-bold"
                >
                  {isSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Reset Password Modal */}
      {resetPasswordUser && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-[var(--sheet)] rounded-lg shadow-xl w-full max-w-md p-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)] mb-4">
              <h3 className="font-bold text-[var(--ink)] text-sm flex items-center gap-2">
                <Key className="w-4 h-4 text-[var(--amber)]" />
                <span>
                  {isBn ? "পাসওয়ার্ড রিসেট: " : "Reset Password for: "}
                  <span className="text-[var(--accent)]">{resetPasswordUser.name}</span>
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setResetPasswordUser(null)}
                className="text-[var(--ink-3)] hover:text-[var(--ink-2)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetPasswordSuccess && (
              <div className="mb-3 p-2.5 bg-[var(--green-soft)] border border-[var(--green-soft)] rounded text-xs text-emerald-800 flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 shrink-0 text-[var(--green)]" />
                <span>{resetPasswordSuccess}</span>
              </div>
            )}

            {error && (
              <div className="mb-3 p-2.5 bg-[var(--red-soft)] border border-[var(--red-soft)] rounded text-xs text-[var(--red)] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--red)]" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="space-y-3 text-xs">
              <div className="p-2.5 bg-[var(--well)] border border-[var(--rule)] rounded text-[var(--ink-2)] space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-3)] font-semibold">{isBn ? "ইউজার ইমেইল" : "User Email"}:</span>
                  <span className="font-mono font-medium text-[var(--ink)]">{resetPasswordUser.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-3)] font-semibold">{isBn ? "ইউজার রোল" : "Assigned Role"}:</span>
                  <span className="font-semibold text-[var(--ink)]">{resetPasswordUser.role}</span>
                </div>
              </div>

              <div>
                <label className="text-[var(--ink-2)] font-bold block mb-1">
                  {isBn ? "নতুন পাসওয়ার্ড নির্ধারণ করুন" : "Set New Password"} *
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder={isBn ? "কমপক্ষে ৬ অক্ষর" : "Minimum 6 characters"}
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-[var(--rule-strong)] rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-medium"
                  />
                </div>
                <p className="text-xs text-[var(--ink-3)] mt-1">
                  {isBn
                    ? "রিসেট করার পর ব্যবহারকারী এই নতুন পাসওয়ার্ড দিয়ে তাৎক্ষণিক লগইন করতে পারবেন।"
                    : "The staff member can immediately log in with this new password."}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--rule)] mt-4">
                <button
                  type="button"
                  onClick={() => setResetPasswordUser(null)}
                  className="px-3 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] hover:bg-[var(--well)] text-[var(--ink-2)] rounded-md font-semibold"
                >
                  {isBn ? "বাতিল" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-[var(--accent)] hover:opacity-90 disabled:bg-amber-400 text-white rounded-md font-bold flex items-center gap-1.5"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? (isBn ? "রিসেট হচ্ছে..." : "Resetting...") : (isBn ? "পাসওয়ার্ড রিসেট করুন" : "Reset Password")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
