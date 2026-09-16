"use client";

import { useMemo, useState } from "react";
import type { ProductRow } from "@/types";
import { CATEGORY_EMOJI, PRODUCT_CATEGORIES } from "@/lib/constants";
import { api } from "@/lib/api/client";
import { invalidate, useQuery } from "@/lib/api/hooks";
import ProductFormDialog from "./ProductFormDialog";

type StatusFilter = "all" | "active" | "inactive";

export default function ProductsView() {
  const { data, error, loading } = useQuery("products", () => api.listProducts());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const products = data?.products ?? [];
  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category))],
    [products],
  );

  const stats = useMemo(() => {
    const active = products.filter((p) => p.is_active);
    const categoryCount = new Map<string, number>();
    for (const p of active) categoryCount.set(p.category, (categoryCount.get(p.category) || 0) + 1);
    const topCategory = [...categoryCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
    const thisMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    return {
      total: products.length,
      active: active.length,
      topCategory,
      thisMonth: products.filter((p) => p.date_started?.startsWith(thisMonth)).length,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (q && !`${p.name} ${p.brand ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, statusFilter, categoryFilter, search]);

  async function toggleActive(product: ProductRow) {
    setBusyId(product.id);
    setActionError(null);
    try {
      await api.updateProduct(product.id, { is_active: !product.is_active });
      invalidate("products");
      invalidate("routine");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(product: ProductRow) {
    if (!window.confirm(`确定删除「${product.name}」吗？`)) return;
    setBusyId(product.id);
    setActionError(null);
    try {
      await api.deleteProduct(product.id);
      invalidate("products");
      invalidate("routine");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "删除失败");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold mb-1">🧴 我的产品</h1>
          <p className="text-sm text-[var(--lumina-text-tertiary)]">管理你的护肤产品清单</p>
        </div>
        <button
          className="lumina-btn-primary"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          ➕ 添加产品
        </button>
      </div>

      {error && <div className="text-sm text-[var(--lumina-red)] mb-4">加载失败：{error}</div>}
      {actionError && <div className="text-sm text-[var(--lumina-red)] mb-4">{actionError}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="lumina-card">
          <div className="lumina-card-header">全部产品</div>
          <div className="lumina-card-value">{stats.total}</div>
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">使用中</div>
          <div className="lumina-card-value">{stats.active}</div>
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">最常见类别</div>
          <div className="lumina-card-value" style={{ fontSize: "1.5rem" }}>
            {stats.topCategory === "—" ? "—" : `${CATEGORY_EMOJI[stats.topCategory] ?? ""} ${stats.topCategory}`}
          </div>
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">本月新增</div>
          <div className="lumina-card-value">{stats.thisMonth}</div>
        </div>
      </div>

      {/* filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <select
          className="lumina-input"
          style={{ width: "auto" }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
        >
          <option value="all">全部状态</option>
          <option value="active">使用中</option>
          <option value="inactive">已停用</option>
        </select>
        <select
          className="lumina-input"
          style={{ width: "auto" }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">全部分类</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_EMOJI[c] ?? ""} {c}
            </option>
          ))}
        </select>
        <input
          className="lumina-input"
          style={{ flex: 1, minWidth: 160 }}
          placeholder="搜索名称或品牌…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading && !data ? (
        <div className="text-sm text-[var(--lumina-text-tertiary)]">加载产品中…</div>
      ) : filtered.length === 0 ? (
        <div className="lumina-card" style={{ textAlign: "center", padding: "3rem 1rem" }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>📦</div>
          <h3 className="text-lg font-semibold mb-1">
            {products.length === 0 ? "还没有添加产品" : "没有符合条件的产品"}
          </h3>
          <p className="text-sm text-[var(--lumina-text-tertiary)]">
            {products.length === 0 ? "点击右上角「添加产品」开始建立你的护肤清单" : "试试调整筛选条件"}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <div key={p.id} className="lumina-card flex flex-col" style={{ padding: "1.1rem" }}>
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="text-2xl leading-none">{CATEGORY_EMOJI[p.category] ?? "📦"}</span>
                <span
                  className="text-[0.72rem] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    background: p.is_active ? "var(--lumina-green-soft)" : "rgba(200,200,200,0.15)",
                    color: p.is_active ? "var(--lumina-green)" : "var(--lumina-text-tertiary)",
                  }}
                >
                  {p.is_active ? "使用中" : "已停用"}
                </span>
              </div>
              <div className="font-semibold text-[0.95rem] mb-0.5">{p.name}</div>
              <div className="text-[0.8rem] text-[var(--lumina-text-tertiary)] mb-1">
                {p.brand || "—"} · {p.category}
              </div>
              <div className="text-[0.78rem] text-[var(--lumina-text-tertiary)]">
                {p.price !== null && p.price !== undefined ? `¥${p.price.toFixed(2)}` : ""}
                {p.date_started ? `${p.price != null ? " · " : ""}始于 ${p.date_started}` : ""}
              </div>
              <div className="flex gap-2 mt-3 pt-3" style={{ borderTop: "1px solid var(--lumina-border)" }}>
                <button
                  className="lumina-btn-secondary flex-1 text-[0.8rem]"
                  disabled={busyId === p.id}
                  onClick={() => toggleActive(p)}
                >
                  {p.is_active ? "停用" : "启用"}
                </button>
                <button
                  className="lumina-btn-secondary flex-1 text-[0.8rem]"
                  onClick={() => {
                    setEditing(p);
                    setDialogOpen(true);
                  }}
                >
                  编辑
                </button>
                <button
                  className="lumina-btn-secondary flex-1 text-[0.8rem]"
                  style={{ color: "var(--lumina-red)" }}
                  disabled={busyId === p.id}
                  onClick={() => remove(p)}
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {dialogOpen && (
        <ProductFormDialog
          product={editing}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setDialogOpen(false);
            invalidate("products");
            invalidate("routine");
          }}
        />
      )}
    </div>
  );
}
