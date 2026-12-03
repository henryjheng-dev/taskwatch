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

  function cancel() {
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

  async function execute(val: string) {
    if (!val.trim()) return;
    loading.value = true;
    abortController = new AbortController();
    try {
      const res = await fetchFn(val.trim(), abortController.signal);
      results.value = res;
    } catch (e: any) {
      if (e?.name === 'AbortError' || e?.code === 'ERR_CANCELED') return;
      results.value = [];
    } finally {
      loading.value = false;
    }
  }

  watch(query, (val) => {
    if (debounceTimer) clearTimeout(debounceTimer);
    if (abortController) abortController.abort();

    if (!val.trim()) {
      results.value = [];
      loading.value = false;
      return;
    }

    debounceTimer = setTimeout(() => execute(val), debounceMs);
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
