<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  AVATAR_PRESETS,
  PROXIMITY_VOICE_MAX_RANGE_M,
  type AvatarPresetId,
  type RoomVisibility,
} from '../multiplayer/mpTypes';
import { GUIDED_TOUR_STOPS } from '../quests/Quest';
import { useExplorerStore } from '../stores/explorerStore';

const store = useExplorerStore();

const nameInput = ref(store.mpDisplayName);
const selectedAvatar = ref<AvatarPresetId>(store.mpAvatarId);
const identitySavedMsg = ref('');

const createRoomName = ref('Courtyard Pilgrimage');
const createVisibility = ref<RoomVisibility>('public');
const createCapacity = ref(8);
const createVoiceEnabled = ref(true);

const joinCodeInput = ref('');
const actionError = ref('');
const codeCopied = ref(false);
const busy = ref(false);

const chatInput = ref('');
const chatError = ref('');
const chatScrollEl = ref<HTMLElement | null>(null);

watch(
  () => [store.mpDisplayName, store.mpAvatarId] as const,
  ([name, av]) => {
    nameInput.value = name;
    selectedAvatar.value = av;
  },
);

watch(
  () => store.mpChatMessages.length,
  async () => {
    if (store.mpDrawerOpen && store.mpActiveTab === 'chat') {
      await nextTick();
      if (chatScrollEl.value) {
        chatScrollEl.value.scrollTop = chatScrollEl.value.scrollHeight;
      }
    }
  },
);

const isConnected = computed(() => store.mpStatus === 'connected');
const coopStop = computed(() => {
  if (!store.mpCoopTour?.active) return null;
  return GUIDED_TOUR_STOPS[store.mpCoopTour.stopIndex] ?? GUIDED_TOUR_STOPS[0];
});

async function handleSaveIdentity() {
  identitySavedMsg.value = '';
  await store.updateMultiplayerIdentity(nameInput.value, selectedAvatar.value);
  identitySavedMsg.value = 'Identity updated';
  window.setTimeout(() => {
    identitySavedMsg.value = '';
  }, 2200);
}

async function handleCreateRoom() {
  if (busy.value) return;
  actionError.value = '';
  busy.value = true;
  const ack = await store.createMultiplayerRoom({
    name: createRoomName.value,
    visibility: createVisibility.value,
    maxCapacity: createCapacity.value,
    voiceEnabled: createVoiceEnabled.value,
  });
  busy.value = false;
  if (!ack.ok) {
    actionError.value = ack.error ?? 'Could not create room.';
  }
}

async function handleJoinPublicRoom(roomId: string) {
  if (busy.value) return;
  actionError.value = '';
  busy.value = true;
  const ack = await store.joinMultiplayerRoom({ roomId });
  busy.value = false;
  if (!ack.ok) {
    actionError.value = ack.error ?? 'Unable to join room.';
  }
}

async function handleJoinByCode() {
  if (busy.value) return;
  actionError.value = '';
  busy.value = true;
  const ack = await store.joinMultiplayerRoom({ code: joinCodeInput.value });
  busy.value = false;
  if (!ack.ok) {
    actionError.value = ack.error ?? 'Invalid invite code.';
  } else {
    joinCodeInput.value = '';
  }
}

async function handleLeaveRoom() {
  actionError.value = '';
  await store.leaveMultiplayerRoom();
  store.setMpTab('lobby');
}

async function copyInviteCode() {
  if (!store.mpRoom?.code) return;
  try {
    await navigator.clipboard?.writeText(store.mpRoom.code);
    codeCopied.value = true;
    window.setTimeout(() => {
      codeCopied.value = false;
    }, 2000);
  } catch {
    // Clipboard unavailable in restricted contexts
  }
}

async function handleSendChat() {
  chatError.value = '';
  const trimmed = chatInput.value.trim();
  if (!trimmed) return;
  const res = await store.sendMultiplayerChat(trimmed);
  if (!res.ok) {
    chatError.value = res.error ?? 'Message could not be sent.';
  } else {
    chatInput.value = '';
  }
}

function formatMsgTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function avatarLabel(id: AvatarPresetId): string {
  return AVATAR_PRESETS.find((a) => a.id === id)?.label ?? id;
}

function peerDistanceText(peerId: string): string {
  if (peerId === store.mpPlayerId) return 'You';
  const d = store.mpPeerDistances[peerId];
  return d !== undefined ? `${d}m away` : 'In sanctuary';
}
</script>

