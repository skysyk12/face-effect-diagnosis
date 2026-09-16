"use client";

import { useState } from "react";
import type { ProductRow, RoutineStepRow } from "@/types";
import { CATEGORY_EMOJI, PRODUCT_CATEGORIES } from "@/lib/constants";
import { api } from "@/lib/api/client";
import { invalidate } from "@/lib/api/hooks";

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
    invalidate("routine");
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
      setError(e instanceof Error ? e.message : "添加失败");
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
      setError(e instanceof Error ? e.message : "打卡失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">
          {routineType === "morning" ? "🌅 早安流程" : "🌙 晚安流程"}
        </h2>
        <div className="flex gap-2">
          <button className="lumina-btn-secondary" onClick={() => setAdding(!adding)} disabled={busy}>
            {adding ? "收起" : "➕ 添加步骤"}
          </button>
          <button
            className="lumina-btn-primary"
            onClick={completeToday}
            disabled={busy || todayCompleted}
          >
            {todayCompleted ? "今日已完成 ✅" : "✅ 记录今日完成"}
          </button>
        </div>
      </div>

      {error && <div className="text-sm text-[var(--lumina-red)] mb-3">{error}</div>}

      {adding && (
        <div className="lumina-card mb-4" style={{ padding: "1.25rem" }}>
          {activeProducts.length > 0 && (
            <label className="flex items-center gap-2 text-[0.85rem] mb-3 cursor-pointer">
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
              <label className="block text-[0.8rem] font-medium mb-1">选择在用产品</label>
              <select
                className="lumina-input w-full"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                <option value="">请选择…</option>
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {CATEGORY_EMOJI[p.category] ?? ""} {p.name}
                    {p.brand ? `（${p.brand}）` : ""} · {p.category}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              {activeProducts.length > 0 && (
                <div className="text-[0.8rem] text-[var(--lumina-text-tertiary)]">
                  产品清单为空或自定义 —— 手动填写步骤名称
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[0.8rem] font-medium mb-1">步骤名称 *</label>
                  <input
                    className="lumina-input w-full"
                    placeholder="如：温和洁面"
                    value={freeName}
                    onChange={(e) => setFreeName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[0.8rem] font-medium mb-1">类别</label>
                  <select
                    className="lumina-input w-full"
                    value={freeCategory}
                    onChange={(e) => setFreeCategory(e.target.value)}
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
          <div className="mt-3">
            <label className="block text-[0.8rem] font-medium mb-1">备注（可选）</label>
            <input
              className="lumina-input w-full"
              placeholder="如：等待 1 分钟再进行下一步"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <button className="lumina-btn-primary mt-4" onClick={addStep} disabled={busy}>
            {busy ? "添加中…" : "添加"}
          </button>
        </div>
      )}

      {steps.length === 0 ? (
        <div className="lumina-card" style={{ textAlign: "center", padding: "2.5rem 1rem" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>🪞</div>
          <p className="text-sm text-[var(--lumina-text-tertiary)]">
            还没有步骤 —— 点击「添加步骤」创建你的{routineType === "morning" ? "早安" : "晚安"}流程
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {steps.map((step, i) => (
            <div key={step.id} className="lumina-card flex items-center gap-4" style={{ padding: "1rem 1.25rem" }}>
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-[0.9rem] font-semibold text-white shrink-0"
                style={{ background: "linear-gradient(135deg, #E8B4BC, #C9B8D9)" }}
              >
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[0.95rem]">{step.product_name}</div>
                <div className="text-[0.8rem] text-[var(--lumina-text-tertiary)]">
                  {CATEGORY_EMOJI[step.category] ?? ""} {step.category}
                  {step.notes ? ` · ${step.notes}` : ""}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  className="lumina-btn-secondary text-[0.8rem]"
                  style={{ padding: "0.3rem 0.6rem" }}
                  disabled={busy || i === 0}
                  onClick={() => move(i, -1)}
                  title="上移"
                >
                  ↑
                </button>
                <button
                  className="lumina-btn-secondary text-[0.8rem]"
                  style={{ padding: "0.3rem 0.6rem" }}
                  disabled={busy || i === steps.length - 1}
                  onClick={() => move(i, 1)}
                  title="下移"
                >
                  ↓
                </button>
                <button
                  className="lumina-btn-secondary text-[0.8rem]"
                  style={{ padding: "0.3rem 0.6rem", color: "var(--lumina-red)" }}
                  disabled={busy}
                  onClick={() => removeStep(step)}
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
