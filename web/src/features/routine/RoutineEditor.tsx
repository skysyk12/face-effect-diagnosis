"use client";

import { useState } from "react";
import type { ProductRow, RoutineStepRow } from "@/types";
import { Check, ChevronDown, ChevronUp, Plus, Sparkles, Trash2 } from "lucide-react";
import { CATEGORY_EMOJI, PRODUCT_CATEGORIES } from "@/lib/constants";
import { api } from "@/lib/api/client";
import { invalidate } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { PopIn, StaggerItem } from "@/lib/motion";

/** Morning/evening step editor, parameterized by routine type. */
export default function RoutineEditor({
  routineType,
  steps,
  todayCompleted,
  activeProducts,
}: {
  routineType: "morning" | "evening";
  steps: RoutineStepRow[];
  todayCompleted: boolean;
  activeProducts: ProductRow[];
}) {
  const [adding, setAdding] = useState(false);
  const [useExisting, setUseExisting] = useState(true);
  const [productId, setProductId] = useState<string>("");
  const [freeName, setFreeName] = useState("");
  const [freeCategory, setFreeCategory] = useState<string>("其他");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    invalidate(keys.routine);
  }

  async function addStep() {
    setBusy(true);
    setError(null);
    try {
      const body =
        useExisting && activeProducts.length > 0
          ? { routine_type: routineType, product_id: Number(productId) }
          : {
              routine_type: routineType,
              product_name: freeName.trim(),
              category: freeCategory,
              notes: notes.trim() || null,
            };
      if (!useExisting || activeProducts.length === 0) {
        if (!freeName.trim()) {
          setError("请填写产品名称");
          setBusy(false);
          return;
        }
      } else if (!productId) {
        setError("请选择产品");
        setBusy(false);
        return;
      }
      await api.addRoutineStep(body);
      setAdding(false);
      setFreeName("");
      setNotes("");
      setProductId("");
      await refresh();
    } catch (e) {
      setError(errorMessage(e, "添加失败"));
    } finally {
      setBusy(false);
    }
  }

  async function removeStep(step: RoutineStepRow) {
    setBusy(true);
    try {
      await api.deleteRoutineStep(step.id);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, dir: -1 | 1) {
    const other = steps[index + dir];
    if (!other) return;
    setBusy(true);
    try {
      await api.swapRoutineSteps(steps[index].id, other.id);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function completeToday() {
    setBusy(true);
    setError(null);
    try {
      await api.completeRoutine(routineType);
      await refresh();
    } catch (e) {
      setError(errorMessage(e, "打卡失败"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {routineType === "morning" ? "🌅 早安流程" : "🌙 晚安流程"}
        </h2>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAdding(!adding)} disabled={busy}>
            <Plus size={15} />
            {adding ? "收起" : "添加步骤"}
          </Button>
          <Button size="sm" onClick={completeToday} disabled={busy || todayCompleted}>
            {/* 打卡成功瞬间勾选弹入（key 切换触发重挂载） */}
            <PopIn key={todayCompleted ? "done" : "pending"}>
              <Check size={15} />
            </PopIn>
            {todayCompleted ? "今日已完成" : "记录今日完成"}
          </Button>
        </div>
      </div>

      {error && <ErrorBanner className="mb-3" message={error} onDismiss={() => setError(null)} />}

      {adding && (
        <Card className="mb-4 p-5">
          {activeProducts.length > 0 && (
            <label className="mb-3 flex cursor-pointer items-center gap-2 text-[0.85rem]">
              <input
                type="checkbox"
                checked={useExisting}
                onChange={(e) => setUseExisting(e.target.checked)}
              />
              从产品清单选择
            </label>
          )}
          {useExisting && activeProducts.length > 0 ? (
            <div>
              <label className="mb-1 block text-[0.8rem] font-medium">选择在用产品</label>
              <Select
                ariaLabel="选择在用产品"
                value={productId}
                onChange={setProductId}
                options={[
                  { value: "", label: "请选择…" },
                  ...activeProducts.map((p) => ({
                    value: String(p.id),
                    label: `${CATEGORY_EMOJI[p.category] ?? ""} ${p.name}${p.brand ? `（${p.brand}）` : ""} · ${p.category}`,
                  })),
                ]}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {activeProducts.length > 0 && (
                <div className="text-[0.8rem] text-ink-3">
                  产品清单为空或自定义 —— 手动填写步骤名称
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[0.8rem] font-medium">步骤名称 *</label>
                  <Input
                    placeholder="如：温和洁面"
                    value={freeName}
                    onChange={(e) => setFreeName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.8rem] font-medium">类别</label>
                  <Select
                    ariaLabel="步骤类别"
                    value={freeCategory}
                    onChange={setFreeCategory}
                    options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                </div>
              </div>
            </div>
          )}
          <div className="mt-3">
            <label className="mb-1 block text-[0.8rem] font-medium">备注（可选）</label>
            <Input
              placeholder="如：等待 1 分钟再进行下一步"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button className="mt-4" onClick={addStep} disabled={busy}>
            {busy ? "添加中…" : "添加"}
          </Button>
        </Card>
      )}

      {steps.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={36} />}
          title="还没有步骤"
          description={`点击「添加步骤」创建你的${routineType === "morning" ? "早安" : "晚安"}流程`}
        />
      ) : (
        <div className="space-y-3">
          {steps.map((step, i) => (
            <StaggerItem key={step.id} index={i}>
            <Card className="flex items-center gap-4 px-5 py-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[0.9rem] font-semibold text-accent-ink">
                {i + 1}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[0.95rem] font-semibold">{step.product_name}</div>
                <div className="text-[0.8rem] text-ink-3">
                  {CATEGORY_EMOJI[step.category] ?? ""} {step.category}
                  {step.notes ? ` · ${step.notes}` : ""}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  disabled={busy || i === 0}
                  onClick={() => move(i, -1)}
                  title="上移"
                  aria-label="上移"
                >
                  <ChevronUp size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  disabled={busy || i === steps.length - 1}
                  onClick={() => move(i, 1)}
                  title="下移"
                  aria-label="下移"
                >
                  <ChevronDown size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-danger hover:bg-danger-soft"
                  disabled={busy}
                  onClick={() => removeStep(step)}
                  title="删除"
                  aria-label="删除步骤"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </Card>
            </StaggerItem>
          ))}
        </div>
      )}
    </div>
  );
}
