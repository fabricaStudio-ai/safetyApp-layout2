import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface SavedAudio {
  id: number;
  blob: Blob;
  timestamp: number;
  synced: boolean;
}

@Injectable({ providedIn: 'root' })
export class AudioStorageService {
  private dbName = 'SafetyAppDB';
  private storeName = 'audios';
  private db: IDBDatabase | null = null;
  private platformId = inject(PLATFORM_ID);

  async initDB(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.db) return;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };
      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id', autoIncrement: true });
        }
      };
    });
  }

  async saveAudio(blob: Blob): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    await this.initDB();
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.add({ blob, timestamp: Date.now(), synced: false });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getAudios(): Promise<SavedAudio[]> {
    if (!isPlatformBrowser(this.platformId)) return [];
    await this.initDB();
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(this.storeName, 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async markAsSynced(id: number): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    await this.initDB();
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const data = getReq.result;
        data.synced = true;
        store.put(data);
        resolve();
      };
      getReq.onerror = () => reject(getReq.error);
    });
  }

  async deleteAudio(id: number): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    await this.initDB();
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}
