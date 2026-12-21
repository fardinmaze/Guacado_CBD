<script setup>
// Single-choice chips under a picked extra card: the Jarritos flavor, or the kind of chicken or beef.
defineProps({
  label: { type: String, required: true }, // for screen readers, e.g. "Side Cup of Beef: choose your beef"
  options: { type: Array, required: true },
  modelValue: { type: String, default: '' },
})
defineEmits(['update:modelValue'])
</script>

<template>
  <div class="chips" role="radiogroup" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.name"
      type="button"
      role="radio"
      class="chip"
      :aria-checked="modelValue === o.name"
      @click="$emit('update:modelValue', o.name)"
    >
      {{ o.name }}
    </button>
  </div>
</template>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 0 2px; }
.chip { min-height: 36px; padding: 0 12px; border: 1.5px solid #c8bfb0; border-radius: 999px; background: #fff; color: var(--ink); font: 700 13px/1 var(--f-body); cursor: pointer; }
.chip:hover { border-color: var(--ink); }
.chip[aria-checked='true'] { background: var(--guac); border-color: var(--guac); color: #fff; }
.chip:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>
