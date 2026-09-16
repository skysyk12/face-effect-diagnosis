"use client";

import { useModel } from "./ModelProvider";

/**
 * Model picker, driven by ModelProvider — switching a model updates every
 * mounted consumer immediately (chat composer, badges, …).
 */
export default function ModelSelector() {
  const { models, selection, setSelection } = useModel();

  if (!models || !selection) {
    return (
      <div>
        <div className="lumina-card-header mb-2">🤖 AI 模型</div>
        <div className="text-xs text-[var(--lumina-text-tertiary)]">加载模型列表…</div>
      </div>
    );
  }

  const providers = Object.keys(models);
  const providerInfo = models[selection.provider] ?? models[providers[0]];
  const modelInfo =
    providerInfo.models.find((m) => m.id === selection.model) ?? providerInfo.models[0];

  return (
    <div>
      <div className="lumina-card-header mb-2">🤖 AI 模型</div>

      <select
        className="w-full h-9 rounded-xl border border-[var(--lumina-border)] bg-white text-[13px] px-2 mb-2 outline-none focus:border-[var(--lumina-blue)]"
        value={selection.provider}
        onChange={(e) => {
          const provider = e.target.value;
          setSelection({ provider, model: models[provider].models[0].id });
        }}
      >
        {providers.map((p) => (
          <option key={p} value={p}>
            {models[p].name}
          </option>
        ))}
      </select>

      <select
        className="w-full h-9 rounded-xl border border-[var(--lumina-border)] bg-white text-[13px] px-2 outline-none focus:border-[var(--lumina-blue)]"
        value={modelInfo.id}
        onChange={(e) => setSelection({ provider: selection.provider, model: e.target.value })}
      >
        {providerInfo.models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
            {!m.supportsTools ? "（不支持工具调用）" : ""}
          </option>
        ))}
      </select>

      <div className="text-xs text-[var(--lumina-text-secondary)] mt-2 leading-snug">
        {modelInfo.desc}
      </div>
      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
        {modelInfo.free ? (
          <span className="bg-[var(--lumina-green-soft)] text-[var(--lumina-green)] px-1.5 py-0.5 rounded text-[0.62rem]">
            Free
          </span>
        ) : (
          <span className="bg-[var(--lumina-red-soft)] text-[var(--lumina-red)] px-1.5 py-0.5 rounded text-[0.62rem]">
            Paid
          </span>
        )}
        {modelInfo.multimodal ? (
          <span className="bg-[var(--lumina-blue-soft)] text-[var(--lumina-blue)] px-1.5 py-0.5 rounded text-[0.62rem]">
            多模态
          </span>
        ) : (
          <span className="bg-black/[0.05] text-[var(--lumina-text-secondary)] px-1.5 py-0.5 rounded text-[0.62rem]">
            纯文本
          </span>
        )}
        <span className="text-[0.62rem] text-[var(--lumina-text-tertiary)]">
          {modelInfo.context}
        </span>
      </div>
    </div>
  );
}
