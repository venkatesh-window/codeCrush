import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GameSettings, MapDirection, ThemeMode } from '@codecrush/shared';

interface SettingsStoreState extends GameSettings {
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  setMapDirection: (direction: MapDirection) => void;
  setShowLockedHints: (show: boolean) => void;
  resetSettings: () => void;
}

const DEFAULT_SETTINGS: GameSettings = {
  themeMode: 'light',
  soundEnabled: true,
  reducedMotion: false,
  mapDirection: 'top-to-bottom',
  showLockedHints: true,
};

export const useSettingsStore = create<SettingsStoreState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setThemeMode: (themeMode) => set({ themeMode }),
      toggleThemeMode: () =>
        set((state) => ({ themeMode: state.themeMode === 'light' ? 'dark' : 'light' })),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setMapDirection: (mapDirection) => set({ mapDirection }),
      setShowLockedHints: (showLockedHints) => set({ showLockedHints }),
      resetSettings: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'codecrush-settings-v1',
    },
  ),
);
