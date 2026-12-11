<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { formatKeyCodeLabel } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';
import type { GeoLandmark } from '../types/explorer';

const emit = defineEmits<{
  (e: 'open-quests'): void;
  (e: 'teleport', landmark: GeoLandmark): void;
}>();

const store = useExplorerStore();
const collapsed = ref(false);
let notifTimer: number | null = null;

function clearNotifTimer() {
  if (notifTimer !== null) {
    window.clearTimeout(notifTimer);
    notifTimer = null;
  }
}

watch(
  () => store.activeQuestNotification?.id ?? '',
  (nextId) => {
    clearNotifTimer();
    const item = store.activeQuestNotification;
    if (nextId && item) {
      const delay = Math.max(800, item.expiresAtMs - Date.now() + 60);
      notifTimer = window.setTimeout(() => {
        store.refreshQuestSnapshot();
      }, delay);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  clearNotifTimer();
});

const notificationKindLabel = computed(() => {
  const kind = store.activeQuestNotification?.kind;
  switch (kind) {
    case 'landmark-discovered':
      return 'Landmark Discovered';
    case 'objective-complete':
      return 'Objective Complete';
    case 'quest-complete':
      return 'Chapter Complete';
    case 'badge-unlocked':
      return 'Badge Earned';
    case 'new-objective':
      return 'Active Objective';
    default:
      return 'Exploration Update';
  }
});

const relativeDirectionText = computed(() => {
  const nav = store.navigationState;
  if (!nav.hasDestination) return '';
  if (nav.distanceM < 4) return 'Arrived';
  const deg = (nav.relativeYawRad * 180) / Math.PI;
  if (Math.abs(deg) <= 22) return 'Ahead';
  if (deg > 22 && deg <= 70) return 'Ahead Right';
  if (deg < -22 && deg >= -70) return 'Ahead Left';
  if (deg > 70 && deg <= 130) return 'To Your Right';
  if (deg < -70 && deg >= -130) return 'To Your Left';
  return 'Behind You';
});

const arrowRotationDeg = computed(() => {
  return Math.round((store.navigationState.relativeYawRad * 180) / Math.PI);
});

const currentObjective = computed(() => {
  const q = store.activeQuest;
  if (!q) return null;
  return q.spec.objectives[q.currentObjectiveIndex] ?? null;
});

const currentObjectiveProgress = computed(() => {
  const q = store.activeQuest;
  if (!q) return null;
  return q.objectives[q.currentObjectiveIndex] ?? null;
});

const nextObjectivePreview = computed(() => {
  const q = store.activeQuest;
  if (!q) return null;
  return q.spec.objectives[q.currentObjectiveIndex + 1] ?? null;
});

const currentStopVisited = computed(() =>
  store.tourState.visitedStopIds.includes(store.effectiveCurrentTourStop.id),
);

const questsKeyLabel = computed(() => formatKeyCodeLabel(store.settings.keyBindings.toggleQuests));
const tourKeyLabel = computed(() => formatKeyCodeLabel(store.settings.keyBindings.toggleTourMode));

function moveToCurrentTourStop() {
  const lm = PASHUPATI_LANDMARKS.find(
    (l) => l.id === store.effectiveCurrentTourStop.landmarkId,
  );
  if (lm) {
    emit('teleport', lm);
  }
}

function handleTourPrev() {
  if (store.isCoopTourOverlayActive) {
    void store.controlCoopTour('prev');
  } else {
    store.prevTourStop();
  }
}

function handleTourNext() {
  if (store.isCoopTourOverlayActive) {
    void store.controlCoopTour('next');
  } else {
    store.nextTourStop();
  }
}

function handleTourPauseToggle() {
  if (store.isCoopTourOverlayActive) {
    void store.controlCoopTour(store.effectiveTourState.paused ? 'resume' : 'pause');
  } else {
    store.togglePauseTour();
  }
}

function handleTourExit() {
  if (store.isCoopTourOverlayActive) {
    if (store.isMpHost) {
      void store.controlCoopTour('stop');
    } else {
      store.openMultiplayerDrawer('room');
    }
  } else {
    store.exitTour();
  }
}
</script>

<template>
  <div class="quest-hud-layer">
    <!-- Transient Quest / Landmark Discovery Notification -->
    <transition name="notif-fade">
      <div
        v-if="store.activeQuestNotification"
        class="quest-notif-toast hud-panel"
        role="status"
        aria-live="polite"
        data-testid="quest-notification-toast"
      >
        <div class="notif-top">
          <span class="notif-kind">{{ notificationKindLabel }}</span>
          <div class="notif-top-right">
            <span
              v-if="store.activeQuestNotification.pointsDelta"
              class="notif-pts font-mono-tabular"
            >
              +{{ store.activeQuestNotification.pointsDelta }} pts
            </span>
            <button
              type="button"
              class="notif-close"
              aria-label="Dismiss notification"
              data-testid="dismiss-quest-notif-btn"
              @click="store.dismissQuestNotification()"
            >
              ×
            </button>
          </div>
        </div>
        <div class="notif-title font-display">{{ store.activeQuestNotification.title }}</div>
        <div v-if="store.activeQuestNotification.subtitle" class="notif-sub">
          {{ store.activeQuestNotification.subtitle }}
        </div>
        <div v-if="store.activeQuestNotification.detail" class="notif-detail">
          {{ store.activeQuestNotification.detail }}
        </div>
      </div>
    </transition>

    <!-- Active Quest & GPS Navigation Tracker (hidden when Educational Tour Mode is active) -->
    <aside
      v-if="!store.effectiveTourState.active"
      class="quest-tracker-card hud-panel"
      :class="{ collapsed }"
      aria-label="Active quest and GPS guidance"
      data-testid="quest-tracker-panel"
    >
      <div class="qt-header">
        <div class="qt-title-block">
          <span class="qt-kicker font-mono-tabular">
            <template v-if="store.activeQuest">
              Active Chapter · {{ store.activeQuest.completedSteps }}/{{ store.activeQuest.totalSteps }}
            </template>
            <template v-else-if="store.navigationState.hasDestination">
              Selected Waypoint
            </template>
            <template v-else>
              Free Exploration
            </template>
          </span>
          <h3 class="qt-quest-name font-display">
            {{ store.activeQuest ? store.activeQuest.spec.title : 'Pashupatinath Sanctuary' }}
          </h3>
        </div>

        <div class="qt-header-actions">
          <button
            type="button"
            class="qt-icon-btn"
            :class="{ active: store.settings.navigationGuidanceEnabled }"
            :aria-label="store.settings.navigationGuidanceEnabled ? 'Hide GPS waypoint guidance' : 'Show GPS waypoint guidance'"
            :title="store.settings.navigationGuidanceEnabled ? 'GPS Guidance On' : 'GPS Guidance Off'"
            data-testid="toggle-guidance-btn"
            @click="store.toggleNavigationGuidance()"
          >
            <v-icon
              :icon="store.settings.navigationGuidanceEnabled ? 'mdi-compass' : 'mdi-compass-off-outline'"
              size="15"
              :color="store.settings.navigationGuidanceEnabled ? '#f3d58b' : 'rgba(245, 239, 230, 0.5)'"
            />
          </button>

          <button
            type="button"
            class="qt-icon-btn"
            :aria-label="collapsed ? 'Expand quest tracker' : 'Collapse quest tracker'"
            data-testid="collapse-tracker-btn"
            @click="collapsed = !collapsed"
          >
            {{ collapsed ? '+' : '−' }}
          </button>
        </div>
      </div>

      <template v-if="!collapsed">
        <div v-if="currentObjective" class="qt-objective-box" data-testid="active-objective-box">
          <div class="qt-obj-row">
            <span class="qt-obj-title">{{ currentObjective.title }}</span>
            <span
              v-if="currentObjectiveProgress && currentObjectiveProgress.targetCount > 1"
              class="qt-obj-count font-mono-tabular"
            >
              {{ currentObjectiveProgress.currentCount }}/{{ currentObjectiveProgress.targetCount }}
            </span>
          </div>
          <p class="qt-obj-desc">{{ currentObjective.description }}</p>
          <p v-if="nextObjectivePreview" class="qt-next-hint">
            Next: {{ nextObjectivePreview.title }}
          </p>
        </div>

        <div v-else class="qt-objective-box">
          <p class="qt-obj-desc">
            All active chapter goals completed. Open Quests to track a discovery challenge or launch the Guided Temple Tour.
          </p>
        </div>

        <!-- GPS Distance & Relative Direction Readout -->
        <div
          v-if="store.navigationState.hasDestination"
          class="qt-gps-row"
          data-testid="gps-nav-readout"
        >
          <div class="gps-compass-badge" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              :style="{ transform: `rotate(${arrowRotationDeg}deg)` }"
              class="gps-arrow-svg"
            >
              <polygon points="12,3 18,19 12,15.5 6,19" fill="#f3d58b" />
            </svg>
          </div>
          <div class="gps-metrics">
            <div class="gps-dest-label">{{ store.navigationState.label }}</div>
            <div class="gps-sub font-mono-tabular" data-testid="gps-distance-text">
              {{ store.navigationState.distanceM }}m {{ store.navigationState.cardinal }}
              <span aria-hidden="true">·</span>
              {{ relativeDirectionText }}
            </div>
          </div>
        </div>

        <div class="qt-footer-actions">
          <button
            type="button"
            class="qt-action-btn"
            data-testid="tracker-open-quests-btn"
            @click="emit('open-quests')"
          >
            Quests [{{ questsKeyLabel }}]
          </button>
          <button
            type="button"
            class="qt-action-btn qt-tour-launch"
            data-testid="tracker-start-tour-btn"
            @click="store.startTour()"
          >
            Guided Tour [{{ tourKeyLabel }}]
          </button>
        </div>
      </template>
    </aside>

    <!-- Educational Guided Tour Mode Banner -->
    <section
      v-else
      class="tour-mode-panel hud-panel"
      aria-label="Educational Guided Tour"
      data-testid="educational-tour-bar"
    >
      <div class="tour-head">
        <div>
          <div class="tour-kicker-row font-mono-tabular">
            <span class="tour-step-count" data-testid="tour-stop-counter">
              Stop {{ store.effectiveCurrentTourStop.order }} / {{ store.tourStops.length }}
            </span>
            <span aria-hidden="true">·</span>
            <span v-if="store.isCoopTourOverlayActive" data-testid="coop-tour-badge">
              Group Tour · Led by {{ store.mpCoopTour?.startedByName || 'Host' }}
              ({{ store.effectiveTourState.paused ? 'Paused' : 'Live' }})
            </span>
            <span v-else>
              {{ store.effectiveTourState.paused ? 'Paused (Free Roam)' : 'Active Guided Tour' }}
            </span>
            <span v-if="store.navigationState.hasDestination" aria-hidden="true">·</span>
            <span v-if="store.navigationState.hasDestination" data-testid="tour-stop-distance">
              {{ store.navigationState.distanceM }}m {{ store.navigationState.cardinal }} ({{ relativeDirectionText }})
            </span>
          </div>

          <h2 class="tour-title font-display" data-testid="tour-stop-title">
            {{ store.effectiveCurrentTourStop.title }}
            <span v-if="store.effectiveCurrentTourStop.nepaliTitle" class="tour-nepali">
              — {{ store.effectiveCurrentTourStop.nepaliTitle }}
            </span>
          </h2>
          <p class="tour-era">{{ store.effectiveCurrentTourStop.subtitle }}</p>
        </div>

        <div class="tour-status-chip font-mono-tabular">
          {{ store.isCoopTourOverlayActive ? 'Group Route' : currentStopVisited ? 'Visited' : 'Destination' }}
        </div>
      </div>

      <div class="tour-notes-grid">
        <div class="tour-note-col">
          <span class="note-label">Architecture</span>
          <p class="note-copy">{{ store.effectiveCurrentTourStop.architecturalNote }}</p>
        </div>
        <div class="tour-note-col">
          <span class="note-label">Cultural &amp; Historical Significance</span>
          <p class="note-copy">{{ store.effectiveCurrentTourStop.historicalNote }}</p>
        </div>
      </div>

      <div
        v-if="store.settings.tourSubtitlesEnabled && !store.effectiveTourState.paused"
        class="tour-narration-box"
        data-testid="tour-narration-subtitle"
      >
        <span class="narration-tag">Guide</span>
        <span class="narration-text">{{ store.effectiveCurrentTourStop.narrationSubtitle }}</span>
      </div>

      <div class="tour-controls">
        <div
          v-if="!store.isCoopTourOverlayActive || store.isMpHost"
          class="tour-nav-group"
        >
          <button
            type="button"
            class="tour-btn"
            :disabled="store.effectiveTourState.currentStopIndex === 0"
            data-testid="tour-prev-btn"
            @click="handleTourPrev"
          >
            Previous Stop
          </button>

          <button
            type="button"
            class="tour-btn"
            data-testid="tour-pause-btn"
            @click="handleTourPauseToggle"
          >
            {{ store.effectiveTourState.paused ? 'Resume Tour' : 'Pause Tour' }}
          </button>

          <button
            type="button"
            class="tour-btn tour-btn-primary"
            :disabled="store.effectiveTourState.currentStopIndex >= store.tourStops.length - 1"
            data-testid="tour-next-btn"
            @click="handleTourNext"
          >
            Next Stop
          </button>
        </div>
        <div v-else class="tour-nav-group">
          <span class="tour-era font-mono-tabular">
            Following host tour (your personal quest progress is preserved)
          </span>
        </div>

        <div class="tour-util-group">
          <button
            type="button"
            class="tour-btn"
            data-testid="tour-visit-stop-btn"
            @click="moveToCurrentTourStop"
          >
            Go to Stop
          </button>

          <button
            type="button"
            class="tour-btn tour-btn-exit"
            data-testid="tour-exit-btn"
            @click="handleTourExit"
          >
            {{
              store.isCoopTourOverlayActive
                ? store.isMpHost
                  ? 'End Group Tour'
                  : 'Room Controls'
                : 'Free Explore'
            }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.quest-hud-layer {
  position: fixed;
  inset: 0;
  z-index: 16;
  pointer-events: none;
}

.quest-notif-toast {
  position: fixed;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  width: min(440px, calc(100vw - 32px));
  padding: 11px 14px;
  border-radius: 6px;
  border-color: rgba(212, 162, 58, 0.62);
  background: rgba(21, 18, 15, 0.94);
  pointer-events: auto;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.notif-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.notif-kind {
  font-size: 0.66rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #f3d58b;
}

.notif-top-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.notif-pts {
  font-size: 0.7rem;
  font-weight: 700;
  color: #b7db9c;
}

.notif-close {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.66);
  font-size: 1.05rem;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}

.notif-close:hover {
  color: #f5efe6;
}

.notif-title {
  margin-top: 2px;
  font-size: 1.06rem;
  font-weight: 600;
  color: #f5efe6;
  line-height: 1.2;
}

.notif-sub {
  margin-top: 2px;
  font-size: 0.76rem;
  color: rgba(243, 213, 139, 0.9);
}

.notif-detail {
  margin-top: 4px;
  font-size: 0.74rem;
  line-height: 1.38;
  color: rgba(245, 239, 230, 0.74);
}

.quest-tracker-card {
  position: fixed;
  top: 180px;
  left: 18px;
  width: min(318px, calc(100vw - 36px));
  border-radius: 6px;
  padding: 10px 12px;
  pointer-events: auto;
  color: #f5efe6;
}

.quest-tracker-card.collapsed {
  width: auto;
  min-width: 220px;
}

.qt-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.qt-title-block {
  min-width: 0;
}

.qt-kicker {
  display: block;
  font-size: 0.65rem;
  color: #d4a23a;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.qt-quest-name {
  margin: 1px 0 0;
  font-size: 1.02rem;
  font-weight: 600;
  line-height: 1.18;
  color: #f5efe6;
}

.qt-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.qt-icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  border: 1px solid rgba(245, 239, 230, 0.2);
  background: rgba(15, 12, 9, 0.55);
  color: #f5efe6;
  font-size: 0.85rem;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.qt-icon-btn.active {
  border-color: rgba(212, 162, 58, 0.52);
}

.qt-objective-box {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
}

.qt-obj-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}

.qt-obj-title {
  font-size: 0.82rem;
  font-weight: 600;
  color: #f3d58b;
}

.qt-obj-count {
  font-size: 0.72rem;
  color: #d4a23a;
}

.qt-obj-desc {
  margin: 3px 0 0;
  font-size: 0.74rem;
  line-height: 1.38;
  color: rgba(245, 239, 230, 0.82);
}

.qt-next-hint {
  margin: 4px 0 0;
  font-size: 0.69rem;
  color: rgba(245, 239, 230, 0.56);
}

.qt-gps-row {
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  background: rgba(15, 12, 9, 0.58);
  border: 1px solid rgba(212, 162, 58, 0.24);
  display: flex;
  align-items: center;
  gap: 9px;
}

.gps-compass-badge {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid rgba(212, 162, 58, 0.45);
  background: rgba(212, 162, 58, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gps-arrow-svg {
  transition: transform 90ms linear;
}

.gps-metrics {
  min-width: 0;
  flex: 1;
}

.gps-dest-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: #f5efe6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gps-sub {
  font-size: 0.68rem;
  color: #f3d58b;
  display: flex;
  gap: 5px;
  align-items: center;
}

.qt-footer-actions {
  margin-top: 8px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.qt-action-btn {
  border: 1px solid rgba(245, 239, 230, 0.22);
  background: rgba(15, 12, 9, 0.55);
  color: #f5efe6;
  border-radius: 4px;
  padding: 5px 8px;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}

.qt-action-btn:hover {
  border-color: rgba(212, 162, 58, 0.62);
  color: #f3d58b;
}

.qt-tour-launch {
  border-color: rgba(212, 162, 58, 0.45);
  background: rgba(212, 162, 58, 0.14);
  color: #f3d58b;
}

.tour-mode-panel {
  position: fixed;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  width: min(760px, calc(100vw - 36px));
  border-radius: 8px;
  padding: 14px 18px;
  background: rgba(21, 18, 15, 0.94);
  border-color: rgba(212, 162, 58, 0.48);
  pointer-events: auto;
  color: #f5efe6;
}

.tour-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.tour-kicker-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.71rem;
  color: #d4a23a;
}

.tour-title {
  margin: 3px 0 0;
  font-size: 1.32rem;
  font-weight: 600;
  line-height: 1.18;
  color: #f5efe6;
}

.tour-nepali {
  font-size: 0.95rem;
  font-weight: 500;
  color: #f3d58b;
}

.tour-era {
  margin: 2px 0 0;
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.68);
}

.tour-status-chip {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid rgba(212, 162, 58, 0.42);
  color: #f3d58b;
  white-space: nowrap;
}

.tour-notes-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
}

