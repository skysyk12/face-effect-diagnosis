"use client";

import { useEffect, useMemo, useState } from "react";
import Markdown from "react-markdown";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { useModel } from "@/components/ui/ModelProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { cn } from "@/lib/cn";
import { Pressable } from "@/lib/motion";

const SKIN_TYPES = ["中性", "干性", "油性", "混合性", "敏感性"] as const;
const CONCERNS = [
  "痘痘",
  "泛红",
  "干燥",
  "出油",
  "老化",
  "色沉",
  "肤质粗糙",
  "毛孔粗大",
  "暗沉",
  "敏感",
] as const;
const BUDGETS = ["经济实惠", "适中", "高端", "奢华"] as const;

/** 单选/多选通用的小胶囊组（AI 建议表单专用）。 */
function PillGroup({
  options,
  selected,
  onToggle,
}: {
  options: readonly string[];
  selected: (v: string) => boolean;
  onToggle: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((v) => {
        const active = selected(v);
        return (
          <Pressable key={v} onClick={() => onToggle(v)}>
            <span
              aria-pressed={active}
              className={cn(
                "block cursor-pointer select-none rounded-full px-3 py-1 text-[0.82rem] font-medium transition-colors",
                active
                  ? "bg-accent text-accent-ink shadow-sm"
                  : "bg-surface-2 text-ink-2 hover:text-ink"
              )}
            >
              {v}
            </span>
          </Pressable>
        );
      })}
    </div>
  );
}

/**
 * AI Suggestions tab — one-shot expert prompt via /api/routine/suggestions.
 * Prefills from the archive profile and the active product list where possible.
 */
export default function AiSuggestions() {
  const { selection } = useModel();
  const { data: archiveData } = useQuery(keys.archive, () => api.getArchive());
  const { data: productsData } = useQuery(keys.products, () => api.listProducts());

  const [skinType, setSkinType] = useState<string>("混合性");
  const [concerns, setConcerns] = useState<string[]>([]);
  const [currentProducts, setCurrentProducts] = useState("");
  const [budget, setBudget] = useState<string>("适中");
  const [submitting, setSubmitting] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  const activeProducts = useMemo(
    () => (productsData?.products ?? []).filter((p) => p.is_active),
    [productsData],
  );

  // prefill from archive + product list, once both are loaded
  useEffect(() => {
    if (prefilled) return;
    const archive = archiveData?.archive;
    if (!archive) return;

    const skin = String(archive["肤质"] ?? archive["skin_type"] ?? "");
    if (skin && (SKIN_TYPES as readonly string[]).includes(skin)) setSkinType(skin);

    const archiveConcerns = archive["困扰"] ?? archive["concerns"];
    const list = Array.isArray(archiveConcerns)
      ? archiveConcerns.map(String)
      : typeof archiveConcerns === "string" && archiveConcerns
        ? [archiveConcerns]
        : [];
    const matched = list.filter((c) => (CONCERNS as readonly string[]).includes(c));
    if (matched.length > 0) setConcerns(matched);

    setPrefilled(true);
  }, [archiveData, prefilled]);

  useEffect(() => {
    // prefill the products textarea once, without clobbering user edits
    if (prefilled) return;
    if (activeProducts.length === 0) return;
    setCurrentProducts(activeProducts.map((p) => p.name).join("、"));
    setPrefilled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProducts, prefilled]);

  function toggleConcern(c: string) {
    setConcerns((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  async function submit() {
    if (concerns.length === 0) return;
    setSubmitting(true);
    setError(null);
    setSuggestion(null);
    try {
      const { suggestion } = await api.getRoutineSuggestions({
        skin_type: skinType,
        concerns,
        current_products: currentProducts.trim() || undefined,
        budget,
        provider: selection?.provider,
        model: selection?.model,
      });
      setSuggestion(suggestion);
    } catch (e) {
      setError(errorMessage(e, "生成建议失败"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[0.8rem] font-medium">肤质</label>
            <PillGroup options={SKIN_TYPES} selected={(t) => skinType === t} onToggle={setSkinType} />
          </div>

          <div>
            <label className="mb-1.5 block text-[0.8rem] font-medium">主要困扰（至少选 1 项）</label>
            <PillGroup
              options={CONCERNS}
              selected={(c) => concerns.includes(c)}
              onToggle={toggleConcern}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[0.8rem] font-medium">目前在用的产品（可选）</label>
            <Textarea
              rows={2}
              className="min-h-0"
              placeholder="列出你目前在用的产品，AI 会结合它们给建议"
              value={currentProducts}
              onChange={(e) => setCurrentProducts(e.target.value)}
            />
            {activeProducts.length > 0 && (
              <p className="mt-1 text-[0.72rem] text-ink-3">
                已从产品清单预填 {activeProducts.length} 个在用产品
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[0.8rem] font-medium">预算水平</label>
            <PillGroup options={BUDGETS} selected={(b) => budget === b} onToggle={setBudget} />
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          <Button onClick={submit} disabled={submitting || concerns.length === 0}>
            <Sparkles size={16} />
            {submitting ? "AI 正在思考…（可能需要 1-2 分钟）" : "生成专属流程建议"}
          </Button>
        </div>
      </Card>

      {suggestion && (
        <Card className="md-body p-6" style={{ background: "var(--accent-soft)" }}>
          <Markdown>{suggestion}</Markdown>
        </Card>
      )}
    </div>
  );
}
