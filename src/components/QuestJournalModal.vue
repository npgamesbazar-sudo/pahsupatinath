<script setup lang="ts">
import { computed, ref } from 'vue';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { useExplorerStore } from '../stores/explorerStore';
import type { GeoLandmark, JournalEntryRecord, QuestRuntimeState } from '../types/explorer';

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'close'): void;
  (e: 'teleport', landmark: GeoLandmark): void;
}>();

const store = useExplorerStore();
const activeTab = ref<'active' | 'completed' | 'discoveries' | 'badges'>('active');

const activeAndAvailableQuests = computed(() =>
  store.quests.filter((q) => q.status !== 'completed'),
);

const mainQuests = computed(() =>
  activeAndAvailableQuests.value.filter((q) => q.spec.category === 'main-tour'),
);

const challengeQuests = computed(() =>
  activeAndAvailableQuests.value.filter((q) => q.spec.category === 'discovery-challenge'),
);

const completedQuests = computed(() =>
  store.quests.filter((q) => q.status === 'completed'),
);

const unlockedBadgeCount = computed(
  () => store.questBadges.filter((b) => Boolean(b.unlockedAtIso)).length,
);

const discoveredLandmarkSet = computed(() => new Set(store.discoveredLandmarkIds));

function closeModal() {
  emit('update:modelValue', false);
  emit('close');
}

function handleTrackQuest(quest: QuestRuntimeState) {
  if (quest.status === 'locked' || quest.status === 'completed') return;
  store.selectQuest(quest.spec.id);
}

function handleStartTourAt(index = 0) {
  store.startTour(index);
  closeModal();
}

function handleSetGuidanceToLandmark(lm: GeoLandmark) {
  store.selectQuest(null);
  store.selectLandmark(lm);
  closeModal();
}

function handleOpenLandmarkNote(lm: GeoLandmark) {
  const entry = store.journalEntries.find((e) => e.id === `landmark-${lm.id}`);
  if (entry?.card) {
    closeModal();
    store.openJournalEntryCard(entry);
  }
}

