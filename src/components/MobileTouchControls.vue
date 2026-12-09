<script setup lang="ts">
import { ref } from 'vue';
import { useExplorerStore } from '../stores/explorerStore';

const emit = defineEmits<{
  (e: 'move', moveX: number, moveZ: number): void;
  (e: 'look', deltaYaw: number, deltaPitch: number): void;
  (e: 'action', action: 'jump' | 'crouch' | 'switchCamera' | 'interact'): void;
}>();

const store = useExplorerStore();

const stickEl = ref<HTMLElement | null>(null);
const knobX = ref(0);
const knobY = ref(0);
let stickPointerId: number | null = null;
let lookPointerId: number | null = null;
let lastLookX = 0;
let lastLookY = 0;

const MAX_STICK_RADIUS = 38;

function updateStickFromPointer(clientX: number, clientY: number) {
  if (!stickEl.value) return;
  const rect = stickEl.value.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > MAX_STICK_RADIUS) {
    dx = (dx / dist) * MAX_STICK_RADIUS;
    dy = (dy / dist) * MAX_STICK_RADIUS;
  }
  knobX.value = dx;
  knobY.value = dy;
  // Screen up (-dy) corresponds to forward (+moveZ)
  emit('move', dx / MAX_STICK_RADIUS, -dy / MAX_STICK_RADIUS);
}

function onStickDown(e: PointerEvent) {
  if (stickPointerId !== null) return;
  stickPointerId = e.pointerId;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  updateStickFromPointer(e.clientX, e.clientY);
}

function onStickMove(e: PointerEvent) {
  if (e.pointerId !== stickPointerId) return;
  updateStickFromPointer(e.clientX, e.clientY);
}

function onStickUp(e: PointerEvent) {
  if (e.pointerId !== stickPointerId) return;
  stickPointerId = null;
  knobX.value = 0;
  knobY.value = 0;
  emit('move', 0, 0);
}

function onLookDown(e: PointerEvent) {
  if (lookPointerId !== null) return;
  lookPointerId = e.pointerId;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
}

function onLookMove(e: PointerEvent) {
  if (e.pointerId !== lookPointerId) return;
  const dx = e.clientX - lastLookX;
  const dy = e.clientY - lastLookY;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  const sens = 0.0045 * store.settings.mouseSensitivity;
  emit('look', -dx * sens, -dy * sens);
}

function onLookUp(e: PointerEvent) {
  if (e.pointerId !== lookPointerId) return;
  lookPointerId = null;
}
</script>

<template>
  <div class="touch-controls-layer" data-testid="mobile-touch-controls">
    <!-- Right-side camera touch-look pad (does not obstruct top/bottom controls) -->
    <div
      class="touch-look-zone"
      aria-label="Drag to look around"
      @pointerdown="onLookDown"
      @pointermove="onLookMove"
      @pointerup="onLookUp"
      @pointercancel="onLookUp"
    />

    <!-- Bottom-left virtual analog thumbstick -->
    <div
      ref="stickEl"
      class="touch-stick-base"
      role="application"
      aria-label="Virtual movement thumbstick"
      data-testid="touch-joystick"
      @pointerdown.prevent="onStickDown"
      @pointermove="onStickMove"
      @pointerup="onStickUp"
      @pointercancel="onStickUp"
    >
      <div
        class="touch-stick-knob"
        :style="{ transform: `translate(${knobX}px, ${knobY}px)` }"
      />
    </div>

    <!-- Bottom-right ergonomic thumb actions (>= 48px targets) -->
    <div class="touch-action-cluster">
      <button
        v-if="store.activeWorldPrompt || store.activeNpcPrompt"
        type="button"
        class="touch-btn touch-btn-accent"
        aria-label="Interact"
        data-testid="touch-interact-btn"
        @click="emit('action', 'interact')"
      >
        Act
      </button>

      <button
        type="button"
        class="touch-btn"
        aria-label="Switch camera view"
        data-testid="touch-camera-btn"
        @click="emit('action', 'switchCamera')"
      >
        {{ store.settings.cameraMode === 'third-person' ? '1P' : '3P' }}
      </button>

      <button
        type="button"
        class="touch-btn"
        :class="{ active: store.player.isCrouching }"
        aria-label="Toggle crouch"
        data-testid="touch-crouch-btn"
        @click="emit('action', 'crouch')"
      >
        Crouch
      </button>

      <button
        type="button"
        class="touch-btn touch-btn-primary"
        aria-label="Jump"
        data-testid="touch-jump-btn"
        @click="emit('action', 'jump')"
      >
        Jump
      </button>
    </div>
  </div>
</template>

<style scoped>
.touch-controls-layer {
  position: fixed;
  inset: 0;
  z-index: 16;
  pointer-events: none;
  user-select: none;
  touch-action: none;
}

.touch-look-zone {
  position: absolute;
  right: 0;
  top: 76px;
  width: 55vw;
  height: calc(100vh - 240px);
  pointer-events: auto;
  touch-action: none;
}

.touch-stick-base {
  position: absolute;
  left: 24px;
  bottom: 24px;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  background: rgba(21, 18, 15, 0.56);
  border: 2px solid rgba(212, 162, 58, 0.48);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  touch-action: none;
}

.touch-stick-knob {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: rgba(212, 162, 58, 0.85);
  border: 2px solid #f5efe6;
  pointer-events: none;
}

.touch-action-cluster {
  position: absolute;
  right: 20px;
  bottom: 24px;
  display: grid;
  grid-template-columns: repeat(2, minmax(54px, 60px));
  gap: 10px;
  pointer-events: auto;
}

.touch-btn {
  min-width: 54px;
  min-height: 48px;
  border-radius: 10px;
  border: 1px solid rgba(245, 239, 230, 0.28);
  background: rgba(21, 18, 15, 0.78);
  color: #f5efe6;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.touch-btn.active {
  border-color: rgba(212, 162, 58, 0.9);
  background: rgba(168, 120, 32, 0.86);
  color: #fffaf2;
}

.touch-btn-primary {
  border: 1.5px solid rgba(212, 162, 58, 0.9);
  background: rgba(21, 18, 15, 0.86);
  color: #f3d58b;
}

.touch-btn-accent {
  border-color: rgba(235, 198, 108, 0.9);
  background: rgba(181, 122, 28, 0.86);
  color: #fffaf2;
}
</style>
