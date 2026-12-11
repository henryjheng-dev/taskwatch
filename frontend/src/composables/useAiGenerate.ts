import { ref } from 'vue';
import { aiApi } from '../api';
import type { AiUsage } from '../types';

export function useAiGenerate() {
  const usage = ref<AiUsage | null>(null);
  const loading = ref(false);
  const error = ref('');

  async function fetchUsage() {
    try {
      const res = await aiApi.getUsage();
      usage.value = res.data;
    } catch {
      usage.value = null;
    }
  }

  async function generate(prompt: string) {
    loading.value = true;
    error.value = '';
    try {
      const res = await aiApi.generate({ prompt });
      return res.data;
    } catch (err: any) {
      const status = err.response?.status;
      const msg = err.response?.data?.message;

      if (status === 429 && typeof msg === 'string') {
        error.value = msg;
      } else {
        error.value = 'AI 生成失敗，請稍後再試';
      }
      console.error('AI generate failed', err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  function clearError() {
    error.value = '';
  }

  return { usage, loading, error, fetchUsage, generate, clearError };
}