.note-label {
  display: block;
  font-size: 0.66rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #d4a23a;
  margin-bottom: 2px;
}

.note-copy {
  margin: 0;
  font-size: 0.76rem;
  line-height: 1.42;
  color: rgba(245, 239, 230, 0.86);
}

.tour-narration-box {
  margin-top: 9px;
  padding: 7px 10px;
  border-radius: 5px;
  background: rgba(212, 162, 58, 0.1);
  border-left: 2px solid #d4a23a;
  font-size: 0.76rem;
  line-height: 1.4;
  color: #f5efe6;
}

.narration-tag {
  font-weight: 700;
  color: #f3d58b;
  margin-right: 6px;
}

.tour-controls {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.tour-nav-group,
.tour-util-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tour-btn {
  border: 1px solid rgba(245, 239, 230, 0.24);
  background: rgba(15, 12, 9, 0.65);
  color: #f5efe6;
  border-radius: 4px;
  padding: 6px 11px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.tour-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.tour-btn:not(:disabled):hover {
  border-color: rgba(212, 162, 58, 0.65);
  color: #f3d58b;
}

.tour-btn-primary {
  border-color: rgba(212, 162, 58, 0.62);
  background: rgba(212, 162, 58, 0.22);
  color: #f3d58b;
}

.tour-btn-exit {
  border-color: rgba(183, 219, 156, 0.42);
  color: #d7ecc6;
}

.notif-fade-enter-active,
.notif-fade-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}

.notif-fade-enter-from,
.notif-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}

@media (max-width: 1120px) {
  .tour-mode-panel {
    width: min(640px, calc(100vw - 32px));
  }
}

@media (max-width: 720px) {
  .quest-notif-toast {
    top: 144px;
    padding: 9px 12px;
  }
  .quest-tracker-card {
    top: auto;
    bottom: 226px;
    left: 12px;
    width: min(260px, calc(100vw - 24px));
    padding: 8px 10px;
  }
  .qt-obj-desc,
  .qt-next-hint {
    display: none;
  }
  .tour-mode-panel {
    bottom: 12px;
    width: calc(100vw - 24px);
    padding: 10px 12px;
  }
  .tour-notes-grid {
    grid-template-columns: 1fr;
    gap: 6px;
  }
}
</style>
