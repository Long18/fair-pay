import type { AssistantChatCompletion, AssistantChatFn } from "@/modules/ai-chat/orchestrator";
import {
  DEFAULT_WEB_LLM_MODEL,
  isWebLlmModelId,
  WEB_LLM_COMPAT_MODEL,
  WEB_LLM_MODEL_LIST,
  WEB_LLM_MODEL_STORAGE_KEY,
  type LocalLlmChatRequest,
  type LocalLlmStatus,
  type LocalLlmStatusListener,
  type LocalLlmWorkerRequest,
  type LocalLlmWorkerResponse,
  type WebLlmModelId,
} from "./types";
import { createChunkBatcher, createLoadingStatusThrottle } from "./ui-throttle";

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

type LocalLlmRequestWithoutId =
  | { type: "load"; model: string }
  | { type: "chat"; payload: LocalLlmChatRequest }
  | { type: "delete-model-cache"; model: string };

const listeners = new Set<LocalLlmStatusListener>();
const pending = new Map<number, PendingRequest>();
const chunkListeners = new Map<number, (delta: string) => void>();
const chunkBatchers = new Map<number, ReturnType<typeof createChunkBatcher>>();

let pendingLoadingStatus: LocalLlmStatus | null = null;
const flushLoadingStatus = createLoadingStatusThrottle(() => {
  if (pendingLoadingStatus) {
    status = pendingLoadingStatus;
    listeners.forEach((listener) => listener(status));
  }
});

let worker: Worker | null = null;
let requestId = 0;
let status: LocalLlmStatus = getInitialStatus();

function supportsWebGpu(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

function readStoredModel(): WebLlmModelId {
  if (typeof window === "undefined") return DEFAULT_WEB_LLM_MODEL;

  try {
    const stored = window.localStorage.getItem(WEB_LLM_MODEL_STORAGE_KEY);
    return stored && isWebLlmModelId(stored) ? stored : DEFAULT_WEB_LLM_MODEL;
  } catch {
    return DEFAULT_WEB_LLM_MODEL;
  }
}

function writeStoredModel(model: WebLlmModelId): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(WEB_LLM_MODEL_STORAGE_KEY, model);
  } catch {
    // Storage can be disabled in private or embedded browser contexts.
  }
}

function getInitialStatus(): LocalLlmStatus {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return { state: "unsupported", reason: "Local AI requires a browser with Web Worker support." };
  }

  if (!supportsWebGpu()) {
    return { state: "unsupported", reason: "Local AI requires a browser with WebGPU support." };
  }

  return { state: "idle", model: readStoredModel() };
}

function setStatus(next: LocalLlmStatus): void {
  status = next;
  listeners.forEach((listener) => listener(status));
}

function rejectPending(error: Error): void {
  pending.forEach(({ reject }) => reject(error));
  pending.clear();
}

function ensureWorker(): Worker {
  if (worker) return worker;

  worker = new Worker(new URL("./web-llm.worker.ts", import.meta.url), { type: "module" });

  worker.addEventListener("message", (event: MessageEvent<LocalLlmWorkerResponse>) => {
    const message = event.data;

    if (message.type === "loading") {
      pendingLoadingStatus = {
        state: "loading",
        model: message.model,
        progress: message.progress,
        message: message.message,
        fromCache: message.fromCache,
      };
      flushLoadingStatus();
      return;
    }

    if (message.type === "ready") {
      pendingLoadingStatus = null;
      setStatus({ state: "ready", model: message.model });
      if (typeof message.id === "number") {
        pending.get(message.id)?.resolve(status);
        pending.delete(message.id);
      }
      return;
    }

    if (message.type === "chunk") {
      const listener = chunkListeners.get(message.id);
      if (listener) {
        let batcher = chunkBatchers.get(message.id);
        if (!batcher) {
          batcher = createChunkBatcher((delta) => listener(delta));
          chunkBatchers.set(message.id, batcher);
        }
        batcher.push(message.delta);
      }
      return;
    }

    if (message.type === "response") {
      const batcher = chunkBatchers.get(message.id);
      if (batcher) {
        batcher.flush();
        batcher.dispose();
        chunkBatchers.delete(message.id);
      }
      chunkListeners.delete(message.id);
      pending.get(message.id)?.resolve({ message: { content: message.content } });
      pending.delete(message.id);
      return;
    }

    if (message.type === "cache-deleted") {
      pending.get(message.id)?.resolve(undefined);
      pending.delete(message.id);
      setStatus({ state: "idle", model: message.model });
      return;
    }

    if (message.type === "error") {
      const model = message.model ?? DEFAULT_WEB_LLM_MODEL;
      const error = new Error(message.message);
      setStatus({ state: "error", model, message: message.message });
      if (typeof message.id === "number") {
        pending.get(message.id)?.reject(error);
        pending.delete(message.id);
      } else {
        rejectPending(error);
      }
    }
  });

  worker.addEventListener("error", (event) => {
    const error = new Error(event.message || "Local AI worker failed.");
    setStatus({ state: "error", model: DEFAULT_WEB_LLM_MODEL, message: error.message });
    rejectPending(error);
  });

  return worker;
}

