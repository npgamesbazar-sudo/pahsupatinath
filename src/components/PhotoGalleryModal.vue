<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CapturedPhotoRecord } from '../camera/PhotoGalleryStorage';
import { useExplorerStore } from '../stores/explorerStore';

const emit = defineEmits<{
  (e: 'enter-photo-mode'): void;
}>();

const store = useExplorerStore();
const selectedPhoto = ref<CapturedPhotoRecord | null>(null);
const confirmClear = ref(false);

watch(
  () => store.galleryOpen,
  (open) => {
    if (open) {
      confirmClear.value = false;
      void store.refreshGallery();
    } else {
      selectedPhoto.value = null;
    }
  },
);

const photoCount = computed(() => store.galleryPhotos.length);

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

async function handleDelete(id: string) {
  await store.deletePhotoFromStore(id);
  if (selectedPhoto.value?.id === id) {
    selectedPhoto.value = null;
  }
}

async function handleClearAll() {
  if (!confirmClear.value) {
    confirmClear.value = true;
    return;
  }
  await store.clearAllGalleryPhotos();
  selectedPhoto.value = null;
  confirmClear.value = false;
}

function handleOpenPhotoMode() {
  store.galleryOpen = false;
  emit('enter-photo-mode');
}
</script>

<template>
  <v-dialog
    v-model="store.galleryOpen"
    max-width="920"
    data-testid="photo-gallery-dialog"
  >
    <v-card class="gallery-card" rounded="md" elevation="14">
      <div class="gallery-header">
        <div>
          <div class="gallery-kicker font-mono-tabular">Pashupatinath Field Archive</div>
          <h2 class="gallery-title font-display">
            Photo Gallery ({{ photoCount }})
          </h2>
        </div>

        <div class="gallery-head-actions">
          <button
            v-if="photoCount > 0"
            type="button"
            class="gal-action-btn"
            data-testid="gallery-clear-btn"
            @click="handleClearAll"
          >
            {{ confirmClear ? 'Confirm Clear All?' : 'Clear All' }}
          </button>

          <button
            type="button"
            class="gal-action-btn gal-action-gold"
            data-testid="gallery-open-photo-btn"
            @click="handleOpenPhotoMode"
          >
            Open Photo Mode
          </button>

          <v-btn
            icon
            variant="text"
            size="small"
            aria-label="Close photo gallery"
            data-testid="gallery-close-btn"
            @click="store.galleryOpen = false"
          >
            <v-icon icon="mdi-close" />
          </v-btn>
        </div>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="gallery-body">
        <div v-if="store.galleryLoading && photoCount === 0" class="gallery-empty">
          Loading saved photographs...
        </div>

        <div v-else-if="photoCount === 0" class="gallery-empty" data-testid="gallery-empty">
          <p class="empty-title font-display">No Captured Photographs Yet</p>
          <p class="empty-copy">
            Open Photography Mode to frame temples, ghats, or Bagmati vistas, adjust optics, and capture high-resolution PNG frames.
          </p>
          <button
            type="button"
            class="gal-action-btn gal-action-gold"
            @click="handleOpenPhotoMode"
          >
            Launch Photography Mode [M]
          </button>
        </div>

        <div v-else class="gallery-grid" data-testid="gallery-grid">
          <article
            v-for="item in store.galleryPhotos"
            :key="item.id"
            class="photo-card"
            :data-testid="`gallery-item-${item.id}`"
          >
            <button
              type="button"
              class="thumb-btn"
              :aria-label="`Inspect photograph at ${item.locationName}`"
              @click="selectedPhoto = item"
            >
              <img
                :src="item.thumbnailUrl || item.dataUrl"
                :alt="item.locationName"
                class="thumb-img"
              />
            </button>

            <div class="card-meta">
              <div class="card-loc">{{ item.locationName }}</div>
              <div class="card-sub font-mono-tabular">
                <span>{{ formatTimestamp(item.createdAtIso) }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ item.width }}×{{ item.height }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ item.fov }}°</span>
              </div>
              <div class="card-actions">
                <button
                  type="button"
                  class="mini-btn"
                  @click="selectedPhoto = item"
                >
                  View
                </button>
                <button
                  type="button"
                  class="mini-btn"
                  @click="store.downloadCapturedPhoto(item)"
                >
                  Download
                </button>
                <button
                  type="button"
                  class="mini-btn mini-btn-del"
                  :data-testid="`gallery-delete-${item.id}`"
                  @click="handleDelete(item.id)"
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Lightbox Viewer -->
      <div
        v-if="selectedPhoto"
        class="lightbox-overlay"
        data-testid="gallery-lightbox"
      >
        <div class="lightbox-card">
          <div class="lightbox-head">
            <div>
              <div class="gallery-kicker font-mono-tabular">
                {{ selectedPhoto.locationName }} · {{ selectedPhoto.modeLabel }}
              </div>
              <h3 class="lightbox-title font-display">{{ selectedPhoto.locationSubtitle }}</h3>
            </div>
            <button
              type="button"
              class="lightbox-close"
              aria-label="Close lightbox"
              @click="selectedPhoto = null"
            >
              ×
            </button>
          </div>

          <div class="lightbox-img-wrap">
            <img :src="selectedPhoto.dataUrl" :alt="selectedPhoto.locationName" class="lightbox-img" />
          </div>

          <div class="lightbox-foot">
            <div class="card-sub font-mono-tabular">
              <span>{{ formatTimestamp(selectedPhoto.createdAtIso) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ selectedPhoto.width }}×{{ selectedPhoto.height }}</span>
              <span aria-hidden="true">·</span>
              <span>FOV {{ selectedPhoto.fov }}°</span>
              <span aria-hidden="true">·</span>
              <span>f/{{ selectedPhoto.apertureFStop.toFixed(1) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ selectedPhoto.timeLabel }} ({{ selectedPhoto.weatherLabel }})</span>
            </div>

            <div class="gallery-head-actions">
              <button
                type="button"
                class="gal-action-btn gal-action-gold"
                @click="store.downloadCapturedPhoto(selectedPhoto)"
              >
                Download PNG
              </button>
              <button
                type="button"
                class="gal-action-btn"
                @click="handleDelete(selectedPhoto.id)"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.gallery-card {
  position: relative;
  background: #1a1612 !important;
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: #f5efe6;
}

