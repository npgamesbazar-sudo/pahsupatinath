<script setup lang="ts">
import { computed } from 'vue';
import { formatKeyCodeLabel } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';

const emit = defineEmits<{
  (e: 'interact'): void;
  (e: 'close-card'): void;
}>();

const store = useExplorerStore();

const interactKeyLabel = computed(() =>
  formatKeyCodeLabel(store.settings.keyBindings.interact),
);

const shouldShowWorldPrompt = computed(() => {
  if (!store.settings.showInteractionPrompts) return false;
  if (store.journalOpen) return false;
  if (store.activeHeritageCard || store.activeInfoBoard || store.activeNpcDialogue) return false;
  if (store.player.isSitting) return false;
  return Boolean(store.activeWorldPrompt);
});

const verificationBadge = computed(() => {
  const v = store.activeHeritageCard?.verification;
  if (v === 'osm-verified') {
    return { label: 'OSM Survey Verified', className: 'badge-verified' };
  }
  if (v === 'heritage-approx') {
    return { label: 'Heritage Reconstruction', className: 'badge-approx' };
  }
  return { label: 'Curated Heritage Note', className: 'badge-provisional' };
});
</script>

<template>
  <div class="interaction-ui-root">
    <!-- Optional Accessible Audio & Action Subtitles -->
    <div
      v-if="store.settings.interactionSubtitles && store.activeSubtitle"
      class="subtitle-toast hud-panel"
      role="status"
      aria-live="polite"
      data-testid="interaction-subtitle"
    >
      <span class="subtitle-dot" :class="`tone-${store.activeSubtitle.tone}`" aria-hidden="true" />
      <span>{{ store.activeSubtitle.text }}</span>
    </div>

    <!-- Educational Heritage Information Panel -->
    <section
      v-if="store.activeHeritageCard"
      class="heritage-card hud-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="heritage-card-title"
      data-testid="heritage-info-card"
    >
      <div class="heritage-head">
        <div class="heritage-title-block">
          <div class="heritage-kicker-row">
            <span class="heritage-kicker">{{ store.activeHeritageCard.categoryLabel }}</span>
            <span class="heritage-badge" :class="verificationBadge.className">
              {{ verificationBadge.label }}
            </span>
          </div>
          <h3 id="heritage-card-title" class="heritage-title font-display">
            {{ store.activeHeritageCard.title }}
          </h3>
          <p v-if="store.activeHeritageCard.nepaliTitle" class="heritage-nepali">
            {{ store.activeHeritageCard.nepaliTitle }} · {{ store.activeHeritageCard.subtitle }}
          </p>
          <p v-else class="heritage-nepali">
            {{ store.activeHeritageCard.subtitle }}
          </p>
          <p v-if="store.activeHeritageCard.architecturalClass" class="heritage-arch-class font-mono-tabular">
            {{ store.activeHeritageCard.architecturalClass }}
          </p>
        </div>

        <button
          type="button"
          class="heritage-close-btn"
          aria-label="Close heritage information panel"
          data-testid="close-heritage-card-btn"
          @click="emit('close-card')"
        >
          Close
        </button>
      </div>

      <div class="heritage-diagram-frame" aria-hidden="true">
        <!-- Custom inline SVG architectural schematics (zero external image assets) -->
        <svg
          v-if="store.activeHeritageCard.diagramKind === 'pagoda'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <rect x="28" y="96" width="204" height="12" rx="2" fill="none" stroke="#d4a23a" stroke-width="1.5" />
          <rect x="44" y="84" width="172" height="12" fill="none" stroke="#f5efe6" stroke-opacity="0.55" stroke-width="1.2" />
          <rect x="64" y="60" width="132" height="24" fill="rgba(212, 162, 58, 0.1)" stroke="#f5efe6" stroke-opacity="0.7" stroke-width="1.2" />
          <polygon points="44,60 216,60 192,43 68,43" fill="rgba(212, 162, 58, 0.24)" stroke="#d4a23a" stroke-width="1.5" />
          <rect x="82" y="31" width="96" height="12" fill="none" stroke="#f5efe6" stroke-opacity="0.65" stroke-width="1.2" />
          <polygon points="64,31 196,31 174,17 86,17" fill="rgba(212, 162, 58, 0.32)" stroke="#d4a23a" stroke-width="1.5" />
          <line x1="130" y1="6" x2="130" y2="17" stroke="#f3d58b" stroke-width="2" />
          <circle cx="130" cy="8" r="2.6" fill="#f3d58b" />
          <line x1="68" y1="60" x2="80" y2="74" stroke="#d4a23a" stroke-width="1.2" />
          <line x1="192" y1="60" x2="180" y2="74" stroke="#d4a23a" stroke-width="1.2" />
        </svg>

        <svg
          v-else-if="store.activeHeritageCard.diagramKind === 'bell'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <rect x="48" y="98" width="164" height="10" rx="2" fill="none" stroke="#f5efe6" stroke-opacity="0.55" stroke-width="1.3" />
          <rect x="70" y="24" width="10" height="74" fill="none" stroke="#f5efe6" stroke-opacity="0.65" stroke-width="1.3" />
          <rect x="180" y="24" width="10" height="74" fill="none" stroke="#f5efe6" stroke-opacity="0.65" stroke-width="1.3" />
          <rect x="58" y="16" width="144" height="10" rx="2" fill="rgba(212, 162, 58, 0.2)" stroke="#d4a23a" stroke-width="1.5" />
          <line x1="130" y1="26" x2="130" y2="38" stroke="#d4a23a" stroke-width="2" />
          <path d="M114 40 C114 34, 146 34, 146 40 L156 76 C158 81, 162 84, 165 86 L95 86 C98 84, 102 81, 104 76 Z" fill="rgba(212, 162, 58, 0.28)" stroke="#f3d58b" stroke-width="1.6" />
          <circle cx="130" cy="89" r="4" fill="#d4a23a" />
          <path d="M88 64 Q80 72 88 80" fill="none" stroke="#f3d58b" stroke-opacity="0.55" stroke-width="1.2" />
          <path d="M172 64 Q180 72 172 80" fill="none" stroke="#f3d58b" stroke-opacity="0.55" stroke-width="1.2" />
        </svg>

        <svg
          v-else-if="store.activeHeritageCard.diagramKind === 'wheel'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <polygon points="34,26 226,26 212,15 48,15" fill="rgba(212, 162, 58, 0.22)" stroke="#d4a23a" stroke-width="1.5" />
          <rect x="44" y="26" width="8" height="72" fill="none" stroke="#f5efe6" stroke-opacity="0.6" stroke-width="1.2" />
          <rect x="208" y="26" width="8" height="72" fill="none" stroke="#f5efe6" stroke-opacity="0.6" stroke-width="1.2" />
          <rect x="38" y="96" width="184" height="10" rx="2" fill="none" stroke="#f5efe6" stroke-opacity="0.55" stroke-width="1.2" />
          <g v-for="cx in [74, 102, 130, 158, 186]" :key="cx">
            <line :x1="cx" y1="32" :x2="cx" y2="94" stroke="#d4a23a" stroke-opacity="0.6" stroke-width="1.2" />
            <rect :x="cx - 10" y="42" width="20" height="40" rx="3" fill="rgba(212, 162, 58, 0.25)" stroke="#f3d58b" stroke-width="1.3" />
            <line :x1="cx - 10" y1="53" :x2="cx + 10" y2="53" stroke="#f5efe6" stroke-opacity="0.5" stroke-width="1" />
            <line :x1="cx - 10" y1="71" :x2="cx + 10" y2="71" stroke="#f5efe6" stroke-opacity="0.5" stroke-width="1" />
          </g>
        </svg>

        <svg
          v-else-if="store.activeHeritageCard.diagramKind === 'nandi'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <rect x="52" y="92" width="156" height="14" rx="2" fill="none" stroke="#f5efe6" stroke-opacity="0.6" stroke-width="1.4" />
          <rect x="66" y="80" width="128" height="12" fill="rgba(212, 162, 58, 0.14)" stroke="#d4a23a" stroke-width="1.3" />
          <path d="M88 80 C84 58, 96 48, 118 48 L154 48 C166 48, 174 36, 180 28 C186 30, 192 38, 190 48 C196 52, 196 62, 184 64 L172 64 L168 80 Z" fill="rgba(212, 162, 58, 0.28)" stroke="#f3d58b" stroke-width="1.6" />
          <path d="M174 28 C170 18, 178 14, 184 20" fill="none" stroke="#f3d58b" stroke-width="1.5" />
        </svg>

        <svg
          v-else-if="store.activeHeritageCard.diagramKind === 'ghat'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <polyline points="22,34 62,34 62,50 92,50 92,66 118,66 118,86" fill="none" stroke="#f5efe6" stroke-opacity="0.72" stroke-width="1.5" />
          <polyline points="238,34 198,34 198,50 168,50 168,66 142,66 142,86" fill="none" stroke="#f5efe6" stroke-opacity="0.72" stroke-width="1.5" />
          <path d="M98 70 Q130 46 162 70" fill="none" stroke="#d4a23a" stroke-width="1.8" />
          <path d="M36 96 Q78 88 120 96 T224 96" fill="none" stroke="#6aa5c7" stroke-width="1.8" />
          <path d="M52 104 Q94 97 136 104 T220 104" fill="none" stroke="#6aa5c7" stroke-opacity="0.6" stroke-width="1.3" />
        </svg>

        <svg
          v-else-if="store.activeHeritageCard.diagramKind === 'door'"
          viewBox="0 0 260 116"
          class="heritage-svg"
        >
          <rect x="64" y="98" width="132" height="10" rx="2" fill="none" stroke="#f5efe6" stroke-opacity="0.6" stroke-width="1.3" />
          <rect x="82" y="34" width="96" height="64" fill="rgba(212, 162, 58, 0.14)" stroke="#d4a23a" stroke-width="1.6" />
          <line x1="130" y1="34" x2="130" y2="98" stroke="#f3d58b" stroke-width="1.5" />
          <path d="M74 34 Q130 6 186 34 Z" fill="rgba(212, 162, 58, 0.28)" stroke="#f3d58b" stroke-width="1.5" />
          <circle cx="122" cy="68" r="3" fill="#f3d58b" />
          <circle cx="138" cy="68" r="3" fill="#f3d58b" />
        </svg>

        <svg v-else viewBox="0 0 260 116" class="heritage-svg">
          <rect x="56" y="94" width="148" height="12" rx="2" fill="none" stroke="#f5efe6" stroke-opacity="0.6" stroke-width="1.3" />
          <rect x="86" y="54" width="88" height="40" fill="rgba(212, 162, 58, 0.14)" stroke="#f5efe6" stroke-opacity="0.72" stroke-width="1.3" />
          <path d="M88 54 C88 26, 172 26, 172 54 Z" fill="rgba(212, 162, 58, 0.25)" stroke="#d4a23a" stroke-width="1.5" />
          <line x1="130" y1="14" x2="130" y2="30" stroke="#f3d58b" stroke-width="2" />
          <circle cx="130" cy="14" r="3" fill="#f3d58b" />
        </svg>
      </div>

      <div class="heritage-body">
        <p class="heritage-lead">{{ store.activeHeritageCard.overview }}</p>

        <div class="heritage-detail-grid">
          <div class="heritage-detail">
            <span class="detail-heading">
              {{ store.activeHeritageCard.documentedHistory ? 'Documented History' : 'Cultural & Historical Context' }}
            </span>
            <p>{{ store.activeHeritageCard.documentedHistory ?? store.activeHeritageCard.significance }}</p>
          </div>
          <div class="heritage-detail">
            <span class="detail-heading">Architecture &amp; Craft</span>
            <p>{{ store.activeHeritageCard.architectureNote }}</p>
          </div>
          <div v-if="store.activeHeritageCard.traditionAndLegend" class="heritage-detail">
            <span class="detail-heading">Tradition &amp; Devotion</span>
            <p>{{ store.activeHeritageCard.traditionAndLegend }}</p>
          </div>
          <div
            v-if="store.activeHeritageCard.materialsNote || store.activeHeritageCard.dimensionsNote"
            class="heritage-detail"
          >
            <span class="detail-heading">Materials &amp; Proportions</span>
            <p v-if="store.activeHeritageCard.materialsNote">{{ store.activeHeritageCard.materialsNote }}</p>
            <p v-if="store.activeHeritageCard.dimensionsNote" class="detail-sub">
              {{ store.activeHeritageCard.dimensionsNote }}
            </p>
          </div>
        </div>
      </div>

      <div class="heritage-footer font-mono-tabular">
        <span>{{ store.activeHeritageCard.elevationNote }}</span>
        <span v-if="store.activeHeritageCard.osmRef">{{ store.activeHeritageCard.osmRef }}</span>
      </div>
      <p class="heritage-note">{{ store.activeHeritageCard.heritageNote }}</p>
      <p v-if="store.activeHeritageCard.sourceAttribution" class="heritage-attribution font-mono-tabular">
        Sources: {{ store.activeHeritageCard.sourceAttribution }}
      </p>
    </section>

    <!-- Bottom-Center Focused Interaction Prompt -->
    <div v-else-if="shouldShowWorldPrompt && store.activeWorldPrompt" class="prompt-wrap">
      <button
        type="button"
        class="world-prompt-btn hud-panel"
        :class="{ cooldown: store.activeWorldPrompt.isCooldown }"
        :data-testid="`world-prompt-${store.activeWorldPrompt.kind}`"
        @click="emit('interact')"
      >
        <span class="prompt-key font-mono-tabular">{{ interactKeyLabel }}</span>
        <span class="prompt-text-group">
          <span class="prompt-action">
            {{ store.activeWorldPrompt.actionLabel }}
            <span class="prompt-sep" aria-hidden="true">·</span>
            <span class="prompt-title">{{ store.activeWorldPrompt.title }}</span>
          </span>
          <span class="prompt-meta font-mono-tabular">
            <span>{{ store.activeWorldPrompt.subtitle }}</span>
            <template v-if="store.activeWorldPrompt.distanceM !== undefined">
              <span aria-hidden="true">·</span>
              <span>{{ store.activeWorldPrompt.distanceM.toFixed(1) }}m</span>
            </template>
            <template v-if="store.activeWorldPrompt.isDiscovered">
              <span aria-hidden="true">·</span>
              <span class="discovered-tag">Logged in Journal</span>
            </template>
          </span>
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.interaction-ui-root {
  pointer-events: none;
}

