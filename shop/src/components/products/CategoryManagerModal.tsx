"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Tags,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  AlertCircle,
  Package,
} from "lucide-react";
import { createCategory, updateCategory, deleteCategory } from "@/actions/products";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useHydratedLanguage } from "@/stores/language";
import { cn } from "@/lib/utils";

export interface CategoryWithCount {
  id: string;
  name: string;
  productCount?: number;
}

interface CategoryManagerModalProps {
  categories: CategoryWithCount[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCategoryCreated?: (newCategory: { id: string; name: string }) => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  categories,
  open,
  onOpenChange,
  onCategoryCreated,
}) => {
  const { language } = useHydratedLanguage();
  const isBn = language === "bn";

  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Deletion state
  const [deletingCategory, setDeletingCategory] = useState<CategoryWithCount | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;
    setError(null);
    setIsSubmitting(true);

    try {
      const created = await createCategory(name);
      if (!created.success) {
        setError(created.error);
        return;
      }
      setNewCategoryName("");
      if (onCategoryCreated) {
        onCategoryCreated(created);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to create category");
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
      const res = await updateCategory(id, name);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setEditingId(null);
      setEditingName("");
    } catch (err: any) {
      setError(err?.message || "Failed to update category");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingCategory) return;
    setIsDeleting(true);
    try {
      const res = await deleteCategory(deletingCategory.id);
      if (!res.success) {
        alert(res.error);
        return;
      }
      setDeletingCategory(null);
    } catch (err: any) {
      alert(err?.message || "Failed to delete category");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-slate-900/50 z-50 animate-in fade-in" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-[var(--sheet)] rounded-lg p-6 shadow-2xl border border-[var(--rule)] z-50 animate-in zoom-in-95 focus:outline-none max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-[var(--accent-soft)] text-[var(--accent)] rounded-md">
                  <Tags className="w-5 h-5" />
                </div>
                <div>
                  <Dialog.Title className="text-base font-semibold text-[var(--ink)]">
                    {isBn ? "মিষ্টি ও পণ্যের ক্যাটেগরি পরিচালনা" : "Manage Product Categories"}
                  </Dialog.Title>
                  <Dialog.Description className="text-xs text-[var(--ink-3)]">
                    {isBn ? "ক্যাটেগরি যোগ, নাম পরিবর্তন বা মুছে ফেলুন" : "Add, rename, or remove categories dynamically"}
                  </Dialog.Description>
                </div>
              </div>
              <Dialog.Close asChild>
                <button className="text-[var(--ink-3)] hover:text-[var(--ink-2)] p-1 rounded">
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>

            {error && (
              <div className="mt-3 p-2.5 bg-[var(--red-soft)] border border-[var(--red-soft)] rounded text-xs text-[var(--red)] flex items-center gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--red)]" />
                <span>{error}</span>
              </div>
            )}

            {/* Create New Category Input */}
            <form onSubmit={handleCreate} className="mt-4 flex gap-2 shrink-0">
              <input
                type="text"
                required
                placeholder={isBn ? "নতুন ক্যাটেগরির নাম (যেমন: রসগোল্লা, সন্দেশ, দই)..." : "New category name (e.g. Beverages, Spices, Bakery)..."}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 px-3 py-2 text-xs bg-[var(--well)] border border-[var(--rule)] rounded focus:bg-[var(--sheet)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={isSubmitting || !newCategoryName.trim()}
                className="px-4 py-2 bg-[var(--accent)] hover:opacity-90 text-white rounded text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? "ক্যাটেগরি যোগ" : "Add Category"}</span>
              </button>
            </form>

            {/* Categories List */}
            <div className="mt-4 flex-1 overflow-y-auto divide-y divide-[var(--rule)] border border-[var(--rule)] rounded-md">
              {categories.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--ink-3)]">
                  {isBn ? "কোন ক্যাটেগরি তৈরি করা হয়নি।" : "No categories created yet. Add your first category above!"}
                </div>
              ) : (
                categories.map((c) => {
                  const isEditing = editingId === c.id;

                  return (
                    <div
                      key={c.id}
                      className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--well)]/70 transition-colors"
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleUpdate(c.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1 text-xs bg-[var(--sheet)] border border-blue-400 rounded focus:outline-none"
                          />
                          <button
                            onClick={() => handleUpdate(c.id)}
                            disabled={isSubmitting || !editingName.trim()}
                            className="p-1 text-[var(--green)] hover:bg-[var(--green-soft)] rounded"
                            title="Save changes"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="p-1 text-[var(--ink-3)] hover:bg-[var(--well)] rounded"
                            title="Cancel"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <span className="font-semibold text-[var(--ink)] truncate">
                              {c.name}
                            </span>
                            {c.productCount !== undefined && (
                              <span className="text-xs bg-[var(--well)] text-[var(--ink-2)] px-2.5 py-0.5 rounded-full font-medium shrink-0">
                                {c.productCount} {c.productCount === 1 ? "product" : "products"}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => {
                                setEditingId(c.id);
                                setEditingName(c.name);
                              }}
                              className="p-1.5 text-[var(--ink-3)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] rounded transition-colors"
                              title="Rename category"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingCategory(c)}
                              className="p-1.5 text-[var(--ink-3)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] rounded transition-colors"
                              title="Delete category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-4 mt-3 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-4 py-2 border border-[var(--rule)] rounded text-xs font-medium text-[var(--ink-2)] hover:bg-[var(--well)]"
              >
                {isBn ? "বন্ধ করুন" : "Close"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingCategory)}
        onOpenChange={(open) => !open && setDeletingCategory(null)}
        title="Delete Category"
        description={`Are you sure you want to delete the category "${deletingCategory?.name}"? Any products assigned to this category will become Uncategorized.`}
        confirmLabel="Delete Category"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleDelete}
      />
    </>
  );
};
