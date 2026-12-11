<script setup lang="ts">
import { computed, ref } from 'vue';
import { DISCOVERABLE_CATALOG } from '../interaction/InteractionRegistry';
import { useExplorerStore } from '../stores/explorerStore';
import type { JournalEntryRecord, JournalSectionId } from '../types/explorer';

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'close'): void;
}>();

const store = useExplorerStore();
const activeFilter = ref<'all' | JournalSectionId>('all');
const confirmReset = ref(false);

const sectionTabs: Array<{ id: 'all' | JournalSectionId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'landmarks', label: 'Landmarks' },
  { id: 'ritual-objects', label: 'Bells & Objects' },
  { id: 'architecture', label: 'Architecture & Steles' },
  { id: 'viewpoints', label: 'Viewpoints' },
];

const filteredDiscovered = computed(() => {
  const entries = store.journalSummary.entries;
  if (activeFilter.value === 'all') return entries;
  return entries.filter((e) => e.section === activeFilter.value);
});

const discoveredIds = computed(() => new Set(store.journalSummary.entries.map((e) => e.id)));

const remainingUndiscovered = computed(() => {
  return DISCOVERABLE_CATALOG.filter((item) => {
    if (discoveredIds.value.has(item.id)) return false;
    return activeFilter.value === 'all' || item.section === activeFilter.value;
  });
});

function closeJournal() {
  confirmReset.value = false;
  emit('update:modelValue', false);
  emit('close');
}

function inspectEntry(entry: JournalEntryRecord) {
  if (entry.card) {
    store.openJournalEntryCard(entry);
  }
}

function handleReset() {
  if (!confirmReset.value) {
    confirmReset.value = true;
    return;
  }
  store.resetJournal();
  confirmReset.value = false;
}

function formatDateLabel(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="640"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card
      class="journal-card"
      rounded="md"
      elevation="12"
      data-testid="exploration-journal"
    >
      <div class="journal-header">
        <div>
          <span class="journal-kicker">Pashupatinath Field Notes</span>
          <h2 class="journal-title font-display">Exploration Journal</h2>
          <p class="journal-sub">
            Discover heritage plaques, courtyard bells, prayer wheels, carved inscriptions, and valley viewpoints.
          </p>
        </div>

        <v-btn
          icon
          variant="text"
          size="small"
          aria-label="Close Exploration Journal"
          data-testid="close-journal-btn"
          @click="closeJournal"
        >
          <v-icon icon="mdi-close" />
        </v-btn>
      </div>

      <div class="journal-progress-row">
        <div class="progress-stats font-mono-tabular" data-testid="journal-progress-text">
          <span>
            {{ store.journalSummary.discoveredCount }} / {{ store.journalSummary.totalDiscoverable }} Discovered
          </span>
          <span class="progress-pct">{{ store.journalSummary.completionPercent }}% Complete</span>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div
            class="progress-fill"
            :style="{ width: `${store.journalSummary.completionPercent}%` }"
          />
        </div>
      </div>

      <div class="journal-tabs" role="tablist" aria-label="Journal categories">
        <button
          v-for="tab in sectionTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="j-tab-btn"
          :class="{ active: activeFilter === tab.id }"
          :aria-selected="activeFilter === tab.id"
          :data-testid="`journal-tab-${tab.id}`"
          @click="activeFilter = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="journal-body">
        <div v-if="filteredDiscovered.length === 0" class="journal-empty">
          <p class="empty-title">No discoveries logged in this section yet.</p>
          <p class="empty-copy">
            Approach bronze bells, spinning prayer wheel racks, stone steles, timber gates, or valley plaques and press your interact key to record field notes.
          </p>
        </div>

        <ul v-else class="entry-list" data-testid="journal-entry-list">
          <li
            v-for="entry in filteredDiscovered"
            :key="entry.id"
            class="entry-item"
          >
            <div class="entry-main">
              <div class="entry-title-row">
                <span class="entry-title">{{ entry.title }}</span>
                <span class="entry-count font-mono-tabular">
                  ×{{ entry.interactionCount }} · {{ formatDateLabel(entry.discoveredAtIso) }}
                </span>
              </div>
              <p class="entry-sub">{{ entry.subtitle }}</p>
            </div>
            <button
              v-if="entry.card"
              type="button"
              class="inspect-entry-btn"
              :data-testid="`journal-open-${entry.id}`"
              @click="inspectEntry(entry)"
            >
              Read Note
            </button>
          </li>
        </ul>

        <div v-if="remainingUndiscovered.length > 0" class="undiscovered-box">
          <div class="undiscovered-head font-mono-tabular">
            Remaining Undiscovered ({{ remainingUndiscovered.length }})
          </div>
          <div class="undiscovered-list">
            <div
              v-for="item in remainingUndiscovered.slice(0, 6)"
              :key="item.id"
              class="undiscovered-item"
            >
              <span>{{ item.title }}</span>
              <span class="undiscovered-cat">{{ item.subtitle }}</span>
            </div>
          </div>
        </div>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="journal-footer">
        <button
          type="button"
          class="reset-journal-btn"
          data-testid="reset-journal-btn"
          @click="handleReset"
        >
          {{ confirmReset ? 'Confirm Clear Journal?' : 'Clear Journal Log' }}
        </button>

        <v-btn
          color="primary"
          variant="flat"
          class="done-btn"
          @click="closeJournal"
        >
          Return to Temple
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.journal-card {
  background: #1d1915 !important;
  border: 1px solid rgba(212, 162, 58, 0.34);
  color: #f5efe6;
}

.journal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 22px 10px;
}