function handleOpenEntryCard(entry: JournalEntryRecord) {
  if (entry.card) {
    closeModal();
    store.openJournalEntryCard(entry);
  }
}
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="720"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card
      class="qjournal-card"
      rounded="md"
      elevation="12"
      data-testid="quest-journal-modal"
    >
      <div class="qj-header">
        <div>
          <span class="qj-kicker">Pashupatinath Guided Exploration</span>
          <h2 class="qj-title font-display">Quest &amp; Discovery Journal</h2>
          <p class="qj-sub">
            Main sanctuary chapters, optional challenges, landmarks, and exploration milestones.
          </p>
        </div>

        <div class="qj-header-right">
          <div class="qj-points-pill font-mono-tabular" data-testid="quest-points-display">
            {{ store.explorationStats.explorationPoints }} pts
          </div>
          <v-btn
            icon
            variant="text"
            size="small"
            aria-label="Close Quest Journal"
            data-testid="close-quest-journal-btn"
            @click="closeModal"
          >
            <v-icon icon="mdi-close" />
          </v-btn>
        </div>
      </div>

      <div class="qj-tabs" role="tablist" aria-label="Quest Journal sections">
        <button
          type="button"
          role="tab"
          class="qj-tab-btn"
          :class="{ active: activeTab === 'active' }"
          :aria-selected="activeTab === 'active'"
          data-testid="qjournal-tab-active"
          @click="activeTab = 'active'"
        >
          Active &amp; Available ({{ activeAndAvailableQuests.length }})
        </button>
        <button
          type="button"
          role="tab"
          class="qj-tab-btn"
          :class="{ active: activeTab === 'completed' }"
          :aria-selected="activeTab === 'completed'"
          data-testid="qjournal-tab-completed"
          @click="activeTab = 'completed'"
        >
          Completed ({{ completedQuests.length }})
        </button>
        <button
          type="button"
          role="tab"
          class="qj-tab-btn"
          :class="{ active: activeTab === 'discoveries' }"
          :aria-selected="activeTab === 'discoveries'"
          data-testid="qjournal-tab-discoveries"
          @click="activeTab = 'discoveries'"
        >
          Discoveries ({{ store.journalSummary.discoveredCount }}/{{ store.journalSummary.totalDiscoverable }})
        </button>
        <button
          type="button"
          role="tab"
          class="qj-tab-btn"
          :class="{ active: activeTab === 'badges' }"
          :aria-selected="activeTab === 'badges'"
          data-testid="qjournal-tab-badges"
          @click="activeTab = 'badges'"
        >
          Badges &amp; Stats ({{ unlockedBadgeCount }}/{{ store.questBadges.length }})
        </button>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="qj-body">
        <!-- Active & Available Quests + Guided Tour Launcher -->
        <template v-if="activeTab === 'active'">
          <div class="tour-launcher-card">
            <div>
              <div class="tour-launcher-kicker">Educational Tour Mode</div>
              <div class="tour-launcher-title font-display">
                8-Stop Guided Heritage Walk ({{ store.tourState.visitedStopIds.length }}/{{ store.tourStops.length }} stops visited)
              </div>
              <p class="tour-launcher-sub">
                Walk chronologically from Western Nandi Courtyard across Bagmati River to Mrigasthali Ridge and Kirateshwar Mahadev.
              </p>
            </div>
            <button
              type="button"
              class="qj-btn qj-btn-gold"
              data-testid="modal-start-tour-btn"
              @click="handleStartTourAt(store.tourState.currentStopIndex)"
            >
              {{ store.tourState.active ? 'Return to Active Tour' : 'Start Guided Tour' }}
            </button>
          </div>

          <h3 class="section-heading">Main Exploration Chapters</h3>
          <div v-if="mainQuests.length === 0" class="empty-note">
            All three main Pashupatinath chapters are complete!
          </div>
          <div
            v-for="q in mainQuests"
            :key="q.spec.id"
            class="quest-card"
            :class="{ tracked: q.status === 'active', locked: q.status === 'locked' }"
            :data-testid="`quest-card-${q.spec.id}`"
          >
            <div class="qc-head">
              <div>
                <div class="qc-status-row font-mono-tabular">
                  <span v-if="q.status === 'active'" class="status-tag tag-active">Tracked</span>
                  <span v-else-if="q.status === 'locked'" class="status-tag tag-locked">Locked</span>
                  <span v-else class="status-tag tag-open">Available</span>
                  <span>{{ q.completedSteps }}/{{ q.totalSteps }} steps</span>
                  <span>+{{ q.spec.rewardPoints }} pts</span>
                </div>
                <h4 class="qc-title font-display">{{ q.spec.title }}</h4>
              </div>

              <button
                v-if="q.status === 'available'"
                type="button"
                class="qj-btn"
                :data-testid="`track-quest-${q.spec.id}`"
                @click="handleTrackQuest(q)"
              >
                Track Chapter
              </button>
            </div>

            <p class="qc-desc">{{ q.spec.summary }}</p>

            <ul class="obj-list">
              <li
                v-for="(obj, idx) in q.spec.objectives"
                :key="obj.id"
                class="obj-item"
                :class="{ done: q.objectives[idx]?.completed }"
              >
                <v-icon
                  :icon="q.objectives[idx]?.completed ? 'mdi-check-circle' : 'mdi-circle-outline'"
                  size="15"
                  :color="q.objectives[idx]?.completed ? '#b7db9c' : 'rgba(245, 239, 230, 0.45)'"
                />
                <span class="obj-text">{{ obj.title }}</span>
                <span
                  v-if="q.objectives[idx] && q.objectives[idx].targetCount > 1"
                  class="obj-prog font-mono-tabular"
                >
                  {{ q.objectives[idx].currentCount }}/{{ q.objectives[idx].targetCount }}
                </span>
              </li>
            </ul>
          </div>

          <h3 class="section-heading">Optional Discovery Challenges</h3>
          <div
            v-for="q in challengeQuests"
            :key="q.spec.id"
            class="quest-card"
            :class="{ tracked: q.status === 'active' }"
            :data-testid="`quest-card-${q.spec.id}`"
          >
            <div class="qc-head">
              <div>
                <div class="qc-status-row font-mono-tabular">
                  <span v-if="q.status === 'active'" class="status-tag tag-active">Tracked</span>
                  <span v-else class="status-tag tag-open">Challenge</span>
                  <span>{{ q.objectives[0]?.currentCount ?? 0 }}/{{ q.objectives[0]?.targetCount ?? 1 }}</span>
                  <span>+{{ q.spec.rewardPoints }} pts</span>
                </div>
                <h4 class="qc-title font-display">{{ q.spec.title }}</h4>
              </div>

              <button
                v-if="q.status === 'available'"
                type="button"
                class="qj-btn"
                :data-testid="`track-quest-${q.spec.id}`"
                @click="handleTrackQuest(q)"
              >
                Track Challenge
              </button>
            </div>

            <p class="qc-desc">{{ q.spec.summary }}</p>
          </div>
        </template>

        <!-- Completed Quests & Challenges -->
        <template v-else-if="activeTab === 'completed'">
          <div v-if="completedQuests.length === 0" class="empty-note" data-testid="no-completed-quests">
            No quests or discovery challenges completed yet. Follow your active GPS objective or start the Guided Temple Tour to begin.
          </div>

          <div
            v-for="q in completedQuests"
            :key="q.spec.id"
            class="quest-card completed"
            :data-testid="`completed-quest-${q.spec.id}`"
          >
            <div class="qc-head">
              <div>
                <div class="qc-status-row font-mono-tabular">
                  <span class="status-tag tag-done">Completed</span>
                  <span>{{ q.spec.category === 'main-tour' ? 'Main Chapter' : 'Challenge' }}</span>
                  <span>+{{ q.spec.rewardPoints }} pts</span>
                </div>
                <h4 class="qc-title font-display">{{ q.spec.title }}</h4>
              </div>
              <v-icon icon="mdi-check-decagram" color="#b7db9c" size="22" />
            </div>
            <p class="qc-desc">{{ q.spec.summary }}</p>
          </div>
        </template>

        <!-- Unified Discovery Records (Landmarks + Phase 9 Field Notes) -->
        <template v-else-if="activeTab === 'discoveries'">
          <h3 class="section-heading">
            Sacred Landmarks ({{ store.discoveredLandmarkIds.length }} / {{ PASHUPATI_LANDMARKS.length }})
          </h3>
          <div class="landmark-records-grid">
            <div
              v-for="lm in PASHUPATI_LANDMARKS"
              :key="lm.id"
              class="lm-record-row"
              :class="{ discovered: discoveredLandmarkSet.has(lm.id) }"
              :data-testid="`landmark-record-${lm.id}`"
            >
              <div class="lm-record-info">
                <div class="lm-record-name">
                  {{ lm.name }}
                  <span v-if="discoveredLandmarkSet.has(lm.id)" class="lm-found-tag">Discovered</span>
                </div>
                <div class="lm-record-sub font-mono-tabular">
                  {{ lm.elevationAsl }}m ASL · {{ lm.verification === 'osm-verified' ? 'OSM Verified' : 'Heritage Approx' }}
                </div>
              </div>

              <div class="lm-record-actions">
                <button
                  v-if="discoveredLandmarkSet.has(lm.id)"
                  type="button"
                  class="qj-btn-sm"
                  @click="handleOpenLandmarkNote(lm)"
                >
                  Read Note
                </button>
                <button
                  type="button"
                  class="qj-btn-sm"
                  :data-testid="`guide-landmark-${lm.id}`"
                  @click="handleSetGuidanceToLandmark(lm)"
                >
                  Guide
                </button>
                <button
                  type="button"
                  class="qj-btn-sm"
                  @click="emit('teleport', lm); closeModal()"
                >
                  Visit
                </button>
              </div>
            </div>
          </div>

          <h3 class="section-heading">
            Field Notes &amp; Interactable Log ({{ store.journalSummary.entries.length }} recorded)
          </h3>
          <div v-if="store.journalSummary.entries.length === 0" class="empty-note">
            Interact with heritage boards, courtyard bells, prayer wheels, and lamps to add field notes.
          </div>
          <div v-else class="journal-mini-list">
            <div
              v-for="entry in store.journalSummary.entries"
              :key="entry.id"
              class="lm-record-row discovered"
            >
              <div class="lm-record-info">
                <div class="lm-record-name">{{ entry.title }}</div>
                <div class="lm-record-sub">{{ entry.subtitle }}</div>
              </div>
              <button
                v-if="entry.card"
                type="button"
                class="qj-btn-sm"
                @click="handleOpenEntryCard(entry)"
              >
                Read Note
              </button>
            </div>
          </div>
        </template>

        <!-- Badges & Stats -->
        <template v-else>
          <div class="stats-grid" data-testid="exploration-stats-grid">
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">{{ store.explorationStats.explorationPoints }}</span>
              <span class="stat-label">Exploration Points</span>
            </div>
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">
                {{ store.discoveredLandmarkIds.length }}/{{ PASHUPATI_LANDMARKS.length }}
              </span>
              <span class="stat-label">Landmarks Found</span>
            </div>
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">{{ store.explorationStats.questsCompletedCount }}</span>
              <span class="stat-label">Quests Completed</span>
            </div>
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">{{ store.explorationStats.plaquesReadCount }}</span>
              <span class="stat-label">Notes Read</span>
            </div>
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">{{ store.explorationStats.toursCompletedCount }}</span>
              <span class="stat-label">Guided Tours</span>
            </div>
            <div class="stat-box">
              <span class="stat-val font-mono-tabular">
                {{ Math.round(store.explorationStats.distanceWalkedM) }} m
              </span>
              <span class="stat-label">Distance Walked</span>
            </div>
          </div>

          <h3 class="section-heading">Exploration Badges</h3>
          <div class="badges-grid">
            <div
              v-for="badge in store.questBadges"
              :key="badge.id"
              class="badge-card"
              :class="{ unlocked: Boolean(badge.unlockedAtIso) }"
              :data-testid="`badge-${badge.id}`"
            >
              <v-icon
                :icon="badge.icon"
                size="24"
                :color="badge.unlockedAtIso ? '#f3d58b' : 'rgba(245, 239, 230, 0.34)'"
              />
              <div class="badge-info">
                <div class="badge-title">{{ badge.title }}</div>
                <div class="badge-desc">{{ badge.description }}</div>
              </div>
              <span class="badge-state font-mono-tabular">
                {{ badge.unlockedAtIso ? 'Unlocked' : 'Locked' }}
              </span>
            </div>
          </div>
        </template>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="qj-footer">
        <span class="qj-foot-hint font-mono-tabular">
          {{ store.exploredPercent }}% valley surveyed · {{ store.discoveredLandmarkIds.length }} landmarks
        </span>
        <v-btn color="primary" variant="flat" class="done-btn" @click="closeModal">
          Return to Temple
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.qjournal-card {
  background: #1d1915 !important;
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: #f5efe6;
}