.subtitle-toast {
  position: fixed;
  left: 50%;
  bottom: 132px;
  transform: translateX(-50%);
  z-index: 19;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid rgba(212, 162, 58, 0.38);
  color: #f5efe6;
  font-size: 0.8rem;
  font-weight: 500;
  max-width: min(490px, calc(100vw - 36px));
  text-align: center;
}

.subtitle-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #d4a23a;
}

.subtitle-dot.tone-locked {
  background: #e2845d;
}

.subtitle-dot.tone-journal {
  background: #8fd3a4;
}

.prompt-wrap {
  position: fixed;
  left: 50%;
  bottom: 68px;
  transform: translateX(-50%);
  z-index: 18;
  max-width: min(540px, calc(100vw - 32px));
}

.world-prompt-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 11px;
  padding: 9px 15px;
  border-radius: 6px;
  border: 1px solid rgba(212, 162, 58, 0.56);
  color: #f5efe6;
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms ease, opacity 140ms ease;
}

.world-prompt-btn:hover {
  border-color: rgba(243, 213, 139, 0.92);
}

.world-prompt-btn.cooldown {
  opacity: 0.72;
}

.prompt-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(212, 162, 58, 0.25);
  border: 1px solid rgba(212, 162, 58, 0.72);
  color: #f3d58b;
  font-size: 0.8rem;
  font-weight: 700;
  flex-shrink: 0;
}

