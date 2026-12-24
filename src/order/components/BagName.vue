<script setup>
import { ref } from 'vue'
import { useOrder } from '@/order/useOrder'

// Names the bag ("Sam’s bag") from inside the drawer. There are no accounts, so this shares
// the checkout Name field and is remembered on this device.
const order = useOrder()
const editing = ref(false)
const text = ref('')

function start() {
  text.value = order.state.guestName
  editing.value = true
}
function save() {
  if (!text.value.trim() && !order.state.guestName) return
  order.state.guestName = text.value.trim().slice(0, 40)
  editing.value = false
}
</script>

<template>
  <form v-if="editing || !order.state.guestName.trim()" class="bn" @submit.prevent="save">
    <input v-model="text" type="text" maxlength="40" autocomplete="given-name" placeholder="Your name" aria-label="Your name" />
    <button type="submit">Save</button>
  </form>
  <button v-else type="button" class="bn__edit" @click="start">Change name</button>
</template>

<style scoped>
.bn { display: flex; gap: 8px; margin-top: 8px; }
.bn input { flex: 1; min-width: 0; min-height: 40px; padding: 0 12px; border: 1.5px solid #c8bfb0; border-radius: 3px; background: #fff; color: var(--ink); font: 500 16px var(--f-body); }
.bn input:focus-visible, .bn button:focus-visible, .bn__edit:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.bn button { min-height: 40px; padding: 0 16px; border: 0; border-radius: 3px; background: var(--ink); color: #fff; font: 600 13px/1 var(--f-display); text-transform: uppercase; cursor: pointer; }
.bn__edit { margin-top: 4px; padding: 0; min-height: 28px; border: 0; background: none; color: var(--accent-text); font: 600 12px var(--f-body); text-decoration: underline; cursor: pointer; }
</style>
