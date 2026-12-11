export interface CapturedPhotoRecord {
  id: string;
  dataUrl: string;
  thumbnailUrl: string;
  createdAtIso: string;
  locationName: string;
  locationSubtitle: string;
  modeLabel: string;
  width: number;
  height: number;
  fov: number;
  exposure: number;
  apertureFStop: number;
  timeLabel: string;
  weatherLabel: string;
}

const DB_NAME = 'pashupati-explorer-gallery';
const DB_VERSION = 1;
const STORE_NAME = 'photos';
const MAX_STORED_PHOTOS = 36;

// Bounded in-memory fallback when IndexedDB is blocked/unavailable (e.g., private mode)
let memoryFallbackPhotos: CapturedPhotoRecord[] = [];

function openGalleryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAtIso', 'createdAtIso', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function generatePhotoThumbnail(
  dataUrl: string,
  maxWidth = 360,
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 16 / 9;
        const w = Math.min(maxWidth, Math.max(160, img.width));
        const h = Math.max(90, Math.round(w / aspect));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function sanitizePhotoRecord(photo: CapturedPhotoRecord): CapturedPhotoRecord {
  return {
    id: String(photo.id),
    dataUrl: String(photo.dataUrl),
    thumbnailUrl: String(photo.thumbnailUrl),
    createdAtIso: String(photo.createdAtIso),
    locationName: String(photo.locationName),
    locationSubtitle: String(photo.locationSubtitle),
    modeLabel: String(photo.modeLabel),
    width: Number(photo.width) || 1280,
    height: Number(photo.height) || 720,
    fov: Number(photo.fov) || 56,
    exposure: Number(photo.exposure) || 1,
    apertureFStop: Number(photo.apertureFStop) || 4,
    timeLabel: String(photo.timeLabel),
    weatherLabel: String(photo.weatherLabel),
  };
}

export async function listStoredPhotos(): Promise<CapturedPhotoRecord[]> {
  const db = await openGalleryDb();
  if (!db) {
    return [...memoryFallbackPhotos].sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso),
    );
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (rows: CapturedPhotoRecord[]) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      resolve(rows);
    };
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = ((req.result as CapturedPhotoRecord[] | undefined) ?? []).map(
          sanitizePhotoRecord,
        );
        rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        memoryFallbackPhotos = rows.slice(0, MAX_STORED_PHOTOS);
        finish(rows);
      };
      req.onerror = () => finish([...memoryFallbackPhotos]);
      tx.onerror = () => finish([...memoryFallbackPhotos]);
      tx.onabort = () => finish([...memoryFallbackPhotos]);
    } catch {
      finish([...memoryFallbackPhotos]);
    }
  });
}

export async function savePhotoToGallery(
  photo: CapturedPhotoRecord,
): Promise<CapturedPhotoRecord[]> {
  const cleanPhoto = sanitizePhotoRecord(photo);
  memoryFallbackPhotos = [
    cleanPhoto,
    ...memoryFallbackPhotos.filter((p) => p.id !== cleanPhoto.id),
  ].slice(0, MAX_STORED_PHOTOS);

  const db = await openGalleryDb();
  if (!db) {
    return [...memoryFallbackPhotos];
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (rows: CapturedPhotoRecord[]) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      resolve(rows);
    };

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let latestAll: CapturedPhotoRecord[] = [...memoryFallbackPhotos];
      const putReq = store.put(cleanPhoto);
      putReq.onerror = () => {
        // Handled by tx.onerror / fallback
      };
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = ((getAllReq.result as CapturedPhotoRecord[]) ?? [])
          .map(sanitizePhotoRecord)
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        if (all.length > MAX_STORED_PHOTOS) {
          for (const stale of all.slice(MAX_STORED_PHOTOS)) {
            store.delete(stale.id);
          }
        }
        latestAll = all.slice(0, MAX_STORED_PHOTOS);
        memoryFallbackPhotos = latestAll;
      };
      getAllReq.onerror = () => {
        latestAll = [...memoryFallbackPhotos];
      };
      tx.oncomplete = () => finish(latestAll);
      tx.onerror = () => finish([...memoryFallbackPhotos]);
      tx.onabort = () => finish([...memoryFallbackPhotos]);
    } catch {
      finish([...memoryFallbackPhotos]);
    }
  });
}

