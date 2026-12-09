<script setup lang="ts">
import { useExplorerStore } from '../stores/explorerStore';

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'resume'): void;
  (e: 'open-settings'): void;
  (e: 'restart'): void;
  (e: 'return-title'): void;
}>();

const store = useExplorerStore();
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="400"
    persistent
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="pause-card" rounded="md" elevation="12">
      <div class="pause-header">
        <div class="pause-kicker font-mono-tabular">PAUSED</div>
        <h2 class="pause-title font-display">Pashupati 3D Explorer</h2>
        <p class="pause-zone">{{ store.currentZone.name }}</p>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="pause-actions">
        <v-btn
          color="primary"
          variant="flat"
          size="large"
          block
          class="pause-btn"
          @click="emit('resume')"
        >
          Resume Exploring
        </v-btn>

        <v-btn
          variant="outlined"
          color="#f5efe6"
          size="large"
          block
          class="pause-btn pause-btn-outline"
          @click="emit('open-settings')"
        >
          Settings
        </v-btn>

        <v-btn
          variant="outlined"
          color="#f5efe6"
          size="large"
          block
          class="pause-btn pause-btn-outline"
          @click="emit('restart')"
        >
          Reset to Courtyard
        </v-btn>

        <v-btn
          variant="text"
          color="rgba(245, 239, 230, 0.78)"
          size="large"
          block
          class="pause-btn"
          @click="emit('return-title')"
        >
          Main Menu
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.pause-card {
  background: #1d1915 !important;
  border: 1px solid rgba(212, 162, 58, 0.32);
  color: #f5efe6;
}

.pause-header {
  padding: 22px 24px 16px;
  text-align: center;
}

.pause-kicker {
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  color: #d4a23a;
}

.pause-title {
  margin: 4px 0 0;
  font-size: 1.9rem;
  font-weight: 600;
  line-height: 1.1;
}

.pause-zone {
  margin: 6px 0 0;
  font-size: 0.84rem;
  color: rgba(245, 239, 230, 0.68);
}

.pause-actions {
  padding: 18px 24px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pause-btn {
  text-transform: none;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.pause-btn-outline {
  border-color: rgba(245, 239, 230, 0.28);
}
</style>
