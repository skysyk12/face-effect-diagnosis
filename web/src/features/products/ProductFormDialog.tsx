"use client";

import { useState } from "react";
import type { ProductRow } from "@/types";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { api } from "@/lib/api/client";

/** Shared add/edit product modal. Pass `product` to edit, null to create. */
export default function ProductFormDialog({
  product,
  onClose,
  onSaved,
}: {
  product: ProductRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [category, setCategory] = useState(product?.category ?? "其他");
  const [dateStarted, setDateStarted] = useState(product?.date_started ?? "");
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [price, setPrice] = useState(product?.price != null ? String(product.price) : "");
  const [ingredients, setIngredients] = useState(product?.ingredients ?? "");
  const [notes, setNotes] = useState(product?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) {
      setError("名称不能为空");
      return;
    }
    setSubmitting(true);
    setError(null);
    const body = {
      name: name.trim(),
      brand: brand.trim() || null,
      category,
      date_started: dateStarted || null,
      is_active: isActive,
      price: price.trim() === "" ? null : Number(price),
      ingredients: ingredients.trim() || null,
      notes: notes.trim() || null,
    };
    try {
      if (product) {
        await api.updateProduct(product.id, body);
      } else {
        await api.createProduct(body);
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSubmitting(false);
    }
  }

  const fieldLabel = "block text-[0.8rem] font-medium mb-1";

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.4)", zIndex: 50 }}
      onClick={onClose}
    >
      <div
        className="lumina-card w-full max-w-lg max-h-[85vh] overflow-y-auto"
        style={{ padding: "1.5rem" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold mb-4">{product ? "编辑产品" : "添加产品"}</h3>

        <div className="space-y-3">
          <div>
            <label className={fieldLabel}>名称 *</label>
            <input className="lumina-input w-full" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>品牌</label>
              <input className="lumina-input w-full" value={brand} onChange={(e) => setBrand(e.target.value)} />
            </div>
            <div>
              <label className={fieldLabel}>类别</label>
              <select className="lumina-input w-full" value={category} onChange={(e) => setCategory(e.target.value)}>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>开始使用日期</label>
              <input
                type="date"
                className="lumina-input w-full"
                value={dateStarted}
                onChange={(e) => setDateStarted(e.target.value)}
              />
            </div>
            <div>
              <label className={fieldLabel}>价格（¥）</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="lumina-input w-full"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-[0.85rem] cursor-pointer">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            正在使用
          </label>
          <div>
            <label className={fieldLabel}>成分</label>
            <textarea
              className="lumina-input w-full"
              rows={2}
              value={ingredients}
              onChange={(e) => setIngredients(e.target.value)}
            />
          </div>
          <div>
            <label className={fieldLabel}>备注</label>
            <textarea
              className="lumina-input w-full"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="text-sm text-[var(--lumina-red)] mt-3">{error}</div>}

        <div className="flex gap-3 mt-5">
          <button className="lumina-btn-secondary flex-1" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button className="lumina-btn-primary flex-1" onClick={submit} disabled={submitting}>
            {submitting ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