<template>
  <v-dialog
    v-model="store.mpDrawerOpen"
    max-width="760"
    scrim="rgba(12, 10, 8, 0.72)"
  >
    <div class="mp-modal hud-panel" data-testid="mp-drawer">
      <header class="mp-header">
        <div>
          <div class="mp-kicker font-mono-tabular">
            <span class="status-pill" :class="isConnected ? 'online' : 'offline'">
              {{ store.mpStatus.toUpperCase() }}
            </span>
            <span v-if="store.mpLatencyMs !== null">Ping {{ store.mpLatencyMs }}ms</span>
            <span v-if="store.mpRoom">Room: {{ store.mpRoom.name }}</span>
          </div>
          <h2 class="mp-title font-display">Shared Pashupatinath Exploration</h2>
        </div>

        <button
          type="button"
          class="mp-close-btn"
          data-testid="mp-close-btn"
          aria-label="Close multiplayer window"
          @click="store.mpDrawerOpen = false"
        >
          Close
        </button>
      </header>

      <div v-if="!isConnected" class="mp-offline-banner" data-testid="mp-offline-banner">
        <div>
          <strong>Multiplayer Status: {{ store.mpStatus }}</strong>
          <p>
            {{
              store.mpOfflineReason ||
              'Connecting to real-time exploration server. Single-player exploration remains fully functional.'
            }}
          </p>
        </div>
        <button type="button" class="mp-btn" @click="store.connectMultiplayer()">
          Reconnect
        </button>
      </div>

      <!-- Navigation Tabs -->
      <nav class="mp-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="store.mpActiveTab === 'lobby'"
          class="mp-tab-btn"
          :class="{ active: store.mpActiveTab === 'lobby' }"
          data-testid="mp-tab-lobby"
          @click="store.setMpTab('lobby')"
        >
          Identity &amp; Rooms
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="store.mpActiveTab === 'room'"
          class="mp-tab-btn"
          :class="{ active: store.mpActiveTab === 'room' }"
          data-testid="mp-tab-room"
          @click="store.setMpTab('room')"
        >
          Session &amp; Voice ({{ store.mpParticipants.length }})
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="store.mpActiveTab === 'chat'"
          class="mp-tab-btn"
          :class="{ active: store.mpActiveTab === 'chat' }"
          data-testid="mp-tab-chat"
          @click="store.setMpTab('chat')"
        >
          Room Chat
          <span v-if="store.mpUnreadChatCount > 0" class="tab-badge font-mono-tabular">
            {{ store.mpUnreadChatCount }}
          </span>
        </button>
      </nav>

      <!-- TAB 1: IDENTITY & ROOMS -->
      <section v-if="store.mpActiveTab === 'lobby'" class="mp-body">
        <div class="mp-section">
          <div class="section-head">
            <h3>Traveler Identity</h3>
            <span v-if="identitySavedMsg" class="saved-hint" data-testid="mp-identity-saved">
              {{ identitySavedMsg }}
            </span>
          </div>

          <div class="identity-row">
            <label class="field-group">
              <span class="field-label">Display Name</span>
              <input
                v-model="nameInput"
                type="text"
                maxlength="24"
                class="mp-input"
                placeholder="Enter guest name"
                data-testid="mp-name-input"
                @keydown.enter.prevent="handleSaveIdentity"
              />
            </label>

            <button
              type="button"
              class="mp-btn mp-btn-primary"
              data-testid="mp-save-identity-btn"
              @click="handleSaveIdentity"
            >
              Apply Identity
            </button>
          </div>

          <div class="avatar-grid" role="radiogroup" aria-label="Select avatar appearance">
            <button
              v-for="av in AVATAR_PRESETS"
              :key="av.id"
              type="button"
              class="avatar-card"
              :class="{ selected: selectedAvatar === av.id }"
              :data-testid="`mp-avatar-${av.id}`"
              @click="selectedAvatar = av.id; handleSaveIdentity()"
            >
              <span
                class="avatar-swatch"
                :style="{ background: av.swatchHex, borderColor: av.accentHex }"
              />
              <span class="avatar-meta">
                <strong>{{ av.label }}</strong>
                <small>{{ av.subtitle }}</small>
              </span>
            </button>
          </div>
        </div>

        <div v-if="actionError" class="mp-error-box" data-testid="mp-action-error">
          {{ actionError }}
        </div>

        <div class="mp-two-col">
          <!-- Join Private Room by Invite Code -->
          <div class="mp-section">
            <div class="section-head">
              <h3>Join by Invite Code</h3>
            </div>
            <div class="code-join-row">
              <input
                v-model="joinCodeInput"
                type="text"
                maxlength="8"
                class="mp-input font-mono-tabular"
                placeholder="e.g. AB12CD"
                data-testid="mp-join-code-input"
                @keydown.enter.prevent="handleJoinByCode"
              />
              <button
                type="button"
                class="mp-btn mp-btn-primary"
                :disabled="!isConnected || busy || !joinCodeInput.trim()"
                data-testid="mp-join-code-btn"
                @click="handleJoinByCode"
              >
                Join Code
              </button>
            </div>
            <p class="section-note">
              Enter a private 6-character code shared by a host to enter their private exploration session.
            </p>
          </div>

          <!-- Create Public / Private Room -->
          <div class="mp-section">
            <div class="section-head">
              <h3>Create Exploration Room</h3>
            </div>
            <div class="create-grid">
              <input
                v-model="createRoomName"
                type="text"
                maxlength="36"
                class="mp-input"
                placeholder="Room title"
                data-testid="mp-create-name-input"
              />
              <div class="create-options">
                <select
                  v-model="createVisibility"
                  class="mp-select"
                  data-testid="mp-create-visibility"
                >
                  <option value="public">Public Room</option>
                  <option value="private">Private (Invite Code)</option>
                </select>
                <select v-model.number="createCapacity" class="mp-select">
                  <option :value="4">Up to 4</option>
                  <option :value="8">Up to 8</option>
                  <option :value="12">Up to 12</option>
                </select>
              </div>
              <label class="checkbox-row">
                <input v-model="createVoiceEnabled" type="checkbox" />
                <span>Allow proximity voice chat in room</span>
              </label>
              <button
                type="button"
                class="mp-btn mp-btn-primary"
                :disabled="!isConnected || busy"
                data-testid="mp-create-room-btn"
                @click="handleCreateRoom"
              >
                Create &amp; Enter Room
              </button>
            </div>
          </div>
        </div>

        <!-- Public Rooms Directory -->
        <div class="mp-section">
          <div class="section-head">
            <h3>Public Exploration Rooms</h3>
            <button
              type="button"
              class="mp-btn-ghost"
              :disabled="!isConnected"
              data-testid="mp-refresh-rooms-btn"
              @click="store.refreshMultiplayerRooms()"
            >
              Refresh
            </button>
          </div>

          <div v-if="store.mpPublicRooms.length === 0" class="empty-msg">
            No public rooms active yet. Create one above to begin exploring together.
          </div>

          <div v-else class="rooms-list">
            <div
              v-for="room in store.mpPublicRooms"
              :key="room.id"
              class="room-row"
              :data-testid="`mp-public-room-${room.id}`"
            >
              <div>
                <div class="room-name">
                  {{ room.name }}
                  <span v-if="room.tourActive" class="room-tag">Group Tour Active</span>
                  <span v-if="!room.voiceEnabled" class="room-tag muted">Voice Off</span>
                </div>
                <div class="room-meta font-mono-tabular">
                  Host: {{ room.hostName }} · {{ room.participantCount }}/{{ room.maxCapacity }} explorers
                </div>
              </div>

              <button
                v-if="store.mpRoom?.id === room.id"
                type="button"
                class="mp-btn"
                @click="store.setMpTab('room')"
              >
                Joined
              </button>
              <button
                v-else
                type="button"
                class="mp-btn mp-btn-primary"
                :disabled="!isConnected || busy || room.participantCount >= room.maxCapacity"
                :data-testid="`mp-join-room-${room.id}`"
                @click="handleJoinPublicRoom(room.id)"
              >
                Join Room
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 2: ACTIVE ROOM, VOICE & COOP TOUR -->
      <section v-else-if="store.mpActiveTab === 'room'" class="mp-body">
        <div v-if="!store.mpRoom" class="mp-empty-room">
          <p>You are currently exploring solo. Join a public room or create a private room to see companions, talk via proximity voice, or lead a cooperative guided tour.</p>
          <button type="button" class="mp-btn mp-btn-primary" @click="store.setMpTab('lobby')">
            Browse or Create Room
          </button>
        </div>

        <template v-else>
          <div class="mp-section room-summary-bar">
            <div>
              <div class="room-name">
                {{ store.mpRoom.name }}
                <span class="room-tag">{{ store.mpRoom.visibility === 'private' ? 'Private' : 'Public' }}</span>
                <span v-if="store.isMpHost" class="room-tag host">You are Host</span>
              </div>
              <div v-if="store.mpRoom.code" class="invite-row font-mono-tabular">
                <span>Invite Code:</span>
                <strong data-testid="mp-room-invite-code">{{ store.mpRoom.code }}</strong>
                <button type="button" class="mp-btn-ghost" @click="copyInviteCode">
                  {{ codeCopied ? 'Copied' : 'Copy Code' }}
                </button>
              </div>
            </div>

            <button
              type="button"
              class="mp-btn mp-btn-danger"
              data-testid="mp-leave-room-btn"
              @click="handleLeaveRoom"
            >
              Leave Room
            </button>
          </div>

          <!-- Cooperative Guided Tour Controls -->
          <div class="mp-section" data-testid="mp-coop-tour-section">
            <div class="section-head">
              <h3>Cooperative Guided Tour</h3>
              <span class="section-badge font-mono-tabular">
                Personal quest progress stays safe
              </span>
            </div>

            <div v-if="coopStop" class="coop-active-box">
              <div class="coop-stop-meta font-mono-tabular">
                Stop {{ coopStop.order }} / {{ GUIDED_TOUR_STOPS.length }} ·
                {{ store.mpCoopTour?.paused ? 'Paused' : 'Active Group Route' }}
                <span v-if="store.mpCoopTour?.startedByName">
                  · Led by {{ store.mpCoopTour.startedByName }}
                </span>
              </div>
              <div class="coop-stop-title font-display">{{ coopStop.title }}</div>
              <p class="coop-stop-note">{{ coopStop.narrationSubtitle }}</p>
            </div>
            <p v-else class="section-note">
              When the host starts a group tour, all participants receive shared stop guidance and GPS waypoints without altering their personal quest or journal saves.
            </p>

            <div v-if="store.isMpHost" class="coop-controls">
              <button
                v-if="!store.mpCoopTour?.active"
                type="button"
                class="mp-btn mp-btn-primary"
                data-testid="mp-coop-start-btn"
                @click="store.controlCoopTour('start', 0)"
              >
                Start Group Tour
              </button>
              <template v-else>
                <button
                  type="button"
                  class="mp-btn"
                  :disabled="(store.mpCoopTour?.stopIndex ?? 0) <= 0"
                  data-testid="mp-coop-prev-btn"
                  @click="store.controlCoopTour('prev')"
                >
                  Prev Stop
                </button>
                <button
                  type="button"
                  class="mp-btn"
                  data-testid="mp-coop-pause-btn"
                  @click="store.controlCoopTour(store.mpCoopTour?.paused ? 'resume' : 'pause')"
                >
                  {{ store.mpCoopTour?.paused ? 'Resume' : 'Pause' }}
                </button>
                <button
                  type="button"
                  class="mp-btn mp-btn-primary"
                  :disabled="(store.mpCoopTour?.stopIndex ?? 0) >= GUIDED_TOUR_STOPS.length - 1"
                  data-testid="mp-coop-next-btn"
                  @click="store.controlCoopTour('next')"
                >
                  Next Stop
                </button>
                <button
                  type="button"
                  class="mp-btn mp-btn-danger"
                  data-testid="mp-coop-stop-btn"
                  @click="store.controlCoopTour('stop')"
                >
                  End Tour
                </button>
              </template>
            </div>
          </div>

          <!-- Proximity Voice Controls -->
          <div class="mp-section" data-testid="mp-voice-section">
            <div class="section-head">
              <h3>Proximity Voice Chat (Within {{ PROXIMITY_VOICE_MAX_RANGE_M }}m)</h3>
              <label v-if="store.isMpHost" class="checkbox-row">
                <input
                  type="checkbox"
                  :checked="store.mpRoom.voiceEnabled"
                  data-testid="mp-host-voice-toggle"
                  @change="store.toggleRoomVoice(($event.target as HTMLInputElement).checked)"
                />
                <span>Room Voice Enabled</span>
              </label>
            </div>

            <p v-if="!store.mpRoom.voiceEnabled" class="section-note">
              Voice communication is disabled by the room host.
            </p>

            <div v-else class="voice-controls">
              <button
                v-if="!store.mpVoiceStatus.joined"
                type="button"
                class="mp-btn mp-btn-primary"
                data-testid="mp-voice-join-btn"
                @click="store.joinVoiceChat()"
              >
                Enable Microphone &amp; Join Voice
              </button>
              <template v-else>
                <button
                  type="button"
                  class="mp-btn"
                  data-testid="mp-voice-mute-btn"
                  @click="store.toggleVoiceMute()"
                >
                  {{ store.mpVoiceStatus.muted ? 'Unmute Mic' : 'Mute Mic' }}
                </button>
                <button
                  type="button"
                  class="mp-btn"
                  :class="{ 'mp-btn-primary': store.mpVoiceStatus.pushToTalk }"
                  data-testid="mp-voice-ptt-toggle"
                  @click="store.setVoicePushToTalk(!store.mpVoiceStatus.pushToTalk)"
                >
                  {{ store.mpVoiceStatus.pushToTalk ? 'Push-to-Talk: ON [Hold B]' : 'Open Mic (Switch to PTT)' }}
                </button>
                <button
                  type="button"
                  class="mp-btn mp-btn-danger"
                  data-testid="mp-voice-leave-btn"
                  @click="store.leaveVoiceChat()"
                >
                  Leave Voice
                </button>
              </template>
            </div>

            <div v-if="store.mpVoiceStatus.errorMessage" class="mp-error-box" data-testid="mp-voice-error">
              {{ store.mpVoiceStatus.errorMessage }}
            </div>
            <p class="section-note">
              Live WebRTC peer audio only — never recorded or stored. Audio fades naturally to silence beyond {{ PROXIMITY_VOICE_MAX_RANGE_M }}m.
            </p>
          </div>

          <!-- Participants Roster -->
          <div class="mp-section">
            <div class="section-head">
              <h3>Explorers in Room ({{ store.mpParticipants.length }}/{{ store.mpRoom.maxCapacity }})</h3>
            </div>
            <div class="participants-list">
              <div
                v-for="p in store.mpParticipants"
                :key="p.id"
                class="participant-row"
                :data-testid="`mp-participant-${p.id}`"
              >
                <div>
                  <div class="participant-name">
                    {{ p.displayName }}
                    <span v-if="p.isHost" class="room-tag host">Host</span>
                    <span v-if="p.voiceSpeaking" class="room-tag speaking">Speaking</span>
                    <span v-else-if="p.voiceJoined && p.voiceMuted" class="room-tag muted">Mic Muted</span>
                    <span v-else-if="p.voiceJoined" class="room-tag">Voice Ready</span>
                  </div>
                  <div class="room-meta font-mono-tabular">
                    {{ avatarLabel(p.avatarId) }} · {{ peerDistanceText(p.id) }}
                  </div>
                </div>

                <button
                  v-if="p.id !== store.mpPlayerId"
                  type="button"
                  class="mp-btn-ghost"
                  :data-testid="`mp-block-peer-${p.id}`"
                  @click="store.toggleBlockPeer(p.id)"
                >
                  {{ store.mpBlockedPeerIds.includes(p.id) ? 'Unblock' : 'Mute / Block' }}
                </button>
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- TAB 3: ROOM CHAT -->
      <section v-else class="mp-body mp-chat-tab">
        <div v-if="!store.mpRoom" class="mp-empty-room">
          <p>Join an exploration room to exchange messages and landmark updates with nearby explorers.</p>
          <button type="button" class="mp-btn mp-btn-primary" @click="store.setMpTab('lobby')">
            Browse Rooms
          </button>
        </div>

        <template v-else>
          <div ref="chatScrollEl" class="chat-feed" data-testid="mp-chat-feed">
            <div v-if="store.mpChatMessages.length === 0" class="empty-msg">
              No messages yet. Say Namaste to your fellow explorers.
            </div>
            <div
              v-for="msg in store.mpChatMessages"
              :key="msg.id"
              class="chat-line"
              :class="`kind-${msg.kind}`"
              data-testid="mp-chat-message"
            >
              <span class="chat-time font-mono-tabular">{{ formatMsgTime(msg.timestampMs) }}</span>
              <strong v-if="msg.kind === 'chat'" class="chat-sender">{{ msg.senderName }}:</strong>
              <span class="chat-text">{{ msg.text }}</span>
            </div>
          </div>

          <div v-if="chatError" class="mp-error-box">{{ chatError }}</div>

          <form class="chat-compose" @submit.prevent="handleSendChat">
            <input
              v-model="chatInput"
              type="text"
              maxlength="240"
              class="mp-input"
              placeholder="Send a respectful message to this room..."
              data-testid="mp-chat-input"
            />
            <button
              type="submit"
              class="mp-btn mp-btn-primary"
              :disabled="!chatInput.trim() || !isConnected"
              data-testid="mp-chat-send-btn"
            >
              Send
            </button>
          </form>
        </template>
      </section>
    </div>
  </v-dialog>