.gallery-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 16px 20px 12px;
}

.gallery-kicker {
  font-size: 0.68rem;
  color: #d4a23a;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.gallery-title {
  margin: 2px 0 0;
  font-size: 1.45rem;
  font-weight: 600;
}

.gallery-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gal-action-btn {
  border: 1px solid rgba(245, 239, 230, 0.24);
  background: rgba(12, 10, 8, 0.65);
  color: #f5efe6;
  border-radius: 5px;
  padding: 6px 11px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.gal-action-gold {
  border-color: rgba(212, 162, 58, 0.65);
  background: rgba(212, 162, 58, 0.2);
  color: #f3d58b;
}

.gallery-body {
  padding: 16px 20px 20px;
  max-height: 68vh;
  overflow-y: auto;
}

.gallery-empty {
  text-align: center;
  padding: 36px 20px;
  color: rgba(245, 239, 230, 0.74);
}

.empty-title {
  font-size: 1.2rem;
  color: #f5efe6;
  margin-bottom: 6px;
}

.empty-copy {
  max-width: 440px;
  margin: 0 auto 14px;
  font-size: 0.82rem;
  line-height: 1.45;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
}

.photo-card {
  background: rgba(12, 10, 8, 0.7);
  border: 1px solid rgba(245, 239, 230, 0.14);
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.thumb-btn {
  border: none;
  padding: 0;
  background: #0d0b09;
  cursor: pointer;
  aspect-ratio: 16 / 9;
  overflow: hidden;
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.card-meta {
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.card-loc {
  font-size: 0.82rem;
  font-weight: 600;
  color: #f5efe6;
}

.card-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 0.68rem;
  color: rgba(243, 213, 139, 0.85);
}

.card-actions {
  margin-top: 4px;
  display: flex;
  gap: 6px;
}

.mini-btn {
  border: 1px solid rgba(245, 239, 230, 0.22);
  background: transparent;
  color: #f5efe6;
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 0.69rem;
  cursor: pointer;
}

.mini-btn:hover {
  border-color: #d4a23a;
  color: #f3d58b;
}

.mini-btn-del {
  color: rgba(240, 155, 135, 0.9);
}

.lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(9, 7, 5, 0.88);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.lightbox-card {
  width: min(860px, 100%);
  background: #1a1612;
  border: 1px solid rgba(212, 162, 58, 0.45);
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lightbox-head,
.lightbox-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.lightbox-title {
  margin: 0;
  font-size: 1.1rem;
  color: #f5efe6;
}

.lightbox-close {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.72);
  font-size: 1.4rem;
  cursor: pointer;
}

.lightbox-img-wrap {
  background: #0d0b09;
  border-radius: 6px;
  display: flex;
  justify-content: center;
  align-items: center;
  max-height: 64vh;
  overflow: hidden;
}

.lightbox-img {
  max-width: 100%;
  max-height: 64vh;
  object-fit: contain;
}
</style>