const LOCAL_LLM_CHAT_TIMEOUT_MS = 90_000;

function postRequest<T>(
  request: LocalLlmRequestWithoutId,
  onChunk?: (delta: string) => void,
  options?: { timeoutMs?: number },
): Promise<T> {
  const id = ++requestId;
  const activeWorker = ensureWorker();

  if (onChunk) {
    chunkListeners.set(id, onChunk);
  }

  return new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (fn: () => void) => {
      if (timer !== undefined) clearTimeout(timer);
      fn();
    };

    const disposeChunkBatcher = () => {
      const batcher = chunkBatchers.get(id);
      if (batcher) {
        batcher.dispose();
        chunkBatchers.delete(id);
      }
    };

    if (options?.timeoutMs && options.timeoutMs > 0) {
      timer = setTimeout(() => {
        pending.delete(id);
        chunkListeners.delete(id);
        disposeChunkBatcher();
        finish(() => reject(new Error("LOCAL_LLM_CHAT_TIMEOUT")));
      }, options.timeoutMs);
    }

    pending.set(id, {
      resolve: (value) => finish(() => resolve(value as T)),
      reject: (err) => {
        disposeChunkBatcher();
        finish(() => reject(err));
      },
    });
    activeWorker.postMessage({ id, ...request } satisfies LocalLlmWorkerRequest);
  }).finally(() => {
    chunkListeners.delete(id);
  });
}

function isStorageBufferLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /maxStorageBuffersPerShaderStage/i.test(message);
}

export function getLocalLlmStatus(): LocalLlmStatus {
  if (status.state === "unsupported") return status;

  if (!supportsWebGpu()) {
    status = { state: "unsupported", reason: "Local AI requires a browser with WebGPU support." };
  }

  return status;
}

export function subscribeLocalLlmStatus(listener: LocalLlmStatusListener): () => void {
  listeners.add(listener);
  listener(getLocalLlmStatus());
  return () => {
    listeners.delete(listener);
  };
}

export function getSelectedModel(): WebLlmModelId {
  return readStoredModel();
}

export function selectModel(model: WebLlmModelId): LocalLlmStatus {
  writeStoredModel(model);

  const current = getLocalLlmStatus();
  if (current.state === "unsupported") return current;

  if (current.state === "ready" || current.state === "loading") {
    reset();
  } else {
    setStatus({ state: "idle", model });
  }

  return getLocalLlmStatus();
}