</template>

<style scoped>
.mp-modal {
  background: #171310;
  border: 1px solid rgba(212, 162, 58, 0.45);
  border-radius: 8px;
  color: #f5efe6;
  padding: 18px 20px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mp-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.mp-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 0.7rem;
  color: #d4a23a;
}

.status-pill {
  padding: 2px 6px;
  border-radius: 3px;
  font-weight: 700;
}

.status-pill.online {
  background: rgba(124, 212, 142, 0.16);
  color: #9dd9ad;
  border: 1px solid rgba(124, 212, 142, 0.42);
}

.status-pill.offline {
  background: rgba(226, 132, 93, 0.16);
  color: #e29e7d;
  border: 1px solid rgba(226, 132, 93, 0.42);
}

.mp-title {
  margin: 4px 0 0;
  font-size: 1.45rem;
  font-weight: 600;
  line-height: 1.15;
}

.mp-close-btn {
  border: 1px solid rgba(245, 239, 230, 0.25);
  background: rgba(245, 239, 230, 0.06);
  color: #f5efe6;
  padding: 5px 12px;
  border-radius: 4px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.mp-offline-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 6px;
  background: rgba(226, 132, 93, 0.12);
  border: 1px solid rgba(226, 132, 93, 0.4);
  font-size: 0.78rem;
}