.prompt-text-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.prompt-action {
  font-size: 0.86rem;
  font-weight: 600;
  color: #f5efe6;
  line-height: 1.2;
}

.prompt-sep {
  margin: 0 5px;
  color: rgba(245, 239, 230, 0.45);
}

.prompt-title {
  color: #f3d58b;
}

.prompt-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.7rem;
  color: rgba(245, 239, 230, 0.68);
}

.discovered-tag {
  color: #9dd9ad;
  font-weight: 600;
}

.heritage-card {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 26;
  pointer-events: auto;
  width: min(560px, calc(100vw - 32px));
  max-height: min(82vh, 640px);
  overflow-y: auto;
  padding: 18px 20px;
  border-radius: 8px;
  background: rgba(24, 20, 16, 0.96);
  border: 1px solid rgba(212, 162, 58, 0.56);
  color: #f5efe6;
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.55);
}

.heritage-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.heritage-kicker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.heritage-kicker {
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #d4a23a;
}

.heritage-badge {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 3px;
}

.badge-verified {
  background: rgba(114, 179, 131, 0.16);
  border: 1px solid rgba(114, 179, 131, 0.45);
  color: #9dd9ad;
}

.badge-approx {
  background: rgba(212, 162, 58, 0.16);
  border: 1px solid rgba(212, 162, 58, 0.45);
  color: #f3d58b;
}

