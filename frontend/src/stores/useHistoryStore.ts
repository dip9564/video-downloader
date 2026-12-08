import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DownloadRequestPayload, JobKind } from '../types/api';

export interface HistoryItem {
  id: string;
  url: string;
  title: string;
  thumbnail?: string | null;
  formatLabel: string;
  kind: JobKind;
  date: string;
  payload?: DownloadRequestPayload;
}

interface HistoryState {
  items: HistoryItem[];
  addItem: (item: Omit<HistoryItem, 'id' | 'date'>) => void;
  removeItem: (id: string) => void;
  clearHistory: () => void;
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item) =>
        set((state) => {
          const entry: HistoryItem = {
            ...item,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            date: new Date().toISOString(),
          };
          return {
            items: [entry, ...state.items].slice(0, 100),
          };
        }),
      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((i) => i.id !== id),
        })),
      clearHistory: () => set({ items: [] }),
    }),
    {
      name: 'grabit-history',
    },
  ),
);
