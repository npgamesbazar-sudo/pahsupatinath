<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue';
import CinematicReplayPanel from './components/CinematicReplayPanel.vue';
import ExplorationJournal from './components/ExplorationJournal.vue';
import ExplorerHud from './components/ExplorerHud.vue';
import InteractionPrompt from './components/InteractionPrompt.vue';
import LoadingOverlay from './components/LoadingOverlay.vue';
import MobileTouchControls from './components/MobileTouchControls.vue';
import MultiplayerDrawer from './components/MultiplayerDrawer.vue';
import MultiplayerHudBar from './components/MultiplayerHudBar.vue';
import NpcDialogueOverlay from './components/NpcDialogueOverlay.vue';
import PauseMenu from './components/PauseMenu.vue';
import PhotoGalleryModal from './components/PhotoGalleryModal.vue';
import PhotographyOverlay from './components/PhotographyOverlay.vue';
import QuestJournalModal from './components/QuestJournalModal.vue';
import QuestTrackerHud from './components/QuestTrackerHud.vue';
import SettingsDialog from './components/SettingsDialog.vue';
import TitleOverlay from './components/TitleOverlay.vue';
import { burnGuidesIntoDataUrl } from './camera/PhotoGalleryStorage';
import type { ReplayCameraAngle } from './camera/CameraSettingsTypes';
import { useExplorerStore } from './stores/explorerStore';
import { PashupatiEngine } from './three/PashupatiEngine';
import type { CameraMode, GeoLandmark, HistoricalLayerMode } from './types/explorer';
import { SPAWN_POINT } from './world/terrainMath';

const store = useExplorerStore();
const canvasContainer = ref<HTMLElement | null>(null);
const appRoot = ref<HTMLElement | null>(null);
let engine: PashupatiEngine | null = null;
let subtitleTimer: number | null = null;

function clearSubtitleTimer() {
  if (subtitleTimer !== null) {
    window.clearTimeout(subtitleTimer);
    subtitleTimer = null;
  }
}

function handleStartExploring() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  store.journalOpen = false;
  store.questJournalOpen = false;
  (document.activeElement as HTMLElement | null)?.blur?.();
  engine?.startExploring(true);
}