.mp-offline-banner p {
  margin: 2px 0 0;
  color: rgba(245, 239, 230, 0.78);
}

.mp-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid rgba(245, 239, 230, 0.14);
  padding-bottom: 8px;
}

.mp-tab-btn {
  border: 1px solid rgba(245, 239, 230, 0.18);
  background: rgba(12, 10, 8, 0.55);
  color: rgba(245, 239, 230, 0.78);
  padding: 6px 12px;
  border-radius: 5px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mp-tab-btn.active {
  border-color: rgba(212, 162, 58, 0.7);
  background: rgba(212, 162, 58, 0.18);
  color: #f3d58b;
}

.tab-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: #d4a23a;
  color: #15120f;
  font-size: 0.66rem;
  font-weight: 700;
}

.mp-body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
}

.mp-section {
  background: rgba(245, 239, 230, 0.035);
  border: 1px solid rgba(245, 239, 230, 0.12);
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.section-head h3 {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 600;
  color: #f3d58b;
}

.section-badge {
  font-size: 0.68rem;
  color: #9dd9ad;
}

.saved-hint {
  font-size: 0.73rem;
  color: #9dd9ad;
}

.section-note {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.4;
  color: rgba(245, 239, 230, 0.7);
}

.identity-row,
.code-join-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.field-group {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 0.71rem;
  color: rgba(245, 239, 230, 0.72);
}

.mp-input,
.mp-select {
  width: 100%;
  background: rgba(12, 10, 8, 0.8);
  border: 1px solid rgba(245, 239, 230, 0.24);
  border-radius: 5px;
  color: #f5efe6;
  padding: 7px 10px;
  font-size: 0.82rem;
}

.mp-input:focus,
.mp-select:focus {
  outline: none;
  border-color: #d4a23a;
}

.avatar-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.avatar-card {
  border: 1px solid rgba(245, 239, 230, 0.16);
  background: rgba(12, 10, 8, 0.55);
  border-radius: 5px;
  padding: 7px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  color: #f5efe6;
  cursor: pointer;
}

.avatar-card.selected {
  border-color: #d4a23a;
  background: rgba(212, 162, 58, 0.15);
}

.avatar-swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid;
  flex-shrink: 0;
}