.qj-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 22px 10px;
}

.qj-kicker {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #d4a23a;
}

.qj-title {
  margin: 2px 0 0;
  font-size: 1.55rem;
  font-weight: 600;
  line-height: 1.15;
}

.qj-sub {
  margin: 4px 0 0;
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.68);
}

.qj-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.qj-points-pill {
  padding: 4px 10px;
  border-radius: 4px;
  background: rgba(212, 162, 58, 0.16);
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f3d58b;
  font-size: 0.78rem;
  font-weight: 700;
}

.qj-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 22px 12px;
}

.qj-tab-btn {
  border: 1px solid rgba(245, 239, 230, 0.16);
  background: rgba(15, 12, 9, 0.55);
  color: rgba(245, 239, 230, 0.76);
  border-radius: 5px;
  padding: 6px 11px;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.qj-tab-btn.active {
  background: rgba(212, 162, 58, 0.22);
  border-color: rgba(212, 162, 58, 0.68);
  color: #f3d58b;
}

.qj-body {
  padding: 14px 22px;
  max-height: 60vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tour-launcher-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 6px;
  background: rgba(212, 162, 58, 0.1);
  border: 1px solid rgba(212, 162, 58, 0.42);
}

.tour-launcher-kicker {
  font-size: 0.66rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #d4a23a;
}

.tour-launcher-title {
  font-size: 1.08rem;
  font-weight: 600;
  color: #f5efe6;
}

.tour-launcher-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  line-height: 1.4;
  color: rgba(245, 239, 230, 0.76);
}