.journal-kicker {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #d4a23a;
}

.journal-title {
  margin: 2px 0 0;
  font-size: 1.55rem;
  font-weight: 600;
  line-height: 1.15;
}

.journal-sub {
  margin: 4px 0 0;
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.68);
}

.journal-progress-row {
  padding: 0 22px 12px;
}

.progress-stats {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.78rem;
  margin-bottom: 5px;
  color: rgba(245, 239, 230, 0.88);
}

.progress-pct {
  color: #f3d58b;
  font-weight: 600;
}

.progress-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(245, 239, 230, 0.12);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #b88424, #f3d58b);
  transition: width 200ms ease;
}

.journal-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 22px 12px;
}

.j-tab-btn {
  border: 1px solid rgba(245, 239, 230, 0.16);
  background: rgba(15, 12, 9, 0.55);
  color: rgba(245, 239, 230, 0.76);
  border-radius: 5px;
  padding: 5px 10px;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.j-tab-btn.active {
  background: rgba(212, 162, 58, 0.22);
  border-color: rgba(212, 162, 58, 0.68);
  color: #f3d58b;
}

.journal-body {
  padding: 14px 22px;
  max-height: 54vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.journal-empty {
  padding: 16px;
  border-radius: 6px;
  background: rgba(15, 12, 9, 0.45);
  border: 1px dashed rgba(212, 162, 58, 0.28);
}

.empty-title {
  margin: 0 0 4px;
  font-size: 0.9rem;
  font-weight: 600;
  color: #f3d58b;
}

.empty-copy {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.45;
  color: rgba(245, 239, 230, 0.72);
}

.entry-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.entry-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 6px;
  background: rgba(245, 239, 230, 0.05);
  border: 1px solid rgba(212, 162, 58, 0.26);
}

.entry-main {
  min-width: 0;
  flex: 1;
}

.entry-title-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}

.entry-title {
  font-size: 0.88rem;
  font-weight: 600;
  color: #f5efe6;
}

.entry-count {
  font-size: 0.72rem;
  color: #d4a23a;
}

.entry-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.68);
}

.inspect-entry-btn {
  border: 1px solid rgba(212, 162, 58, 0.55);
  background: rgba(212, 162, 58, 0.16);
  color: #f3d58b;
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.inspect-entry-btn:hover {
  background: rgba(212, 162, 58, 0.3);
}

.undiscovered-box {
  padding: 10px 12px;
  border-radius: 6px;
  background: rgba(15, 12, 9, 0.45);
  border: 1px solid rgba(245, 239, 230, 0.1);
}

.undiscovered-head {
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.72);
  margin-bottom: 6px;
}

.undiscovered-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.undiscovered-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.54);
}

.undiscovered-cat {
  color: rgba(245, 239, 230, 0.4);
  text-align: right;
}

.journal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 22px;
}

.reset-journal-btn {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.64);
  font-size: 0.76rem;
  cursor: pointer;
}

.reset-journal-btn:hover {
  color: #f3d58b;
  text-decoration: underline;
}

.done-btn {
  text-transform: none;
  font-weight: 600;
}

@media (max-width: 540px) {
  .undiscovered-item {
    flex-direction: column;
    gap: 1px;
  }
  .undiscovered-cat {
    text-align: left;
  }
}
</style>
