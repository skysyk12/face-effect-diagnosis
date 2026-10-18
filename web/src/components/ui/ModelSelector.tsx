"use client";

import { useModel } from "./ModelProvider";
import { Select } from "./select";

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

  return (
    <div>
      <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-ink-3">
        AI 模型
      </div>

      <Select
        value={selection.provider}
        onChange={(provider) =>
          setSelection({ provider, model: models[provider].models[0].id })
        }
        options={providers.map((p) => ({ value: p, label: models[p].name }))}
        className="mb-2"
        size="sm"
        ariaLabel="模型提供商"
      />

      <Select
        value={modelInfo.id}
        onChange={(model) => setSelection({ provider: selection.provider, model })}
        options={providerInfo.models.map((m) => ({
          value: m.id,
          label: `${m.name}${m.supportsTools ? "" : "（不支持工具调用）"}`,
        }))}
        size="sm"
        ariaLabel="模型"
      />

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
