import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "mistribhai_request_draft_v1";

export interface RequestDraft {
  problemTypeId: string;
  hasHazard: boolean;
  description: string;
  area: string;
  address: string;
  landmark: string;
  lat: number | null;
  lng: number | null;
  electricianId: string;
  idempotencyKey: string;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyDraft(): RequestDraft {
  return {
    problemTypeId: "",
    hasHazard: false,
    description: "",
    area: "",
    address: "",
    landmark: "",
    lat: null,
    lng: null,
    electricianId: "",
    idempotencyKey: generateIdempotencyKey(),
  };
}

function loadDraftFromStorage(): RequestDraft {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyDraft();
    const parsed = JSON.parse(raw) as Partial<RequestDraft>;
    return {
      ...createEmptyDraft(),
      ...parsed,
      idempotencyKey: parsed.idempotencyKey || generateIdempotencyKey(),
    };
  } catch {
    return createEmptyDraft();
  }
}

export function isStep1Complete(draft: RequestDraft): boolean {
  if (!draft.problemTypeId) return false;
  if (draft.problemTypeId === "other" && !draft.description.trim()) {
    return false;
  }
  return true;
}

export function isStep2Complete(draft: RequestDraft): boolean {
  return draft.area.trim().length >= 2 && draft.address.trim().length >= 5;
}

export function isStep3Complete(draft: RequestDraft): boolean {
  return Boolean(draft.electricianId);
}

export function getRedirectIfEarlierStepUnfinished(
  draft: RequestDraft,
  currentStep: 1 | 2 | 3 | 4
): string | null {
  if (currentStep >= 2 && !isStep1Complete(draft)) {
    return "/request/problem";
  }
  if (currentStep >= 3 && !isStep2Complete(draft)) {
    return "/request/location";
  }
  if (currentStep >= 4 && !isStep3Complete(draft)) {
    return "/request/electrician";
  }
  return null;
}

interface RequestDraftContextValue {
  draft: RequestDraft;
  photoFile: File | null;
  photoPreviewUrl: string | null;
  updateDraft: (patch: Partial<RequestDraft>) => void;
  setPhoto: (file: File | null) => void;
  prefillDraft: (values: Partial<RequestDraft>) => void;
  resetDraft: () => void;
}

const RequestDraftContext = createContext<RequestDraftContextValue | null>(null);

export function RequestDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<RequestDraft>(() => loadDraftFromStorage());
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [draft]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const updateDraft = useCallback((patch: Partial<RequestDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const setPhoto = useCallback((file: File | null) => {
    setPhotoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setPhotoFile(file);
  }, []);

  const prefillDraft = useCallback((values: Partial<RequestDraft>) => {
    setPhoto(null);
    setDraft({
      ...createEmptyDraft(),
      ...values,
      idempotencyKey: generateIdempotencyKey(),
    });
  }, [setPhoto]);

  const resetDraft = useCallback(() => {
    setPhoto(null);
    const fresh = createEmptyDraft();
    setDraft(fresh);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, [setPhoto]);

  return (
    <RequestDraftContext.Provider
      value={{
        draft,
        photoFile,
        photoPreviewUrl,
        updateDraft,
        setPhoto,
        prefillDraft,
        resetDraft,
      }}
    >
      {children}
    </RequestDraftContext.Provider>
  );
}

export function useRequestDraft() {
  const ctx = useContext(RequestDraftContext);
  if (!ctx) {
    throw new Error("useRequestDraft must be used inside RequestDraftProvider");
  }
  return ctx;
}
