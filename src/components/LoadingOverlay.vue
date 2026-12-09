<script setup lang="ts">
import { useExplorerStore } from '../stores/explorerStore';

const store = useExplorerStore();
</script>

<template>
  <div
    class="loading-overlay"
    role="status"
    aria-live="polite"
    aria-label="Loading 3D environment"
  >
    <div class="loading-card">
      <div class="loading-title font-display">Pashupati 3D Explorer</div>
      <v-progress-linear
        :model-value="store.loadingProgress"
        color="primary"
        bg-color="rgba(245, 239, 230, 0.12)"
        height="4"
        rounded
        class="my-4"
      />
      <div class="loading-meta">
        <span>{{ store.loadingStatus }}</span>
        <span class="font-mono-tabular">{{ store.loadingProgress }}%</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #15120f;
}

.loading-card {
  width: min(360px, 86vw);
  text-align: center;
}

.loading-title {
  font-size: 2rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #f5efe6;
}

.loading-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.72);
}
</style>
