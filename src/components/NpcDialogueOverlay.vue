<script setup lang="ts">
import { computed } from 'vue';
import { formatKeyCodeLabel } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';

const emit = defineEmits<{
  (e: 'interact'): void;
  (e: 'close-dialogue'): void;
  (e: 'close-board'): void;
}>();

const store = useExplorerStore();

const interactKeyLabel = computed(() =>
  formatKeyCodeLabel(store.settings.keyBindings.interact),
);
</script>

<template>
  <div>
    <!-- Respectful Heritage / River Boundary Notice -->
    <div
      v-if="store.boundaryNotice"
      class="boundary-notice hud-panel"
      role="status"
      aria-live="polite"
      data-testid="boundary-notice"
    >
      {{ store.boundaryNotice.message }}
    </div>

    <div class="npc-overlay-root">
      <!-- Heritage Information Board Card -->
      <section
        v-if="store.activeInfoBoard"
        class="dialogue-card hud-panel"
        role="dialog"
        aria-label="Heritage Plaque"
        data-testid="info-board-card"
      >
        <div class="dialogue-head">
          <div>
            <h3 class="dialogue-name font-display">{{ store.activeInfoBoard.title }}</h3>
            <p class="dialogue-meta">
              <span class="meta-role">{{ store.activeInfoBoard.subtitle }}</span>
            </p>
          </div>
          <button
            type="button"
            class="dialogue-close-btn"
            aria-label="Close heritage plaque"
            data-testid="close-board-btn"
            @click="emit('close-board')"
          >
            Close
          </button>
        </div>
        <p class="dialogue-greeting">{{ store.activeInfoBoard.elevationNote }}</p>
        <p class="dialogue-body">{{ store.activeInfoBoard.body }}</p>
        <p class="board-note">{{ store.activeInfoBoard.heritageNote }}</p>
      </section>

      <!-- Active NPC conversation card -->
      <section
        v-else-if="store.activeNpcDialogue"
        class="dialogue-card hud-panel"
        role="dialog"
        aria-label="Conversation"
        data-testid="npc-dialogue-card"
      >
        <div class="dialogue-head">
          <div>
            <h3 class="dialogue-name font-display">{{ store.activeNpcDialogue.speakerName }}</h3>
            <p class="dialogue-meta">
              <span class="meta-role">{{ store.activeNpcDialogue.roleLabel }}</span>
              <template v-if="store.activeNpcDialogue.locationNote">
                <span aria-hidden="true"> · </span>
                <span>{{ store.activeNpcDialogue.locationNote }}</span>
              </template>
            </p>
          </div>
          <button
            type="button"
            class="dialogue-close-btn"
            aria-label="Close conversation"
            data-testid="close-dialogue-btn"
            @click="emit('close-dialogue')"
          >
            Close
          </button>
        </div>

        <p class="dialogue-greeting">{{ store.activeNpcDialogue.greeting }}</p>
        <p class="dialogue-body">{{ store.activeNpcDialogue.message }}</p>
      </section>

      <!-- Seated prompt -->
      <button
        v-else-if="store.player.isSitting"
        type="button"
        class="prompt-btn hud-panel"
        data-testid="stand-up-prompt"
        @click="emit('interact')"
      >
        <span class="prompt-key font-mono-tabular">{{ interactKeyLabel }}</span>
        <span class="prompt-label">Stand Up from Bench</span>
      </button>

      <!-- World Interactable Prompt (Gates / Info Boards / Benches) -->
      <button
        v-else-if="store.activeWorldPrompt"
        type="button"
        class="prompt-btn hud-panel"
        :data-testid="`world-prompt-${store.activeWorldPrompt.kind}`"
        @click="emit('interact')"
      >
        <span class="prompt-key font-mono-tabular">{{ interactKeyLabel }}</span>
        <span class="prompt-label">
          {{ store.activeWorldPrompt.actionLabel }} · {{ store.activeWorldPrompt.title }}
        </span>
      </button>

      <!-- Proximity prompt when near an NPC -->
      <button
        v-else-if="store.activeNpcPrompt"
        type="button"
        class="prompt-btn hud-panel"
        data-testid="npc-interact-prompt"
        @click="emit('interact')"
      >
        <span class="prompt-key font-mono-tabular">{{ interactKeyLabel }}</span>
        <span class="prompt-label">
          Greet {{ store.activeNpcPrompt.speakerName }} · {{ store.activeNpcPrompt.roleLabel }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.boundary-notice {
  position: fixed;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 18;
  padding: 8px 16px;
  border-radius: 6px;
  border: 1px solid rgba(212, 162, 58, 0.48);
  color: #f3d58b;
  font-size: 0.82rem;
  font-weight: 500;
  pointer-events: none;
  max-width: min(460px, calc(100vw - 36px));
  text-align: center;
}

.npc-overlay-root {
  position: fixed;
  left: 50%;
  bottom: 68px;
  transform: translateX(-50%);
  z-index: 18;
  pointer-events: none;
  max-width: min(500px, calc(100vw - 36px));
}

.prompt-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 15px;
  border-radius: 6px;
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f5efe6;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.prompt-btn:hover {
  border-color: rgba(212, 162, 58, 0.85);
}

.prompt-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  padding: 0 5px;
  height: 22px;
  border-radius: 4px;
  background: rgba(212, 162, 58, 0.24);
  border: 1px solid rgba(212, 162, 58, 0.65);
  color: #f3d58b;
  font-size: 0.78rem;
  font-weight: 700;
}

.prompt-label {
  font-size: 0.84rem;
  font-weight: 500;
  white-space: nowrap;
}

.dialogue-card {
  pointer-events: auto;
  width: min(480px, calc(100vw - 36px));
  padding: 15px 18px 16px;
  border-radius: 8px;
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f5efe6;
}

.dialogue-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.dialogue-name {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.15;
  color: #f5efe6;
}

.dialogue-meta {
  margin: 3px 0 0;
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.68);
}

.meta-role {
  color: #d4a23a;
  font-weight: 600;
}

.dialogue-close-btn {
  border: 1px solid rgba(245, 239, 230, 0.2);
  border-radius: 4px;
  background: rgba(245, 239, 230, 0.06);
  color: rgba(245, 239, 230, 0.88);
  font-size: 0.74rem;
  font-weight: 600;
  padding: 4px 10px;
  cursor: pointer;
}

.dialogue-close-btn:hover {
  background: rgba(212, 162, 58, 0.2);
  border-color: rgba(212, 162, 58, 0.65);
}

.dialogue-greeting {
  margin: 10px 0 4px;
  font-size: 0.86rem;
  font-weight: 600;
  color: #f3d58b;
}

.dialogue-body {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.48;
  color: rgba(245, 239, 230, 0.92);
}

.board-note {
  margin: 8px 0 0;
  padding-top: 8px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  font-size: 0.78rem;
  color: rgba(245, 239, 230, 0.68);
}

@media (max-width: 720px) {
  .npc-overlay-root {
    bottom: 148px;
  }
  .prompt-label {
    white-space: normal;
  }
}
</style>