.avatar-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.avatar-meta strong {
  font-size: 0.74rem;
  line-height: 1.2;
}

.avatar-meta small {
  font-size: 0.65rem;
  color: rgba(245, 239, 230, 0.65);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.create-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.create-options {
  display: grid;
  grid-template-columns: 1fr 110px;
  gap: 7px;
}

.checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.85);
  cursor: pointer;
}

.mp-btn {
  border: 1px solid rgba(245, 239, 230, 0.25);
  background: rgba(245, 239, 230, 0.08);
  color: #f5efe6;
  border-radius: 5px;
  padding: 7px 12px;
  font-size: 0.77rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.mp-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mp-btn-primary {
  border-color: rgba(212, 162, 58, 0.65);
  background: rgba(212, 162, 58, 0.22);
  color: #f3d58b;
}

.mp-btn-danger {
  border-color: rgba(226, 114, 91, 0.55);
  background: rgba(226, 114, 91, 0.14);
  color: #f2a998;
}

.mp-btn-ghost {
  border: 1px solid rgba(245, 239, 230, 0.2);
  background: transparent;
  color: rgba(245, 239, 230, 0.85);
  border-radius: 4px;
  padding: 4px 9px;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}

.mp-error-box {
  padding: 8px 10px;
  border-radius: 5px;
  background: rgba(226, 114, 91, 0.14);
  border: 1px solid rgba(226, 114, 91, 0.48);
  color: #f4b6a8;
  font-size: 0.77rem;
}

.rooms-list,
.participants-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.room-row,
.participant-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 5px;
  background: rgba(12, 10, 8, 0.55);
  border: 1px solid rgba(245, 239, 230, 0.1);
}

