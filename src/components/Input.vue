<script setup>
import { ref } from "vue";
import { theme } from "@stores/theme";
import Container from "./Container.vue";

defineProps({
  label: {},
  modelValue: {},
  placeholder: {},
  type: { default: "text" },
  disabled: { type: Boolean, default: false },
  number: { type: Boolean, default: false },
  // Granularidade do stepper quando `number` (ex.: "0.05" pra distância,
  // "1" pra peso/slots). Só usada quando `number` é true — texto usa o
  // mascaramento (`maska`) abaixo.
  step: { default: "any" },
  max: { default: 255 },
  maska: {},
  maskaTokens: {},
});
const emit = defineEmits(["update:modelValue"]);
const inputRef = ref(null);

function onInput(event) {
  emit("update:modelValue", event.target.value);
}

defineExpose({ focus: () => inputRef.value?.focus?.() });
</script>

<template>
  <Container
    :class="[
      'relative transition',
      disabled ? 'opacity-50 cursor-not-allowed' : '',
      theme.grayscale ? 'focus-within:ring-white' : 'focus-within:ring-main',
    ]"
  >
    <label
      class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none"
    >
      {{ label }}
    </label>
    <input
      ref="inputRef"
      v-maska="!number ? maska : undefined"
      :type="number ? 'number' : type"
      :step="number ? step : undefined"
      :class="[
        'w-full pt-7 pb-3 px-5 bg-transparent placeholder:text-white/50',
        disabled ? 'cursor-not-allowed' : '',
      ]"
      :placeholder="placeholder"
      :value="modelValue"
      :disabled="disabled"
      :maxlength="number ? undefined : max"
      :data-maska-tokens="!number ? maskaTokens : undefined"
      @input="onInput"
    />
  </Container>
</template>