export async function loadModel(model = getSelectedModel()): Promise<LocalLlmStatus> {
  const current = getLocalLlmStatus();
  if (current.state === "unsupported") return current;
  if (current.state === "ready" && current.model === model) return current;
  if (current.state === "loading" && current.model === model) return current;

  if (isWebLlmModelId(model)) writeStoredModel(model);

  const fromCache = await checkModelCached(model);
  setStatus({
    state: "loading",
    model,
    progress: 0,
    message: fromCache ? "Loading model from device..." : "Downloading local model...",
    fromCache,
  });
  try {
    return await postRequest<LocalLlmStatus>({ type: "load", model });
  } catch (error) {
    if (model !== WEB_LLM_COMPAT_MODEL && isStorageBufferLimitError(error)) {
      writeStoredModel(WEB_LLM_COMPAT_MODEL);
      const compatCached = await checkModelCached(WEB_LLM_COMPAT_MODEL);
      setStatus({
        state: "loading",
        model: WEB_LLM_COMPAT_MODEL,
        progress: 0,
        message: "Device WebGPU limits are low. Loading a smaller local model...",
        fromCache: compatCached,
      });
      try {
        return await postRequest<LocalLlmStatus>({ type: "load", model: WEB_LLM_COMPAT_MODEL });
      } catch (fallbackError) {
        // If compat model also fails, mark as unsupported
        if (isStorageBufferLimitError(fallbackError)) {
          setStatus({
            state: "unsupported",
            reason:
              "Your WebGPU device cannot run local AI models. Try a smaller model in the picker or use another browser with WebGPU.",
          });
          return getLocalLlmStatus();
        }
        throw fallbackError;
      }
    }

    throw error;
  }
}

export async function deleteSelectedModelCache(model = getSelectedModel()): Promise<void> {
  const current = getLocalLlmStatus();
  if (current.state === "unsupported") return;

  if (current.state === "ready" || current.state === "loading") {
    reset();
  }

  await postRequest<void>({ type: "delete-model-cache", model });
  setStatus({ state: "idle", model });
}

/**
 * Check whether a specific model's weights are already cached in the browser.
 * Checks IndexedDB (preferred) and legacy Cache API.
 * Returns false on any error (e.g. cache API unavailable in insecure context).
 */
export async function checkModelCached(model: string): Promise<boolean> {
  try {
    // The library is about 2 MB compressed, so it only loads once someone uses the assistant.
    const [{ hasModelInCache }, { WEBLLM_APP_CONFIG, WEBLLM_LEGACY_APP_CONFIG }] = await Promise.all([
      import("@mlc-ai/web-llm"),
      import("./webllm-app-config"),
    ]);
    if (await hasModelInCache(model, WEBLLM_APP_CONFIG)) return true;
    return await hasModelInCache(model, WEBLLM_LEGACY_APP_CONFIG);
  } catch {
    return false;
  }
}

/**
 * Check cache status for every model in the catalog.
 * Returns a Set of model IDs that are already downloaded.
 */
export async function checkAllModelsCached(): Promise<Set<string>> {
  const results = await Promise.allSettled(
    WEB_LLM_MODEL_LIST.map(async (m) => ({ id: m.id, cached: await checkModelCached(m.id) })),
  );
  const cached = new Set<string>();
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.cached) {
      cached.add(r.value.id);
    }
  }
  return cached;
}

/**
 * Delete cache for any specific model (not just the currently selected one).
 * Resets the worker if that model happens to be loaded right now.
 */
export async function deleteModelCache(model: string): Promise<void> {
  const current = getLocalLlmStatus();
  if (current.state === "unsupported") return;

  // If the model being deleted is currently loaded, reset the worker first.
  if (
    (current.state === "ready" || current.state === "loading") &&
    "model" in current &&
    current.model === model
  ) {
    reset();
  }

  await postRequest<void>({ type: "delete-model-cache", model });

  // Only update status if the deleted model matches the currently selected one.
  const selected = getSelectedModel();
  if (model === selected) {
    setStatus({ state: "idle", model });
  }
}

export const chat: AssistantChatFn = async (messages, options): Promise<AssistantChatCompletion> => {
  const current = getLocalLlmStatus();
  if (current.state !== "ready") {
    throw new Error("Local AI model is not ready. Load the model before chatting.");
  }

  return postRequest<AssistantChatCompletion>(
    {
      type: "chat",
      payload: {
        messages,
        model: options.model ?? current.model,
      },
    },
    options.onChunk,
    { timeoutMs: LOCAL_LLM_CHAT_TIMEOUT_MS },
  );
};

export function reset(): void {
  worker?.terminate();
  worker = null;
  rejectPending(new Error("Local AI worker was reset."));
  setStatus(getInitialStatus());
}