.badge-provisional {
  background: rgba(245, 239, 230, 0.08);
  border: 1px solid rgba(245, 239, 230, 0.24);
  color: rgba(245, 239, 230, 0.8);
}

.heritage-title {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 600;
  line-height: 1.15;
  color: #f5efe6;
}

.heritage-nepali {
  margin: 4px 0 0;
  font-size: 0.79rem;
  color: rgba(245, 239, 230, 0.72);
}

.heritage-arch-class {
  margin: 3px 0 0;
  font-size: 0.71rem;
  color: #f3d58b;
  letter-spacing: 0.02em;
}

.heritage-close-btn {
  border: 1px solid rgba(245, 239, 230, 0.24);
  border-radius: 4px;
  background: rgba(245, 239, 230, 0.07);
  color: #f5efe6;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 5px 12px;
  cursor: pointer;
  flex-shrink: 0;
}

.heritage-close-btn:hover {
  background: rgba(212, 162, 58, 0.22);
  border-color: rgba(212, 162, 58, 0.7);
}

.heritage-diagram-frame {
  margin: 12px 0;
  padding: 8px 12px;
  border-radius: 6px;
  background: rgba(14, 11, 9, 0.75);
  border: 1px solid rgba(212, 162, 58, 0.22);
}

.heritage-svg {
  display: block;
  width: 100%;
  height: 104px;
}

