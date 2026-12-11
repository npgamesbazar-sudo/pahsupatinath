<script setup lang="ts">
import { computed } from 'vue';
import { useExplorerStore } from '../stores/explorerStore';

const store = useExplorerStore();

const statusTone = computed(() => {
  switch (store.mpStatus) {
    case 'connected':
      return 'tone-online';
    case 'connecting':
    case 'reconnecting':
      return 'tone-warn';
    default:
      return 'tone-offline';
  }
});

const statusLabel = computed(() => {
  switch (store.mpStatus) {
    case 'connected':
      return store.mpLatencyMs !== null ? `${store.mpLatencyMs}ms` : 'Online';
    case 'connecting':
      return 'Connecting…';
    case 'reconnecting':
      return 'Reconnecting…';
    case 'offline':
      return 'Offline';
    default:
      return 'Solo';
  }
});

const roomLabel = computed(() => {
  if (!store.mpRoom) return 'Multiplayer';
  return `${store.mpRoom.name} (${store.mpParticipants.length}/${store.mpRoom.maxCapacity})`;
});

const voiceBtnTitle = computed(() => {
  if (!store.mpRoom?.voiceEnabled) return 'Voice disabled in room';
  if (!store.mpVoiceStatus.joined) return 'Join proximity voice chat';
  if (store.mpVoiceStatus.pushToTalk) {
    return store.mpVoiceStatus.pttHeld ? 'Push-to-Talk active [B]' : 'Hold [B] to speak';
  }
  return store.mpVoiceStatus.muted ? 'Unmute microphone' : 'Mute microphone';
});

function handleQuickVoiceClick() {
  if (!store.mpRoom?.voiceEnabled) return;
  if (!store.mpVoiceStatus.joined) {
    void store.joinVoiceChat();
  } else {
    store.toggleVoiceMute();
  }
}
</script>

<template>
  <div class="mp-hud-root" data-testid="mp-hud-bar">
    <div class="mp-bar hud-panel">
      <button
        type="button"
        class="mp-pill-btn"
        data-testid="mp-open-btn"
        :title="store.mpOfflineReason || 'Open Multiplayer Rooms & Identity'"
        @click="store.openMultiplayerDrawer(store.mpRoom ? 'room' : 'lobby')"
      >
        <span class="mp-status-dot" :class="statusTone" aria-hidden="true" />
        <v-icon icon="mdi-account-group-outline" size="15" color="#f3d58b" />
        <span class="mp-room-text">{{ roomLabel }}</span>
        <span
          v-if="store.mpRoom?.visibility === 'private' && store.mpRoom.code"
          class="mp-code-tag font-mono-tabular"
          data-testid="mp-hud-room-code"
        >
          {{ store.mpRoom.code }}
        </span>
        <span class="mp-latency font-mono-tabular" data-testid="mp-status-label">
          {{ statusLabel }}
        </span>
      </button>

      <template v-if="store.mpRoom">
        <button
          type="button"
          class="mp-icon-btn"
          data-testid="mp-chat-btn"
          title="Open Room Chat"
          aria-label="Open Room Chat"
          @click="store.openMultiplayerDrawer('chat')"
        >
          <v-icon icon="mdi-message-text-outline" size="15" color="#f5efe6" />
          <span
            v-if="store.mpUnreadChatCount > 0"
            class="mp-unread-badge font-mono-tabular"
            data-testid="mp-unread-badge"
          >
            {{ store.mpUnreadChatCount }}
          </span>
        </button>

        <button
          v-if="store.mpRoom.voiceEnabled"
          type="button"
          class="mp-icon-btn"
          :class="{
            active: store.mpVoiceStatus.joined && !store.mpVoiceStatus.muted,
            speaking: store.mpVoiceStatus.speaking || store.mpVoiceStatus.pttHeld,
          }"
          data-testid="mp-hud-voice-btn"
          :title="voiceBtnTitle"
          :aria-label="voiceBtnTitle"
          @click="handleQuickVoiceClick"
        >
          <v-icon
            :icon="
              !store.mpVoiceStatus.joined
                ? 'mdi-microphone-plus'
                : store.mpVoiceStatus.muted
                  ? 'mdi-microphone-off'
                  : 'mdi-microphone'
            "
            size="15"
            :color="
              store.mpVoiceStatus.speaking || store.mpVoiceStatus.pttHeld
                ? '#b7db9c'
                : store.mpVoiceStatus.joined && !store.mpVoiceStatus.muted
                  ? '#f3d58b'
                  : '#f5efe6'
            "
          />
        </button>

        <button
          v-if="store.mpVoiceStatus.joined && store.mpVoiceStatus.pushToTalk"
          type="button"
          class="mp-ptt-btn font-mono-tabular"
          :class="{ held: store.mpVoiceStatus.pttHeld }"
          data-testid="mp-hud-ptt-btn"
          title="Hold to Talk (or hold B)"
          @pointerdown.prevent="store.setVoicePttHeld(true)"
          @pointerup="store.setVoicePttHeld(false)"
          @pointerleave="store.setVoicePttHeld(false)"
          @pointercancel="store.setVoicePttHeld(false)"
        >
          {{ store.mpVoiceStatus.pttHeld ? 'TALKING' : 'PTT [B]' }}
        </button>
      </template>
    </div>

    <!-- Transient Multiplayer Activity Notice -->
    <transition name="mp-fade">
      <div
        v-if="store.mpNotice"
        class="mp-notice-toast hud-panel"
        :class="`notice-${store.mpNotice.kind}`"
        role="status"
        aria-live="polite"
        data-testid="mp-notice-toast"
      >
        <span class="mp-notice-text">{{ store.mpNotice.text }}</span>
        <button
          type="button"
          class="mp-notice-close"
          aria-label="Dismiss multiplayer notification"
          @click="store.dismissMpNotice()"
        >
          ×
        </button>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.mp-hud-root {
  position: fixed;
  top: 66px;
  right: 18px;
  z-index: 17;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
}

