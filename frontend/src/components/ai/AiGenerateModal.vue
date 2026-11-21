<script setup lang="ts">
import { ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import BaseButton from '../common/BaseButton.vue';

const props = defineProps<{
  show: boolean;
  remaining?: number;
  limit?: number;
  loading?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  close: [];
  generate: [prompt: string];
}>();

const prompt = ref('');
const MAX_LENGTH = 500;

function handleSubmit() {
  const text = prompt.value.trim();
  if (!text) return;
  emit('generate', text);
}

function handleClose() {
  prompt.value = '';
  emit('close');
}
</script>

<template>
  <BaseModal :show="show" title="Generate Board with AI" max-width="max-w-md" @close="handleClose">
    <div class="space-y-4">
      <p class="text-xs font-light leading-relaxed text-slate-500">
        請描述一段你目前的專案內容，AI 將會為你生成專屬的看板
      </p>

      <div class="space-y-1">
        <textarea
          v-model="prompt"
          :maxlength="MAX_LENGTH"
          rows="4"
          placeholder="例如：我要一個音樂製作流程的專案，期限五天，幫我安排每日任務.... "
          class="block w-full px-3 py-2 bg-white text-gray-800 text-sm rounded-sm border border-black/8 transition-colors placeholder:text-gray-600 focus:outline-none focus:border-black/20 resize-none"
        />
        <div class="flex justify-between text-xs font-light leading-relaxed text-slate-500">
          <span v-if="remaining !== undefined">
            {{ remaining }}<template v-if="limit !== undefined"> / {{ limit }}</template> remaining
            today
          </span>
          <span>{{ prompt.length }} / {{ MAX_LENGTH }}</span>
        </div>
      </div>

      <p v-if="error" class="text-xs font-light leading-relaxed text-red-800">
        {{ error }}
      </p>

      <div class="flex justify-end gap-3 pt-2">
        <BaseButton variant="tertiary" @click="handleClose">Cancel</BaseButton>
        <BaseButton
          variant="primary"
          :disabled="!prompt.trim()"
          :loading="loading"
          @click="handleSubmit"
        >
          Generate
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
