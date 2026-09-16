"use client";

import { useEffect, useMemo, useState } from "react";
import Markdown from "react-markdown";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { useModel } from "@/components/ui/ModelProvider";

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

/**
 * AI Suggestions tab — one-shot expert prompt via /api/routine/suggestions.
 * Prefills from the archive profile and the active product list where possible.
 */
export default function AiSuggestions() {
  const { selection } = useModel();
  const { data: archiveData } = useQuery("archive", () => api.getArchive());
  const { data: productsData } = useQuery("products", () => api.listProducts());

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
      setError(e instanceof Error ? e.message : "生成建议失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="lumina-card" style={{ padding: "1.25rem" }}>
        <div className="space-y-4">
          <div>
            <label className="block text-[0.8rem] font-medium mb-1.5">肤质</label>
            <div className="flex flex-wrap gap-2">
              {SKIN_TYPES.map((t) => (
                <button
                  key={t}
                  onClick={() => setSkinType(t)}
                  className="px-3 py-1 rounded-full text-[0.82rem] font-medium transition-colors"
                  style={{
                    background: skinType === t ? "var(--lumina-blue)" : "var(--lumina-blue-soft)",
                    color: skinType === t ? "#fff" : "var(--lumina-blue)",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[0.8rem] font-medium mb-1.5">主要困扰（至少选 1 项）</label>
            <div className="flex flex-wrap gap-2">
              {CONCERNS.map((c) => (
                <button
                  key={c}
                  onClick={() => toggleConcern(c)}
                  className="px-3 py-1 rounded-full text-[0.82rem] font-medium transition-colors"
                  style={{
                    background: concerns.includes(c) ? "var(--lumina-chip-magenta)" : "var(--lumina-red-soft-chip)",
                    color: concerns.includes(c) ? "#fff" : "var(--lumina-text-secondary)",
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[0.8rem] font-medium mb-1.5">目前在用的产品（可选）</label>
            <textarea
              className="lumina-input w-full"
              rows={2}
              placeholder="列出你目前在用的产品，AI 会结合它们给建议"
              value={currentProducts}
              onChange={(e) => setCurrentProducts(e.target.value)}
            />
            {activeProducts.length > 0 && (
              <p className="text-[0.72rem] text-[var(--lumina-text-tertiary)] mt-1">
                已从产品清单预填 {activeProducts.length} 个在用产品
              </p>
            )}
          </div>

          <div>
            <label className="block text-[0.8rem] font-medium mb-1.5">预算水平</label>
            <div className="flex flex-wrap gap-2">
              {BUDGETS.map((b) => (
                <button
                  key={b}
                  onClick={() => setBudget(b)}
                  className="px-3 py-1 rounded-full text-[0.82rem] font-medium transition-colors"
                  style={{
                    background: budget === b ? "var(--lumina-blue)" : "var(--lumina-blue-soft)",
                    color: budget === b ? "#fff" : "var(--lumina-blue)",
                  }}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="text-sm text-[var(--lumina-red)]">{error}</div>}

          <button
            className="lumina-btn-primary"
            onClick={submit}
            disabled={submitting || concerns.length === 0}
          >
            {submitting ? "AI 正在思考…（可能需要 1-2 分钟）" : "✨ 生成专属流程建议"}
          </button>
        </div>
      </div>

      {suggestion && (
        <div
          className="lumina-card prose prose-sm max-w-none"
          style={{ padding: "1.5rem", background: "var(--lumina-red-soft-chip)" }}
        >
          <Markdown>{suggestion}</Markdown>
        </div>
      )}
    </div>
  );
}
