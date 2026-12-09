<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import ExplorerHud from './components/ExplorerHud.vue';
import LoadingOverlay from './components/LoadingOverlay.vue';
import MobileTouchControls from './components/MobileTouchControls.vue';
import NpcDialogueOverlay from './components/NpcDialogueOverlay.vue';
import PauseMenu from './components/PauseMenu.vue';
import SettingsDialog from './components/SettingsDialog.vue';
import TitleOverlay from './components/TitleOverlay.vue';
import { useExplorerStore } from './stores/explorerStore';
import { PashupatiEngine } from './three/PashupatiEngine';
import type { GeoLandmark } from './types/explorer';
import { SPAWN_POINT } from './world/terrainMath';

const store = useExplorerStore();
const canvasContainer = ref<HTMLElement | null>(null);
const appRoot = ref<HTMLElement | null>(null);
let engine: PashupatiEngine | null = null;

function handleStartExploring() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  (document.activeElement as HTMLElement | null)?.blur?.();
  engine?.startExploring(true);
}

function handleOpenPause() {
  if (store.phase === 'playing') {
    engine?.pauseExploring();
  }
  store.settingsOpen = false;
  store.pauseMenuOpen = true;
}

function handleResumeFromPause() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  (document.activeElement as HTMLElement | null)?.blur?.();
  engine?.startExploring(false);
}

function handleOpenSettingsFromPause() {
  store.pauseMenuOpen = false;
  store.settingsOpen = true;
}

function handleOpenSettings() {
  if (store.phase === 'playing') {
    engine?.pauseExploring();
  }
  store.pauseMenuOpen = false;
  store.settingsOpen = true;
}

function handleResumeFromSettings() {
  store.settingsOpen = false;
  if (store.phase === 'paused') {
    store.pauseMenuOpen = false;
    engine?.startExploring(false);
  }
}

function handleRestartAtCourtyard() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  engine?.teleportTo(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
  engine?.startExploring(false);
}

function handleReturnToTitle() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  engine?.returnToTitle();
}

function handleSettingsChanged() {
  engine?.applySettings(store.settings);
}

function handleToggleAudio() {
  const wasUnlocked = store.audioTelemetry.unlocked;
  if (!wasUnlocked) {
    engine?.unlockAndEnableAudio();
    if (store.settings.audio.audioMuted) {
      store.updateAudioSettings({ audioMuted: false });
      engine?.applySettings(store.settings);
    }
    return;
  }
  store.updateAudioSettings({ audioMuted: !store.settings.audio.audioMuted });
  engine?.applySettings(store.settings);
}

function handleToggleCamera() {
  engine?.toggleCameraMode();
}

function handleTeleport(landmark: GeoLandmark) {
  store.selectLandmark(landmark);
  store.clearNpcInteraction();
  engine?.teleportTo(landmark.spawnX, landmark.spawnZ, landmark.spawnYaw);
}

function handleInteract() {
  if (store.activeInfoBoard) {
    store.activeInfoBoard = null;
  } else if (store.activeNpcDialogue) {
    store.activeNpcDialogue = null;
  } else {
    engine?.interactNearestWorldOrNpc();
  }
}

function handleCloseDialogue() {
  store.activeNpcDialogue = null;
}

function handleCloseBoard() {
  store.activeInfoBoard = null;
}

function handleRequestLook() {
  engine?.requestPointerLock();
}

function handleTouchMove(moveX: number, moveZ: number) {
  engine?.setTouchMove(moveX, moveZ);
}

function handleTouchLook(deltaYaw: number, deltaPitch: number) {
  engine?.addTouchLook(deltaYaw, deltaPitch);
}

function handleTouchAction(action: 'jump' | 'crouch' | 'switchCamera' | 'interact') {
  if (action === 'interact') {
    handleInteract();
  } else {
    engine?.triggerTouchAction(action);
  }
}

async function handleToggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await (appRoot.value ?? document.documentElement).requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  } catch {
    // Fullscreen can be blocked in sandboxed iframes
  }
}

function onFullscreenChange() {
  store.isFullscreen = Boolean(document.fullscreenElement);
}