export async function deletePhotoFromGallery(id: string): Promise<CapturedPhotoRecord[]> {
  memoryFallbackPhotos = memoryFallbackPhotos.filter((p) => p.id !== id);
  const db = await openGalleryDb();
  if (!db) {
    return [...memoryFallbackPhotos];
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (rows: CapturedPhotoRecord[]) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      resolve(rows);
    };
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let latestAll: CapturedPhotoRecord[] = [...memoryFallbackPhotos];
      store.delete(id);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        latestAll = ((getAllReq.result as CapturedPhotoRecord[]) ?? [])
          .map(sanitizePhotoRecord)
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        memoryFallbackPhotos = latestAll;
      };
      tx.oncomplete = () => finish(latestAll);
      tx.onerror = () => finish([...memoryFallbackPhotos]);
      tx.onabort = () => finish([...memoryFallbackPhotos]);
    } catch {
      finish([...memoryFallbackPhotos]);
    }
  });
}

export async function clearPhotoGallery(): Promise<CapturedPhotoRecord[]> {
  memoryFallbackPhotos = [];
  const db = await openGalleryDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve([]);
      };
      tx.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export function downloadPhotoPng(photo: Pick<CapturedPhotoRecord, 'dataUrl' | 'locationName' | 'createdAtIso'>): void {
  if (typeof document === 'undefined') return;
  const slug = photo.locationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'pashupatinath';
  const datePart = photo.createdAtIso.slice(0, 19).replace(/[:T]/g, '-');
  const link = document.createElement('a');
  link.href = photo.dataUrl;
  link.download = `pashupati-${slug}-${datePart}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function burnGuidesIntoDataUrl(
  dataUrl: string,
  guide: string,
  showHorizon: boolean,
  pitchRad: number,
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const w = canvas.width;
        const h = canvas.height;
        ctx.strokeStyle = 'rgba(243, 213, 139, 0.55)';
        ctx.lineWidth = Math.max(1, Math.round(w / 960));

        if (guide === 'thirds') {
          for (const f of [1 / 3, 2 / 3]) {
            ctx.beginPath();
            ctx.moveTo(w * f, 0);
            ctx.lineTo(w * f, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, h * f);
            ctx.lineTo(w, h * f);
            ctx.stroke();
          }
        } else if (guide === 'golden') {
          for (const f of [0.382, 0.618]) {
            ctx.beginPath();
            ctx.moveTo(w * f, 0);
            ctx.lineTo(w * f, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, h * f);
            ctx.lineTo(w, h * f);
            ctx.stroke();
          }
        } else if (guide === 'crosshair') {
          ctx.beginPath();
          ctx.moveTo(w * 0.5 - 24, h * 0.5);
          ctx.lineTo(w * 0.5 + 24, h * 0.5);
          ctx.moveTo(w * 0.5, h * 0.5 - 24);
          ctx.lineTo(w * 0.5, h * 0.5 + 24);
          ctx.stroke();
        } else if (guide === 'safe-frame') {
          ctx.strokeRect(w * 0.08, h * 0.08, w * 0.84, h * 0.84);
        }

        if (showHorizon) {
          const hy = Math.max(h * 0.1, Math.min(h * 0.9, h * 0.5 + (pitchRad / 1.2) * h * 0.35));
          ctx.strokeStyle = 'rgba(245, 239, 230, 0.45)';
          ctx.beginPath();
          ctx.moveTo(w * 0.32, hy);
          ctx.lineTo(w * 0.68, hy);
          ctx.stroke();
        }

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
