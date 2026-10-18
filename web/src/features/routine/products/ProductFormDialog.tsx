"use client";

import { useEffect, useState } from "react";
import type { ProductRow } from "@/types";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { api } from "@/lib/api/client";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ErrorBanner } from "@/components/ui/error-banner";
import { toProductPayload, validateProduct, type ProductForm } from "./validateProduct";

const blankForm = (product: ProductRow | null): ProductForm => ({
  name: product?.name ?? "",
  brand: product?.brand ?? "",
  category: product?.category ?? "其他",
  dateStarted: product?.date_started ?? "",
  isActive: product?.is_active ?? true,
  price: product?.price != null ? String(product.price) : "",
  ingredients: product?.ingredients ?? "",
  notes: product?.notes ?? "",
});

/** 添加/编辑产品弹窗（原生 Dialog：Esc/遮罩关闭）。传 `product` 编辑，null 新建。
 *  始终挂载、由 open 控制显隐（退出动画需要），打开时重置表单。 */
export default function ProductFormDialog({
  open,
  product,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: ProductRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ProductForm>(() => blankForm(product));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 每次打开时按当前 product 重置表单
  useEffect(() => {
    if (open) {
      setForm(blankForm(product));
      setError(null);
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patch = (p: Partial<ProductForm>) => setForm((f) => ({ ...f, ...p }));

  async function submit() {
    const invalid = validateProduct(form);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const body = toProductPayload(form);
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

  const fieldLabel = "mb-1 block text-[0.8rem] font-medium";

  return (
    <Dialog open={open} onClose={onClose} title={product ? "编辑产品" : "添加产品"}>
      <div className="space-y-3">
        <div>
          <label className={fieldLabel}>名称 *</label>
          <Input value={form.name} onChange={(e) => patch({ name: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={fieldLabel}>品牌</label>
            <Input value={form.brand} onChange={(e) => patch({ brand: e.target.value })} />
          </div>
          <div>
            <label className={fieldLabel}>类别</label>
            <Select
              ariaLabel="产品类别"
              value={form.category}
              onChange={(v) => patch({ category: v })}
              options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={fieldLabel}>开始使用日期</label>
            <Input
              type="date"
              value={form.dateStarted}
              onChange={(e) => patch({ dateStarted: e.target.value })}
            />
          </div>
          <div>
            <label className={fieldLabel}>价格（¥）</label>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.price}
              onChange={(e) => patch({ price: e.target.value })}
            />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[0.85rem]">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => patch({ isActive: e.target.checked })}
          />
          正在使用
        </label>
        <div>
          <label className={fieldLabel}>成分</label>
          <Textarea
            rows={2}
            className="min-h-0"
            value={form.ingredients}
            onChange={(e) => patch({ ingredients: e.target.value })}
          />
        </div>
        <div>
          <label className={fieldLabel}>备注</label>
          <Textarea
            rows={2}
            className="min-h-0"
            value={form.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </div>
      </div>

      {error && <ErrorBanner className="mt-3" message={error} />}

      <div className="mt-5 flex gap-3">
        <Button variant="secondary" className="flex-1" onClick={onClose} disabled={submitting}>
          取消
        </Button>
        <Button className="flex-1" onClick={submit} disabled={submitting}>
          {submitting ? "保存中…" : "保存"}
        </Button>
      </div>
    </Dialog>
  );
}