onMounted(async () => {
  document.body.dataset.state = 'loading';
  document.addEventListener('fullscreenchange', onFullscreenChange);

  if (!canvasContainer.value) return;

  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';

  engine = new PashupatiEngine(canvasContainer.value, {
    onLoadProgress: (pct, status) => {
      store.setLoading(pct, status);
    },
    onReady: () => {
      engine?.applySettings(store.settings);
    },
    onPhaseChange: (phase) => {
      store.setPhase(phase);
      if (phase === 'paused') {
        store.clearNpcInteraction();
        store.boundaryNotice = null;
        if (!store.settingsOpen) {
          store.pauseMenuOpen = true;
        }
      } else if (phase === 'playing') {
        store.pauseMenuOpen = false;
        store.settingsOpen = false;
      } else if (phase === 'title') {
        store.clearNpcInteraction();
        store.boundaryNotice = null;
        store.pauseMenuOpen = false;
      }
    },
    onPointerLockChange: (locked) => {
      store.pointerLocked = locked;
    },
    onTelemetry: (player, zone) => {
      store.updateTelemetry(player, zone);
    },
    onEnvironmentTelemetry: (env) => {
      store.updateEnvironment(env);
    },
    onAudioTelemetry: (audio) => {
      store.updateAudioTelemetry(audio);
    },
    onNpcPrompt: (prompt) => {
      store.activeNpcPrompt = prompt;
      if (!prompt) {
        store.activeNpcDialogue = null;
      }
    },
    onNpcDialogue: (line) => {
      store.activeNpcDialogue = line;
    },
    onWorldPrompt: (prompt) => {
      store.activeWorldPrompt = prompt;
      if (!prompt) {
        store.activeInfoBoard = null;
      }
    },
    onInfoBoard: (board) => {
      store.activeInfoBoard = board;
    },
    onBoundaryNotice: (notice) => {
      store.boundaryNotice = notice;
    },
    onCameraModeChange: (mode) => {
      store.settings.cameraMode = mode;
    },
    onThirdPersonDistanceChange: (dist) => {
      store.settings.thirdPersonDistance = dist;
    },
    onInteractKey: () => {
      handleInteract();
    },
  });

  await engine.init(autostart);
});

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  engine?.dispose();
  engine = null;
});
</script>

<template>
  <v-app>
    <div ref="appRoot" class="viewport-shell">
      <!-- Dedicated isolated Three.js WebGL container -->
      <div ref="canvasContainer" class="webgl-mount" />

      <LoadingOverlay v-if="store.phase === 'loading'" />

      <TitleOverlay
        v-else-if="store.phase === 'title'"
        @start="handleStartExploring"
        @open-settings="handleOpenSettings"
      />

      <ExplorerHud
        v-if="store.phase === 'playing' || store.phase === 'paused'"
        @open-pause="handleOpenPause"
        @open-settings="handleOpenSettings"
        @toggle-fullscreen="handleToggleFullscreen"
        @toggle-camera="handleToggleCamera"
        @toggle-audio="handleToggleAudio"
        @request-look="handleRequestLook"
        @teleport="handleTeleport"
      />

      <MobileTouchControls
        v-if="store.phase === 'playing' && store.settings.touchControlsEnabled"
        @move="handleTouchMove"
        @look="handleTouchLook"
        @action="handleTouchAction"
      />

      <NpcDialogueOverlay
        v-if="store.phase === 'playing'"
        @interact="handleInteract"
        @close-dialogue="handleCloseDialogue"
        @close-board="handleCloseBoard"
      />

      <PauseMenu
        v-model="store.pauseMenuOpen"
        @resume="handleResumeFromPause"
        @open-settings="handleOpenSettingsFromPause"
        @restart="handleRestartAtCourtyard"
        @return-title="handleReturnToTitle"
      />

      <SettingsDialog
        v-model="store.settingsOpen"
        @resume="handleResumeFromSettings"
        @return-title="handleReturnToTitle"
        @settings-changed="handleSettingsChanged"
      />
    </div>
  </v-app>
</template>

<style scoped>
.viewport-shell {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #15120f;
}

.webgl-mount {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
