"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { ProviderInfo } from "@/lib/ai/models";
import { getStoredModel, storeModel, type ModelSelection } from "@/lib/modelSelection";
import { api } from "@/lib/api/client";

/**
 * Reactive model selection. The old flow wrote localStorage and every
 * consumer read a stale snapshot; here the context is the single source
 * of truth (persisted to localStorage) and all consumers re-render on
 * change.
 */

interface ModelContextValue {
  selection: ModelSelection | null;
  models: Record<string, ProviderInfo> | null;
  setSelection: (selection: ModelSelection) => void;
}

const ModelContext = createContext<ModelContextValue>({
  selection: null,
  models: null,
  setSelection: () => {},
});

export function ModelProvider({ children }: { children: ReactNode }) {
  const [models, setModels] = useState<Record<string, ProviderInfo> | null>(null);
  const [selection, setSelectionState] = useState<ModelSelection | null>(null);

  useEffect(() => {
    const stored = getStoredModel();
    api
      .getModels()
      .then(({ models, defaults }) => {
        setModels(models);
        // validate stored selection against the catalogue
        const valid =
          stored &&
          models[stored.provider]?.models.some((m) => m.id === stored.model);
        setSelectionState(valid ? stored : defaults);
      })
      .catch(() => {
        setSelectionState(stored);
      });
  }, []);

  const setSelection = useCallback((next: ModelSelection) => {
    setSelectionState(next);
    storeModel(next);
  }, []);

  return (
    <ModelContext.Provider value={{ selection, models, setSelection }}>
      {children}
    </ModelContext.Provider>
  );
}

export function useModel(): ModelContextValue {
  return useContext(ModelContext);
}