.section-heading {
  margin: 6px 0 0;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #d4a23a;
}

.quest-card {
  padding: 12px 14px;
  border-radius: 6px;
  background: rgba(245, 239, 230, 0.04);
  border: 1px solid rgba(245, 239, 230, 0.14);
}

.quest-card.tracked {
  border-color: rgba(212, 162, 58, 0.62);
  background: rgba(212, 162, 58, 0.08);
}

.quest-card.locked {
  opacity: 0.7;
}

.quest-card.completed {
  border-color: rgba(183, 219, 156, 0.36);
}

.qc-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.qc-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 0.69rem;
  color: rgba(245, 239, 230, 0.72);
}

.status-tag {
  padding: 1px 6px;
  border-radius: 3px;
  font-weight: 700;
  text-transform: uppercase;
  font-size: 0.64rem;
}

.tag-active {
  background: rgba(212, 162, 58, 0.25);
  color: #f3d58b;
}

.tag-open {
  background: rgba(142, 196, 201, 0.18);
  color: #b4e2e6;
}

.tag-locked {
  background: rgba(245, 239, 230, 0.1);
  color: rgba(245, 239, 230, 0.6);
}

.tag-done {
  background: rgba(90, 126, 69, 0.28);
  color: #b7db9c;
}

.qc-title {
  margin: 3px 0 0;
  font-size: 1.08rem;
  font-weight: 600;
  color: #f5efe6;
}

