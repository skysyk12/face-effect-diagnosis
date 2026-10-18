"use client";

import { useMemo, useState } from "react";
import type { ProductRow } from "@/types";
import { Package, Plus } from "lucide-react";
import { CATEGORY_EMOJI } from "@/lib/constants";
import { api } from "@/lib/api/client";
import { invalidate, useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Lift, StaggerItem } from "@/lib/motion";
import ProductFormDialog from "./ProductFormDialog";

type StatusFilter = "all" | "active" | "inactive";

function refreshProducts() {
  invalidate(keys.products);
  invalidate(keys.routine);
}

/** 产品库 tab（原 /products 页并入护肤）：统计 + 筛选 + 卡片网格 + 增改删。 */
export default function ProductsView() {
  const { data, error, loading } = useQuery(keys.products, () => api.listProducts());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [deleting, setDeleting] = useState<ProductRow | null>(null);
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
      refreshProducts();
    } catch (e) {
      setActionError(errorMessage(e, "操作失败"));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const product = deleting;
    setDeleting(null);
    setBusyId(product.id);
    setActionError(null);
    try {
      await api.deleteProduct(product.id);
      refreshProducts();
    } catch (e) {
      setActionError(errorMessage(e, "删除失败"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-3">管理你的护肤产品清单</p>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus size={16} />
          添加产品
        </Button>
      </div>

      {error && <ErrorBanner className="mb-4" message={errorMessage(error, "产品加载失败")} />}
      {actionError && (
        <ErrorBanner className="mb-4" message={actionError} onDismiss={() => setActionError(null)} />
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="全部产品" value={stats.total} />
        <StatCard label="使用中" value={stats.active} />
        <StatCard
          label="最常见类别"
          value={
            <span className="text-2xl">
              {stats.topCategory === "—"
                ? "—"
                : `${CATEGORY_EMOJI[stats.topCategory] ?? ""} ${stats.topCategory}`}
            </span>
          }
        />
        <StatCard label="本月新增" value={stats.thisMonth} />
      </div>

      {/* filters */}
      <div className="mb-5 flex flex-wrap gap-3">
        <Select
          className="w-36"
          ariaLabel="按状态筛选"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          options={[
            { value: "all", label: "全部状态" },
            { value: "active", label: "使用中" },
            { value: "inactive", label: "已停用" },
          ]}
        />
        <Select
          className="w-40"
          ariaLabel="按分类筛选"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "all", label: "全部分类" },
            ...categories.map((c) => ({
              value: c,
              label: `${CATEGORY_EMOJI[c] ?? ""} ${c}`,
            })),
          ]}
        />
        <Input
          className="min-w-40 flex-1"
          placeholder="搜索名称或品牌…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading && !data ? (
        <div className="text-sm text-ink-3">加载产品中…</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Package size={40} />}
          title={products.length === 0 ? "还没有添加产品" : "没有符合条件的产品"}
          description={
            products.length === 0
              ? "点击右上角「添加产品」开始建立你的护肤清单"
              : "试试调整筛选条件"
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => (
            <StaggerItem key={p.id} index={i} className="h-full">
            <Lift className="h-full">
            <Card hoverable className="flex h-full flex-col p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <span className="text-2xl leading-none">{CATEGORY_EMOJI[p.category] ?? "📦"}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[0.72rem] font-semibold"
                  style={{
                    background: p.is_active ? "var(--success-soft)" : "var(--surface-2)",
                    color: p.is_active ? "var(--success)" : "var(--ink-3)",
                  }}
                >
                  {p.is_active ? "使用中" : "已停用"}
                </span>
              </div>
              <div className="mb-0.5 text-[0.95rem] font-semibold">{p.name}</div>
              <div className="mb-1 text-[0.8rem] text-ink-3">
                {p.brand || "—"} · {p.category}
              </div>
              <div className="text-[0.78rem] text-ink-3">
                {p.price !== null && p.price !== undefined ? `¥${p.price.toFixed(2)}` : ""}
                {p.date_started ? `${p.price != null ? " · " : ""}始于 ${p.date_started}` : ""}
              </div>
              <div className="mt-3 flex gap-2 border-t border-line pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={busyId === p.id}
                  onClick={() => toggleActive(p)}
                >
                  {p.is_active ? "停用" : "启用"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setEditing(p);
                    setDialogOpen(true);
                  }}
                >
                  编辑
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  disabled={busyId === p.id}
                  onClick={() => setDeleting(p)}
                >
                  删除
                </Button>
              </div>
            </Card>
            </Lift>
            </StaggerItem>
          ))}
        </div>
      )}

      <ProductFormDialog
        open={dialogOpen}
        product={editing}
        onClose={() => setDialogOpen(false)}
        onSaved={() => {
          setDialogOpen(false);
          refreshProducts();
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="删除产品"
        description={deleting ? `确定删除「${deleting.name}」吗？此操作不可撤销。` : undefined}
        confirmLabel="删除"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
