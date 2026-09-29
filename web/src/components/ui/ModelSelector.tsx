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
        <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-ink-3">
          AI 模型
        </div>
        <div className="text-xs text-ink-3">加载模型列表…</div>
      </div>
    );
  }

  const providers = Object.keys(models);
  const providerInfo = models[selection.provider] ?? models[providers[0]];
  const modelInfo =
    providerInfo.models.find((m) => m.id === selection.model) ?? providerInfo.models[0];

  const selectClass =
    "h-9 w-full cursor-pointer rounded-xl border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-shadow focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]";

  return (
    <div>
      <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-ink-3">
        AI 模型
      </div>

      <select
        className={`${selectClass} mb-2`}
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
        className={selectClass}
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

      <div className="mt-2 text-xs leading-snug text-ink-2">{modelInfo.desc}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {modelInfo.free ? (
          <span className="rounded bg-success-soft px-1.5 py-0.5 text-[0.62rem] text-success">
            Free
          </span>
        ) : (
          <span className="rounded bg-danger-soft px-1.5 py-0.5 text-[0.62rem] text-danger">
            Paid
          </span>
        )}
        {modelInfo.multimodal ? (
          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[0.62rem] text-accent">
            多模态
          </span>
        ) : (
          <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.62rem] text-ink-2">
            纯文本
          </span>
        )}
        <span className="text-[0.62rem] text-ink-3">{modelInfo.context}</span>
      </div>
    </div>
  );
}
