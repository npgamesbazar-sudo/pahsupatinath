import type {
  HeritageInfoCard,
  InteractableCategory,
  JournalEntryRecord,
  JournalSectionId,
  JournalSummary,
} from '../types/explorer';
import { DISCOVERABLE_CATALOG } from './InteractionRegistry';

export const JOURNAL_STORAGE_KEY = 'pashupati.journal.v1';
export const INTERACTION_SETTINGS_STORAGE_KEY = 'pashupati.interaction.v1';

export interface InteractionAccessibilitySettings {
  interactionDistance: number;
  showInteractionPrompts: boolean;
  interactionSubtitles: boolean;
}

export const DEFAULT_INTERACTION_ACCESSIBILITY: InteractionAccessibilitySettings = {
  interactionDistance: 3.6,
  showInteractionPrompts: true,
  interactionSubtitles: true,
};

export function clampInteractionDistance(dist: number): number {
  if (!Number.isFinite(dist)) return DEFAULT_INTERACTION_ACCESSIBILITY.interactionDistance;
  return Math.max(2.0, Math.min(6.0, Math.round(dist * 10) / 10));
}

export function loadInteractionAccessibilitySettings(
  storage?: Pick<Storage, 'getItem'>,
): InteractionAccessibilitySettings {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return { ...DEFAULT_INTERACTION_ACCESSIBILITY };
    const raw = store.getItem(INTERACTION_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INTERACTION_ACCESSIBILITY };
    const parsed = JSON.parse(raw) as Partial<InteractionAccessibilitySettings>;
    return {
      interactionDistance: clampInteractionDistance(
        parsed.interactionDistance ?? DEFAULT_INTERACTION_ACCESSIBILITY.interactionDistance,
      ),
      showInteractionPrompts:
        typeof parsed.showInteractionPrompts === 'boolean'
          ? parsed.showInteractionPrompts
          : DEFAULT_INTERACTION_ACCESSIBILITY.showInteractionPrompts,
      interactionSubtitles:
        typeof parsed.interactionSubtitles === 'boolean'
          ? parsed.interactionSubtitles
          : DEFAULT_INTERACTION_ACCESSIBILITY.interactionSubtitles,
    };
  } catch {
    return { ...DEFAULT_INTERACTION_ACCESSIBILITY };
  }
}

export function saveInteractionAccessibilitySettings(
  settings: InteractionAccessibilitySettings,
  storage?: Pick<Storage, 'setItem'>,
): InteractionAccessibilitySettings {
  const normalized: InteractionAccessibilitySettings = {
    interactionDistance: clampInteractionDistance(settings.interactionDistance),
    showInteractionPrompts: Boolean(settings.showInteractionPrompts),
    interactionSubtitles: Boolean(settings.interactionSubtitles),
  };
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(INTERACTION_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export interface PersistedJournalPayload {
  version: 1;
  entries: JournalEntryRecord[];
}

export function createJournalSummary(
  entries: ReadonlyArray<JournalEntryRecord>,
  totalCatalogCount = DISCOVERABLE_CATALOG.length,
): JournalSummary {
  const catalogById = new Map(DISCOVERABLE_CATALOG.map((item) => [item.id, item]));
  const totalDiscoverable = Math.max(1, totalCatalogCount);
  const discoveredCount = Math.min(totalDiscoverable, entries.length);
  const completionPercent = Math.min(100, Math.round((discoveredCount / totalDiscoverable) * 100));

  const hydrated = entries.map((entry) => {
    const cat = catalogById.get(entry.id);
    return {
      ...entry,
      card: entry.card ?? cat?.card,
    };
  });

  return {
    totalDiscoverable,
    discoveredCount,
    completionPercent,
    entries: hydrated,
  };
}

export function loadStoredJournalEntries(
  storage?: Pick<Storage, 'getItem'>,
): JournalEntryRecord[] {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(JOURNAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<PersistedJournalPayload>;
    if (!Array.isArray(parsed.entries)) return [];

    const valid: JournalEntryRecord[] = [];
    const seen = new Set<string>();
    for (const item of parsed.entries) {
      if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
      seen.add(item.id);
      valid.push({
        id: item.id,
        section: item.section ?? 'landmarks',
        category: item.category ?? 'plaque',
        title: typeof item.title === 'string' ? item.title : item.id,
        subtitle: typeof item.subtitle === 'string' ? item.subtitle : '',
        discoveredAtIso:
          typeof item.discoveredAtIso === 'string'
            ? item.discoveredAtIso
            : new Date().toISOString(),
        interactionCount:
          typeof item.interactionCount === 'number' && item.interactionCount > 0
            ? item.interactionCount
            : 1,
        card: item.card,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveJournalEntries(
  entries: ReadonlyArray<JournalEntryRecord>,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    const payload: PersistedJournalPayload = {
      version: 1,
      entries: entries.map((e) => ({
        id: e.id,
        section: e.section,
        category: e.category,
        title: e.title,
        subtitle: e.subtitle,
        discoveredAtIso: e.discoveredAtIso,
        interactionCount: e.interactionCount,
        card: e.card,
      })),
    };
    store.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export interface UpsertDiscoveryInput {
  id: string;
  section: JournalSectionId;
  category: InteractableCategory | 'zone';
  title: string;
  subtitle: string;
  card?: HeritageInfoCard;
}

export function recordDiscoveryInList(
  current: ReadonlyArray<JournalEntryRecord>,
  input: UpsertDiscoveryInput,
  nowIso = new Date().toISOString(),
): { next: JournalEntryRecord[]; isNewDiscovery: boolean; entry: JournalEntryRecord } {
  const idx = current.findIndex((e) => e.id === input.id);
  if (idx !== -1) {
    const existing = current[idx];
    const updated: JournalEntryRecord = {
      ...existing,
      title: input.title,
      subtitle: input.subtitle,
      interactionCount: existing.interactionCount + 1,
      card: input.card ?? existing.card,
    };
    const next = [...current];
    next[idx] = updated;
    return { next, isNewDiscovery: false, entry: updated };
  }

  const created: JournalEntryRecord = {
    id: input.id,
    section: input.section,
    category: input.category,
    title: input.title,
    subtitle: input.subtitle,
    discoveredAtIso: nowIso,
    interactionCount: 1,
    card: input.card,
  };
  return {
    next: [created, ...current],
    isNewDiscovery: true,
    entry: created,
  };
}
