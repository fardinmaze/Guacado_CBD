<script setup>
// "− 2 +" counter for how many of a drink to add. The bag allows up to 20 of a line.
defineProps({
  modelValue: { type: Number, required: true },
  label: { type: String, required: true }, // the drink's name, for screen readers
  small: { type: Boolean, default: false }, // fits on the right of a builder card
})
defineEmits(['update:modelValue'])
</script>

<template>
  <div class="qs" :class="{ 'qs--sm': small }" role="group" :aria-label="`How many ${label}`">
    <button type="button" :aria-label="`One fewer ${label}`" :disabled="modelValue <= 1" @click="$emit('update:modelValue', modelValue - 1)">−</button>
    <output aria-live="polite">{{ modelValue }}</output>
    <button type="button" :aria-label="`One more ${label}`" :disabled="modelValue >= 20" @click="$emit('update:modelValue', modelValue + 1)">+</button>
  </div>
</template>

<style scoped>
.qs { display: inline-flex; align-items: center; justify-self: start; align-self: flex-start; border: 1.5px solid #cfc9bc; border-radius: 999px; background: #fff; }
.qs button { width: 40px; height: 40px; border: 0; border-radius: 50%; background: none; color: var(--ink); font: 700 20px/1 var(--f-body); cursor: pointer; }
.qs button:disabled { opacity: 0.35; cursor: not-allowed; }
.qs button:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.qs output { min-width: 32px; text-align: center; font: 900 20px/1 var(--f-display); font-stretch: 80%; }
.qs--sm button { width: 28px; height: 28px; font-size: 16px; }
.qs--sm output { min-width: 22px; font-size: 16px; }
</style>