.mp-bar {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
  background: rgba(21, 18, 15, 0.88);
  border: 1px solid rgba(212, 162, 58, 0.36);
}

.mp-pill-btn {
  border: none;
  background: transparent;
  color: #f5efe6;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  max-width: 310px;
}

.mp-pill-btn:hover {
  background: rgba(212, 162, 58, 0.14);
}

.mp-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tone-online {
  background: #7cd48e;
  box-shadow: 0 0 6px rgba(124, 212, 142, 0.65);
}

.tone-warn {
  background: #e5b34b;
}

.tone-offline {
  background: rgba(245, 239, 230, 0.42);
}

.mp-room-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-code-tag {
  font-size: 0.66rem;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(212, 162, 58, 0.22);
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f3d58b;
}

.mp-latency {
  font-size: 0.67rem;
  color: rgba(245, 239, 230, 0.66);
}

.mp-icon-btn {
  position: relative;
  width: 28px;
  height: 28px;
  border-radius: 4px;
  border: 1px solid rgba(245, 239, 230, 0.2);
  background: rgba(12, 10, 8, 0.6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.mp-icon-btn:hover {
  border-color: rgba(212, 162, 58, 0.65);
}

.mp-icon-btn.active {
  border-color: rgba(212, 162, 58, 0.65);
  background: rgba(212, 162, 58, 0.16);
}

.mp-icon-btn.speaking {
  border-color: #9dd9ad;
  background: rgba(114, 179, 131, 0.24);
}

.mp-unread-badge {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 999px;
  background: #d4a23a;
  color: #15120f;
  font-size: 0.62rem;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}

.mp-ptt-btn {
  border: 1px solid rgba(212, 162, 58, 0.55);
  background: rgba(212, 162, 58, 0.15);
  color: #f3d58b;
  font-size: 0.67rem;
  font-weight: 700;
  padding: 4px 7px;
  border-radius: 4px;
  cursor: pointer;
}

.mp-ptt-btn.held {
  background: rgba(114, 179, 131, 0.34);
  border-color: #9dd9ad;
  color: #f5efe6;
}

.mp-notice-toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(340px, calc(100vw - 24px));
  padding: 7px 11px;
  border-radius: 6px;
  background: rgba(21, 18, 15, 0.94);
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f5efe6;
  font-size: 0.75rem;
  line-height: 1.3;
}

.mp-notice-toast.notice-join {
  border-color: rgba(124, 212, 142, 0.55);
}

.mp-notice-toast.notice-bell {
  border-color: rgba(243, 213, 139, 0.72);
}

.mp-notice-close {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.65);
  font-size: 0.95rem;
  line-height: 1;
  cursor: pointer;
}

.mp-fade-enter-active,
.mp-fade-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.mp-fade-enter-from,
.mp-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 720px) {
  .mp-hud-root {
    top: 88px;
    right: 12px;
    max-width: calc(100vw - 24px);
  }
  .mp-pill-btn {
    max-width: 190px;
    font-size: 0.7rem;
  }
  .mp-latency {
    display: none;
  }
}
</style>
