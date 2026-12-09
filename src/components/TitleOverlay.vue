<script setup lang="ts">
import { useExplorerStore } from '../stores/explorerStore';

const emit = defineEmits<{
  (e: 'start'): void;
  (e: 'open-settings'): void;
}>();

const store = useExplorerStore();
</script>

<template>
  <div class="title-overlay">
    <!-- Subtle top-bottom vignette scrim leaving central pagoda flyover unobstructed -->
    <div class="scrim-bottom" aria-hidden="true" />

    <div class="title-content">
      <div class="emblem-row" aria-hidden="true">
        <svg viewBox="0 0 120 44" width="110" height="40" fill="none">
          <path
            d="M22 39H98M30 39V28H90V39M16 28L60 15L104 28H16ZM38 22V14H82V22M27 14L60 4L93 14H27ZM60 0V4"
            stroke="#D4A23A"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle cx="60" cy="2" r="2" fill="#D4A23A" />
        </svg>
      </div>

      <h1 class="hero-title font-display">Pashupati 3D Explorer</h1>

      <p class="hero-subtitle">
        Geographically grounded 3D digital twin of the Pashupatinath Temple complex,
        Bagmati River bend, and Mrigasthali hills in Kathmandu, Nepal.
      </p>

      <div class="cta-row">
        <v-btn
          data-start="true"
          color="primary"
          size="large"
          variant="flat"
          rounded="sm"
          class="start-btn"
          @click="emit('start')"
        >
          Start Exploring
        </v-btn>

        <v-btn
          variant="outlined"
          size="large"
          rounded="sm"
          color="#f5efe6"
          class="settings-btn"
          @click="emit('open-settings')"
        >
          Settings
        </v-btn>
      </div>

      <p class="prototype-note">
        Spatial layout &amp; elevation from OpenStreetMap &amp; NASA SRTM 30m · Architectural roofs &amp; details provisional
      </p>
    </div>

    <div class="controls-strip" aria-label="Controls guide">
      <span>WASD Move</span>
      <span aria-hidden="true">·</span>
      <span>Mouse Look</span>
      <span aria-hidden="true">·</span>
      <span>Shift Sprint</span>
      <span aria-hidden="true">·</span>
      <span>Space Jump</span>
      <span aria-hidden="true">·</span>
      <span>Esc Release Mouse</span>
    </div>

    <span class="sr-only">Current phase: {{ store.phase }}</span>
  </div>
</template>

<style scoped>
.title-overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  padding: 28px 24px 24px;
  pointer-events: none;
}

.scrim-bottom {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(16, 13, 10, 0.88) 0%,
    rgba(16, 13, 10, 0.42) 38%,
    rgba(16, 13, 10, 0.08) 70%,
    rgba(16, 13, 10, 0.22) 100%
  );
  pointer-events: none;
}

.title-content {
  position: relative;
  z-index: 1;
  max-width: 640px;
  text-align: center;
  pointer-events: auto;
  margin-bottom: 24px;
}

.emblem-row {
  display: flex;
  justify-content: center;
  margin-bottom: 10px;
}

.hero-title {
  margin: 0;
  font-size: clamp(2.4rem, 4.6vw, 3.8rem);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: #f5efe6;
  text-wrap: balance;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.55);
}

.hero-subtitle {
  margin: 12px auto 0;
  max-width: 540px;
  font-size: 0.98rem;
  line-height: 1.55;
  color: rgba(245, 239, 230, 0.86);
}

.cta-row {
  display: flex;
  justify-content: center;
  gap: 14px;
  margin-top: 22px;
}

.start-btn {
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: none;
  padding: 0 28px;
}

.settings-btn {
  text-transform: none;
  border-color: rgba(245, 239, 230, 0.36);
}

.prototype-note {
  margin: 14px 0 0;
  font-size: 0.78rem;
  color: rgba(245, 239, 230, 0.65);
}

.controls-strip {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  font-size: 0.78rem;
  color: rgba(245, 239, 230, 0.74);
  letter-spacing: 0.02em;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}
</style>
