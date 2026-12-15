import { ref, watch, onUnmounted } from 'vue';

export function useSearch<T>(
  fetchFn: (query: string, signal: AbortSignal) => Promise<T[]>,
  options?: { debounceMs?: number },
) {
  const debounceMs = options?.debounceMs ?? 200;

  const query = ref('');
  const results = ref<T[]>([]);
  const loading = ref(false);

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let abortController: AbortController | null = null;
  let requestSeq = 0;

  function cancel() {
    requestSeq += 1;
    // 取消防抖計時器
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    // 直接中斷請求
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
  }

  async function execute(val: string, seq: number) {
    if (seq !== requestSeq) return;

    const controller = new AbortController();
    abortController = controller;
    try {
      const res = await fetchFn(val.trim(), controller.signal);
      if (seq !== requestSeq) return;
      results.value = res;
    } catch (e: any) {
      if (seq !== requestSeq) return;
      if (e?.name === 'AbortError' || e?.code === 'ERR_CANCELED') return;
      results.value = [];
    } finally {
      if (seq === requestSeq) {
        loading.value = false;
        abortController = null;
      }
    }
  }

  watch(query, (val) => {
    // 每一次 query 變更，就產生一個新的版本號
    const seq = ++requestSeq;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (abortController) {
      abortController.abort();
      abortController = null;
    }

    if (!val.trim()) {
      results.value = [];
      loading.value = false;
      return;
    }

    loading.value = true;
    results.value = [];

    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void execute(val, seq);
    }, debounceMs);
  });

  function reset() {
    cancel();
    query.value = '';
    results.value = [];
    loading.value = false;
  }

  onUnmounted(cancel);

  return { query, results, loading, reset };
}