.qc-desc {
  margin: 4px 0 0;
  font-size: 0.78rem;
  line-height: 1.42;
  color: rgba(245, 239, 230, 0.78);
}

.obj-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 8px 0 0;
  border-top: 1px solid rgba(245, 239, 230, 0.1);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.obj-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.77rem;
  color: rgba(245, 239, 230, 0.85);
}

.obj-item.done {
  color: rgba(183, 219, 156, 0.9);
}

.obj-text {
  flex: 1;
}

.obj-prog {
  font-size: 0.72rem;
  color: #d4a23a;
}

.qj-btn {
  border: 1px solid rgba(212, 162, 58, 0.5);
  background: rgba(212, 162, 58, 0.16);
  color: #f3d58b;
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.qj-btn:hover {
  background: rgba(212, 162, 58, 0.3);
}

.qj-btn-gold {
  background: rgba(212, 162, 58, 0.26);
}

.qj-btn-sm {
  border: 1px solid rgba(212, 162, 58, 0.44);
  background: rgba(15, 12, 9, 0.5);
  color: #f3d58b;
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
}

.qj-btn-sm:hover {
  background: rgba(212, 162, 58, 0.22);
}

.landmark-records-grid,
.journal-mini-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lm-record-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 5px;
  background: rgba(15, 12, 9, 0.45);
  border: 1px solid rgba(245, 239, 230, 0.1);
}

.lm-record-row.discovered {
  border-color: rgba(212, 162, 58, 0.32);
  background: rgba(245, 239, 230, 0.04);
}

.lm-record-info {
  min-width: 0;
  flex: 1;
}

.lm-record-name {
  font-size: 0.84rem;
  font-weight: 600;
  color: #f5efe6;
  display: flex;
  align-items: center;
  gap: 7px;
}

.lm-found-tag {
  font-size: 0.65rem;
  color: #b7db9c;
  font-weight: 600;
}

.lm-record-sub {
  font-size: 0.71rem;
  color: rgba(245, 239, 230, 0.6);
}

.lm-record-actions {
  display: flex;
  gap: 5px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.stat-box {
  padding: 10px 12px;
  border-radius: 6px;
  background: rgba(15, 12, 9, 0.55);
  border: 1px solid rgba(212, 162, 58, 0.22);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-val {
  font-size: 1.16rem;
  font-weight: 700;
  color: #f3d58b;
}

.stat-label {
  font-size: 0.72rem;
  color: rgba(245, 239, 230, 0.7);
}

.badges-grid {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.badge-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 6px;
  background: rgba(15, 12, 9, 0.45);
  border: 1px solid rgba(245, 239, 230, 0.1);
  opacity: 0.65;
}

.badge-card.unlocked {
  opacity: 1;
  border-color: rgba(212, 162, 58, 0.46);
  background: rgba(212, 162, 58, 0.08);
}

.badge-info {
  flex: 1;
  min-width: 0;
}

.badge-title {
  font-size: 0.86rem;
  font-weight: 600;
  color: #f5efe6;
}

.badge-desc {
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.68);
}

.badge-state {
  font-size: 0.7rem;
  color: #f3d58b;
}

.empty-note {
  padding: 14px;
  border-radius: 6px;
  background: rgba(15, 12, 9, 0.45);
  border: 1px dashed rgba(212, 162, 58, 0.28);
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.72);
}

.qj-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 22px;
}

.qj-foot-hint {
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.64);
}

.done-btn {
  text-transform: none;
  font-weight: 600;
}

@media (max-width: 600px) {
  .tour-launcher-card {
    flex-direction: column;
    align-items: flex-start;
  }
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
