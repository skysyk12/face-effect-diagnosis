"use client";

import { useCallback, useState } from "react";
import { api } from "@/lib/api/client";
import { convertHeicIfNeeded } from "@/lib/heic";
import { errorMessage } from "@/components/ui/error-banner";

export interface PendingPhoto {
  id: number;
  url: string;
  name: string;
}

/** 待发照片：选择即上传（HEIC 先转 JPEG），发送时只携带 photoIds。 */
export function usePhotoUpload(onError: (message: string) => void) {
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [uploading, setUploading] = useState(false);

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setUploading(true);
      try {
        const converted: File[] = [];
        for (const f of files) converted.push(await convertHeicIfNeeded(f));
        const { photos, errors } = await api.uploadPhotos(converted);
        if (photos.length) {
          setPendingPhotos((prev) => [
            ...prev,
            ...photos.map((p) => ({ id: p.id, url: p.url, name: p.file })),
          ]);
        }
        if (errors.length) {
          onError(`上传失败：${errors.map((e) => e.file).join(", ")}`);
        }
      } catch (e) {
        onError(errorMessage(e, "上传失败"));
      } finally {
        setUploading(false);
      }
    },
    [onError]
  );

  const remove = useCallback((id: number) => {
    setPendingPhotos((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const clear = useCallback(() => setPendingPhotos([]), []);

  return { pendingPhotos, uploading, addFiles, remove, clear };
}