function handleOpenPause() {
  store.journalOpen = false;
  store.questJournalOpen = false;
  store.activeHeritageCard = null;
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
  store.journalOpen = false;
  store.questJournalOpen = false;
  store.activeHeritageCard = null;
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
  store.journalOpen = false;
  store.questJournalOpen = false;
  store.activeHeritageCard = null;
  engine?.teleportTo(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
  engine?.startExploring(false);
}

function handleReturnToTitle() {
  store.pauseMenuOpen = false;
  store.settingsOpen = false;
  store.journalOpen = false;
  store.questJournalOpen = false;
  store.activeHeritageCard = null;
  engine?.returnToTitle();
}

function handleSettingsChanged() {
  engine?.applySettings(store.settings);
  engine?.setOpticalSettings(store.opticalSettings);
}

function handleOpticalChanged() {
  engine?.setOpticalSettings(store.opticalSettings);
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

function handleSetCameraMode(mode: CameraMode) {
  engine?.setCameraMode(mode);
}

function handleSetHistoricalLayer(mode: HistoricalLayerMode) {
  store.setHistoricalLayerMode(mode);
  engine?.setHistoricalLayerMode(mode);
}

function handleEnterPhotoMode() {
  store.journalOpen = false;
  store.questJournalOpen = false;
  store.cinematicPanelOpen = false;
  store.galleryOpen = false;
  store.photoToolbarHidden = false;
  engine?.enterPhotographyMode();
}

function handleExitPhotoMode() {
  store.capturedPhotoPreview = null;
  engine?.exitPhotographyMode();
}

async function handleCapturePhoto() {
  if (!engine) return;
  store.photoCaptureFlash = true;
  window.setTimeout(() => {
    store.photoCaptureFlash = false;
  }, 140);

  const raw = engine.captureScreenshot({
    hideRemotePlayers: !store.opticalSettings.includeMultiplayerInPhoto,
    resolution: store.opticalSettings.captureResolution,
  });
  if (!raw) return;

  let finalDataUrl = raw.dataUrl;
  if (store.opticalSettings.burnCompositionGuides) {
    finalDataUrl = await burnGuidesIntoDataUrl(
      raw.dataUrl,
      store.opticalSettings.compositionGuide,
      store.opticalSettings.showHorizonGuide,
      store.cameraPitchRad,
    );
  }
  store.capturedPhotoPreview = await store.createCapturedRecord({
    ...raw,
    dataUrl: finalDataUrl,
  });
}

async function handleSavePreviewPhoto() {
  if (!store.capturedPhotoPreview) return;
  await store.savePhotoRecordToGallery(toRaw(store.capturedPhotoPreview));
}

function handleDownloadPreviewPhoto() {
  if (!store.capturedPhotoPreview) return;
  store.downloadCapturedPhoto(store.capturedPhotoPreview);
}

function handleStartCinematicPreset(presetId: string) {
  store.journalOpen = false;
  store.questJournalOpen = false;
  engine?.startCinematicPreset(presetId);
}

function handleStartCinematicPath(pathId: string, durationSec: number) {
  store.journalOpen = false;
  store.questJournalOpen = false;
  engine?.startCinematicPath(pathId, durationSec);
}

function handleStartReplay() {
  store.journalOpen = false;
  store.questJournalOpen = false;
  engine?.startReplay();
}

function handleAngleReplay(angle: ReplayCameraAngle) {
  engine?.setReplayAngle(angle);
}

function handleToggleJournal() {
  if (store.phase !== 'playing' || store.settingsOpen || store.pauseMenuOpen) return;
  const next = !store.journalOpen;
  store.journalOpen = next;
  if (next) {
    store.questJournalOpen = false;
    store.activeHeritageCard = null;
    store.activeNpcDialogue = null;
    engine?.exitPointerLock();
  }
}

function handleCloseJournal() {
  store.journalOpen = false;
}

function handleToggleQuestJournal() {
  if (store.phase !== 'playing' || store.settingsOpen || store.pauseMenuOpen) return;
  const next = !store.questJournalOpen;
  store.questJournalOpen = next;
  if (next) {
    store.journalOpen = false;
    store.activeHeritageCard = null;
    store.activeNpcDialogue = null;
    engine?.exitPointerLock();
  }
}

function handleCloseQuestJournal() {
  store.questJournalOpen = false;
}

function handleToggleTourMode() {
  if (store.phase !== 'playing' || store.settingsOpen || store.pauseMenuOpen) return;
  if (store.isCoopTourOverlayActive) {
    if (store.isMpHost) {
      void store.controlCoopTour('stop');
    } else {
      store.openMultiplayerDrawer('room');
    }
    return;
  }
  if (store.tourState.active) {
    store.exitTour();
  } else {
    store.questJournalOpen = false;
    store.journalOpen = false;
    store.startTour(store.tourState.currentStopIndex);
  }
}

function handleTeleport(landmark: GeoLandmark) {
  store.selectLandmark(landmark);
  store.clearNpcInteraction();
  store.journalOpen = false;
  store.questJournalOpen = false;
  engine?.teleportTo(landmark.spawnX, landmark.spawnZ, landmark.spawnYaw);
}

function handleInteract() {
  if (store.journalOpen || store.questJournalOpen) return;
  if (store.activeHeritageCard) {
    store.activeHeritageCard = null;
  } else if (store.activeInfoBoard) {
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

function handleCloseHeritageCard() {
  store.activeHeritageCard = null;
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

function onGlobalKeyDownCapture(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (store.phase !== 'playing') return;

  if (
    e.code === 'KeyB' &&
    !e.repeat &&
    store.mpVoiceStatus.joined &&
    store.mpVoiceStatus.pushToTalk
  ) {
    store.setVoicePttHeld(true);
  }

  if (e.code === 'Escape') {
    if (store.capturedPhotoPreview) {
      e.preventDefault();
      e.stopPropagation();
      store.capturedPhotoPreview = null;
      return;
    }
    if (store.galleryOpen) {
      e.preventDefault();
      e.stopPropagation();
      store.galleryOpen = false;
      return;
    }
    if (store.cinematicPanelOpen) {
      e.preventDefault();
      e.stopPropagation();
      store.cinematicPanelOpen = false;
      return;
    }
    if (store.mpDrawerOpen) {
      e.preventDefault();
      e.stopPropagation();
      store.mpDrawerOpen = false;
      return;
    }
    if (store.questJournalOpen) {
      e.preventDefault();
      e.stopPropagation();
      store.questJournalOpen = false;
      return;
    }
    if (store.journalOpen) {
      e.preventDefault();
      e.stopPropagation();
      store.journalOpen = false;
      return;
    }
    if (store.activeHeritageCard) {
      e.preventDefault();
      e.stopPropagation();
      store.activeHeritageCard = null;
      return;
    }
  }

  if (
    !e.repeat &&
    store.journalOpen &&
    e.code === store.settings.keyBindings.openJournal
  ) {
    e.preventDefault();
    e.stopPropagation();
    store.journalOpen = false;
    return;
  }

  if (
    !e.repeat &&
    store.questJournalOpen &&
    e.code === store.settings.keyBindings.toggleQuests
  ) {
    e.preventDefault();
    e.stopPropagation();
    store.questJournalOpen = false;
  }
}

function onGlobalKeyUpCapture(e: KeyboardEvent) {
  if (e.code === 'KeyB' && store.mpVoiceStatus.pttHeld) {
    store.setVoicePttHeld(false);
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
  window.addEventListener('keydown', onGlobalKeyDownCapture, true);
  window.addEventListener('keyup', onGlobalKeyUpCapture, true);

  store.connectMultiplayer();

  if (!canvasContainer.value) return;

  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';

  engine = new PashupatiEngine(canvasContainer.value, {
    onLoadProgress: (pct, status) => {
      store.setLoading(pct, status);
    },
    onReady: () => {
      store.isSoftwareWebGL = engine?.isSoftwareWebGL() ?? false;
      engine?.applySettings(store.settings);
      engine?.setOpticalSettings(store.opticalSettings);
      engine?.updateNavigationMarker(store.navigationState);
      if (engine) {
        store.setEngineMultiplayerBridge({
          remotePlayerManager: engine.getRemotePlayerManager(),
          triggerRemoteBell: (bellId, actorName) =>
            engine?.triggerRemoteBell(bellId, actorName) ?? false,
          getTransform: () => engine!.getCurrentTransformPayload(),
        });
      }
    },
    onPhaseChange: (phase) => {
      store.setPhase(phase);
      if (phase === 'paused') {
        store.clearNpcInteraction();
        store.journalOpen = false;
        store.questJournalOpen = false;
        store.boundaryNotice = null;
        if (!store.settingsOpen) {
          store.pauseMenuOpen = true;
        }
      } else if (phase === 'playing') {
        store.pauseMenuOpen = false;
        store.settingsOpen = false;
        engine?.updateNavigationMarker(store.navigationState);
      } else if (phase === 'title') {
        store.clearNpcInteraction();
        store.journalOpen = false;
        store.questJournalOpen = false;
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
      if (board) {
        store.notifyQuestCardRead(board.id);
      }
    },
    onHeritageCard: (card) => {
      store.activeHeritageCard = card;
      if (card) {
        store.notifyQuestCardRead(card.id);
        store.activeNpcDialogue = null;
        engine?.exitPointerLock();
      }
    },
    onInteractionSubtitle: (subtitle) => {
      clearSubtitleTimer();
      store.setSubtitle(subtitle);
      if (subtitle) {
        const delay = Math.max(400, subtitle.expiresAtMs - Date.now());
        subtitleTimer = window.setTimeout(() => {
          store.setSubtitle(null);
          subtitleTimer = null;
        }, delay);
      }
    },
    onJournalDiscovery: (discovery) => {
      return store.recordJournalDiscovery(discovery);
    },
    onInteractExecuted: (interactableId) => {
      store.notifyQuestInteraction(interactableId);
    },
    onBellTriggered: (bellId) => {
      store.onLocalBellTriggered(bellId);
    },
    onPlayerTransform: (transform, force) => {
      store.onLocalPlayerTransform(transform, force);
    },
    onPeerDistances: (distances) => {
      store.onLocalPeerDistances(distances);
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
    onOpticalSettingsChange: (optical) => {
      store.updateOpticalSettings(optical);
    },
    onCinematicStateChange: (snap) => {
      store.updateCinematicState(snap);
    },
    onReplayStateChange: (snap) => {
      store.updateReplayState(snap);
    },
    onPhotoCaptureRequested: () => {
      void handleCapturePhoto();
    },
    onPhotoToggleToolbarRequested: () => {
      store.photoToolbarHidden = !store.photoToolbarHidden;
    },
    onPhotoCycleGuideRequested: () => {
      store.cycleCompositionGuide();
      handleOpticalChanged();
    },
    onCameraTelemetry: (pitchRad, yawRad, fov) => {
      store.updateCameraTelemetry(pitchRad, yawRad, fov);
    },
    onInteractKey: () => {
      handleInteract();
    },
    onOpenJournalKey: () => {
      handleToggleJournal();
    },
    onToggleQuestsKey: () => {
      handleToggleQuestJournal();
    },
    onToggleTourModeKey: () => {
      handleToggleTourMode();
    },
  });

  await engine.init(autostart);
});

watch(
  () => store.navigationState,
  (nextNav) => {
    engine?.updateNavigationMarker(nextNav);
  },
);

watch(
  () => store.activeQuestNotification?.id ?? '',
  (nextId) => {
    if (nextId && store.phase === 'playing') {
      engine?.playDiscoveryChime();
    }
  },
);

watch(
  () => store.mpDrawerOpen,
  (open) => {
    if (open) {
      engine?.exitPointerLock();
    }
  },
);

onBeforeUnmount(() => {
  clearSubtitleTimer();
  store.disposeMultiplayer();
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  window.removeEventListener('keydown', onGlobalKeyDownCapture, true);
  window.removeEventListener('keyup', onGlobalKeyUpCapture, true);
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
        v-if="(store.phase === 'playing' || store.phase === 'paused') && !store.hideExplorerHudForCamera"
        @open-pause="handleOpenPause"
        @open-settings="handleOpenSettings"
        @open-journal="handleToggleJournal"
        @open-quests="handleToggleQuestJournal"
        @toggle-tour="handleToggleTourMode"
        @toggle-fullscreen="handleToggleFullscreen"
        @toggle-camera="handleToggleCamera"
        @open-photo="handleEnterPhotoMode"
        @open-gallery="store.galleryOpen = true"
        @open-cinematic="store.cinematicPanelOpen = true"
        @toggle-audio="handleToggleAudio"
        @request-look="handleRequestLook"
        @teleport="handleTeleport"
        @set-historical-layer="handleSetHistoricalLayer"
      />

      <QuestTrackerHud
        v-if="store.phase === 'playing' && !store.hideExplorerHudForCamera"
        @open-quests="handleToggleQuestJournal"
        @teleport="handleTeleport"
      />

      <MultiplayerHudBar
        v-if="(store.phase === 'playing' || store.phase === 'paused') && !store.hideExplorerHudForCamera"
      />

      <MobileTouchControls
        v-if="store.phase === 'playing' && store.settings.touchControlsEnabled && !store.isCinematicPathFullscreen && !store.replayState.active"
        @move="handleTouchMove"
        @look="handleTouchLook"
        @action="handleTouchAction"
      />

      <PhotographyOverlay
        v-if="store.phase === 'playing'"
        @capture="handleCapturePhoto"
        @exit-photo="handleExitPhotoMode"
        @optical-changed="handleOpticalChanged"
        @quality-changed="handleSettingsChanged"
        @save-preview="handleSavePreviewPhoto"
        @download-preview="handleDownloadPreviewPhoto"
        @discard-preview="store.capturedPhotoPreview = null"
        @open-gallery="store.galleryOpen = true"
      />

      <PhotoGalleryModal @enter-photo-mode="handleEnterPhotoMode" />

      <CinematicReplayPanel
        @set-camera-mode="handleSetCameraMode"
        @start-preset="handleStartCinematicPreset"
        @start-path="handleStartCinematicPath"
        @pause-path="engine?.setCinematicPaused($event)"
        @replay-path="engine?.replayCinematicPath()"
        @duration-path="engine?.setCinematicDuration($event)"
        @exit-cinematic="engine?.exitCinematic()"
        @start-replay="handleStartReplay"
        @stop-replay="engine?.stopReplay(true)"
        @pause-replay="engine?.setReplayPaused($event)"
        @speed-replay="engine?.setReplaySpeed($event)"
        @scrub-replay="engine?.setReplayProgress($event)"
        @angle-replay="handleAngleReplay"
        @buffer-replay="engine?.setReplayBufferDuration($event)"
        @capture-frame="handleCapturePhoto"
      />

      <InteractionPrompt
        v-if="store.phase === 'playing' && !store.hideExplorerHudForCamera"
        @interact="handleInteract"
        @close-card="handleCloseHeritageCard"
      />

      <NpcDialogueOverlay
        v-if="store.phase === 'playing' && !store.hideExplorerHudForCamera"
        @interact="handleInteract"
        @close-dialogue="handleCloseDialogue"
      />

      <ExplorationJournal
        v-model="store.journalOpen"
        @close="handleCloseJournal"
      />

      <QuestJournalModal
        v-model="store.questJournalOpen"
        @close="handleCloseQuestJournal"
        @teleport="handleTeleport"
      />

      <MultiplayerDrawer />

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
