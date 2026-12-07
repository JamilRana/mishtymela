"use client";

import React, { useState } from "react";
import { Award, Plus, Trash2, Edit2, Check, X, AlertCircle } from "lucide-react";
import { createBrandAction, updateBrandAction, deleteBrandAction } from "@/actions/brands";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useHydratedLanguage } from "@/stores/language";
import { toBnDigits } from "@/lib/bangla-numbers";

interface BrandItem {
  id: string;
  name: string;
}

export const BrandSettingsSection: React.FC<{
  brands: BrandItem[];
}> = ({ brands }) => {
  const { language } = useHydratedLanguage();
  const isBn = language === "bn";

  const [newBrandName, setNewBrandName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deletingBrand, setDeletingBrand] = useState<BrandItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newBrandName.trim();
    if (!name) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await createBrandAction({ name });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNewBrandName("");
    } catch (err: any) {
      setError(err?.message || "Failed to create brand");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (id: string) => {
    const name = editingName.trim();
    if (!name) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await updateBrandAction(id, { name });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setEditingId(null);
    } catch (err: any) {
      setError(err?.message || "Failed to update brand");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingBrand) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res = await deleteBrandAction(deletingBrand.id);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setDeletingBrand(null);
    } catch (err: any) {
      setError(err?.message || "Failed to delete brand");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-[var(--sheet)] rounded-[var(--r)] border border-[var(--rule)] overflow-hidden p-6">
      <div className="flex items-center gap-3 pb-4 border-b border-[var(--rule)] mb-6">
        <div className="w-10 h-10 rounded-[var(--r-sm)] bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
          <Award className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">
            {isBn ? "পণ্য ও মিষ্টির ব্র্যান্ড" : "Brands & Manufacturers"}
          </h2>
          <p className="text-xs text-[var(--ink-3)] mt-0.5">
            {isBn
              ? "পণ্য শ্রেণিবিভাগের জন্য ব্র্যান্ড তৈরি ও পরিচালনা করুন"
              : "Manage item brands and manufacturer associations"}
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-[var(--red-soft)] text-[var(--red)] text-xs rounded-[var(--r-sm)] border border-[var(--red-soft)] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Form */}
      <form onSubmit={handleCreate} className="flex gap-2 mb-6">
        <input
          type="text"
          value={newBrandName}
          onChange={(e) => setNewBrandName(e.target.value)}
          placeholder={isBn ? "নতুন ব্র্যান্ডের নাম লিখুন..." : "Enter brand name..."}
          className="flex-1 px-3 py-2 text-xs bg-[var(--well)] border border-[var(--rule)] rounded-[var(--r-sm)] focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium"
        />
        <button
          type="submit"
          disabled={isSubmitting || !newBrandName.trim()}
          className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-[var(--r-sm)] transition disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? "যোগ করুন" : "Add Brand"}</span>
        </button>
      </form>

      {/* Brands List */}
      <div className="space-y-2">
        {brands.length === 0 ? (
          <div className="text-center py-6 text-xs text-[var(--ink-3)]">
            {isBn ? "কোন ব্র্যান্ড তৈরি করা হয়নি" : "No brands created yet"}
          </div>
        ) : (
          brands.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between p-3 rounded-[var(--r-sm)] bg-[var(--well)] hover:bg-[var(--well)]/80 transition border border-[var(--rule)]"
            >
              {editingId === b.id ? (
                <div className="flex items-center gap-2 flex-1 mr-2">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs bg-[var(--sheet)] border border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium"
                    autoFocus
                  />
                  <button
                    onClick={() => handleUpdate(b.id)}
                    disabled={isSubmitting}
                    className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1.5 bg-[var(--rule)] text-[var(--ink-2)] rounded-lg hover:bg-[var(--rule-strong)] transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-xs font-bold text-[var(--ink)]">{b.name}</span>
              )}

              {editingId !== b.id && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setEditingId(b.id);
                      setEditingName(b.name);
                    }}
                    className="p-1.5 text-[var(--ink-3)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] rounded-lg transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeletingBrand(b)}
                    className="p-1.5 text-[var(--ink-3)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] rounded-lg transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={!!deletingBrand}
        onOpenChange={(open) => !open && setDeletingBrand(null)}
        title={isBn ? "ব্র্যান্ড মুছে ফেলা নিশ্চিত করুন" : "Confirm Delete Brand"}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে "${deletingBrand?.name}" ব্র্যান্ডটি মুছে ফেলতে চান?`
            : `Are you sure you want to delete brand "${deletingBrand?.name}"?`
        }
        confirmLabel={isBn ? "মুছে ফেলুন" : "Delete"}
        variant="danger"
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
};