.heritage-lead {
  margin: 0 0 12px;
  font-size: 0.9rem;
  line-height: 1.5;
  color: rgba(245, 239, 230, 0.94);
}

.heritage-detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 14px;
}

.heritage-detail {
  padding: 9px 11px;
  border-radius: 5px;
  background: rgba(245, 239, 230, 0.04);
  border: 1px solid rgba(245, 239, 230, 0.1);
}

.detail-heading {
  display: block;
  margin-bottom: 4px;
  font-size: 0.72rem;
  font-weight: 600;
  color: #f3d58b;
  letter-spacing: 0.03em;
}

.heritage-detail p {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.44;
  color: rgba(245, 239, 230, 0.84);
}

.heritage-footer {
  margin-top: 12px;
  padding-top: 9px;
  border-top: 1px solid rgba(245, 239, 230, 0.14);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  font-size: 0.73rem;
  color: #d4a23a;
}

.heritage-note {
  margin: 5px 0 0;
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.68);
}

.detail-sub {
  margin-top: 4px !important;
  color: rgba(243, 213, 139, 0.85) !important;
}

.heritage-attribution {
  margin: 4px 0 0;
  font-size: 0.68rem;
  color: rgba(245, 239, 230, 0.56);
}

@media (max-width: 720px) {
  .prompt-wrap {
    bottom: 156px;
    width: calc(100vw - 28px);
    display: flex;
    justify-content: center;
  }
  .world-prompt-btn {
    max-width: 100%;
  }
  .subtitle-toast {
    bottom: 222px;
    width: max-content;
  }
  .heritage-detail-grid {
    grid-template-columns: 1fr;
  }
}
</style>