.room-name,
.participant-name {
  font-size: 0.84rem;
  font-weight: 600;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.room-tag {
  font-size: 0.64rem;
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(212, 162, 58, 0.18);
  border: 1px solid rgba(212, 162, 58, 0.42);
  color: #f3d58b;
}

.room-tag.host {
  background: rgba(212, 162, 58, 0.28);
}

.room-tag.speaking {
  background: rgba(124, 212, 142, 0.22);
  border-color: rgba(124, 212, 142, 0.55);
  color: #b7db9c;
}

.room-tag.muted {
  background: rgba(245, 239, 230, 0.08);
  border-color: rgba(245, 239, 230, 0.2);
  color: rgba(245, 239, 230, 0.65);
}

.room-meta {
  font-size: 0.7rem;
  color: rgba(245, 239, 230, 0.66);
  margin-top: 2px;
}

.room-summary-bar {
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
}

.invite-row {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.76rem;
  color: #f3d58b;
}

.coop-active-box {
  padding: 8px 10px;
  border-radius: 5px;
  background: rgba(212, 162, 58, 0.08);
  border-left: 2px solid #d4a23a;
}

.coop-stop-meta {
  font-size: 0.69rem;
  color: #d4a23a;
}

.coop-stop-title {
  font-size: 1.05rem;
  font-weight: 600;
  margin-top: 2px;
}

.coop-stop-note {
  margin: 4px 0 0;
  font-size: 0.75rem;
  color: rgba(245, 239, 230, 0.84);
}

.coop-controls,
.voice-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.mp-empty-room,
.empty-msg {
  padding: 16px;
  text-align: center;
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.72);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.mp-chat-tab {
  min-height: 300px;
}

.chat-feed {
  flex: 1;
  min-height: 220px;
  max-height: 320px;
  overflow-y: auto;
  background: rgba(12, 10, 8, 0.62);
  border: 1px solid rgba(245, 239, 230, 0.14);
  border-radius: 6px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.chat-line {
  font-size: 0.79rem;
  line-height: 1.4;
  word-break: break-word;
}

.chat-line.kind-system {
  color: rgba(245, 239, 230, 0.65);
  font-style: italic;
}

.chat-line.kind-discovery {
  color: #b7db9c;
}

.chat-line.kind-interaction {
  color: #f3d58b;
}

.chat-time {
  font-size: 0.67rem;
  color: rgba(245, 239, 230, 0.45);
  margin-right: 6px;
}

.chat-sender {
  color: #f3d58b;
  margin-right: 5px;
}

.chat-compose {
  display: flex;
  gap: 8px;
}

@media (max-width: 720px) {
  .avatar-grid {
    grid-template-columns: 1fr 1fr;
  }
  .mp-two-col {
    grid-template-columns: 1fr;
  }
  .room-summary-bar {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
