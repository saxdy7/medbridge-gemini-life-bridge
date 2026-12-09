"use client";

import { useCallback, useState } from "react";
import type { AttachedFile } from "@/components/Step1Intake";
import { validateUpload, type UploadRejection } from "@/lib/intake";

/** Reported for each refused file so the page can show a translated message. */
export type RejectHandler = (reason: UploadRejection, fileName: string) => void;

/** Up to three photo/PDF attachments with image previews; object URLs are revoked on removal. */
export function useAttachments(onReject: RejectHandler) {
  const [files, setFiles] = useState<AttachedFile[]>([]);

  const add = useCallback(
    (incoming: FileList | File[]) => {
      setFiles((prev) => {
        const next = [...prev];
        for (const file of Array.from(incoming)) {
          const rejection = validateUpload(file, next.length);
          if (rejection) {
            onReject(rejection, file.name);
            if (rejection === "uploadMaxError") break;
            continue;
          }
          next.push({ file, objectUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null });
        }
        return next;
      });
    },
    [onReject],
  );

  const remove = useCallback((index: number) => {
    setFiles((prev) => {
      const target = prev[index];
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((_, i) => i !== index);
    });
  }, []);

  const clear = useCallback(() => {
    setFiles((prev) => {
      prev.forEach((f) => f.objectUrl && URL.revokeObjectURL(f.objectUrl));
      return [];
    });
  }, []);

  return { files, add, remove, clear };
}
