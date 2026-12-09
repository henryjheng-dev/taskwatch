<script setup lang="ts">
import { Check, X } from '@lucide/vue';
import { useToastStore } from '../../stores/toast';

const toastStore = useToastStore();

const typeStyles: Record<string, string> = {
  success: 'border-green-600',
  error: 'border-red-600',
  warning: 'border-amber-600',
  info: 'border-blue-600',
};
</script>

<template>
  <div class="fixed bottom-4 right-4 z-100 flex flex-col gap-2">
    <div
      v-for="toast in toastStore.toasts"
      :key="toast.id"
      class="flex items-center gap-2 rounded-lg border bg-white px-4 py-3 text-gray-1000 shadow-lg"
      :class="typeStyles[toast.type]"
    >
      <Check
        v-if="toast.type === 'success'"
        class="h-4 w-4 shrink-0 text-green-700"
        :stroke-width="2.5"
      />
      <X
        v-else-if="toast.type === 'error'"
        class="h-4 w-4 shrink-0 text-red-700"
        :stroke-width="2.5"
      />
      <span class="text-xs font-light leading-relaxed">{{ toast.message }}</span>
      <button
        class="ml-2 text-current opacity-50 hover:opacity-100"
        @click="toastStore.remove(toast.id)"
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
