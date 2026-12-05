import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface NotificationPreferencesState {
  soundEnabled: boolean
  browserNotificationsEnabled: boolean
  setSoundEnabled: (enabled: boolean) => void
  toggleSound: () => void
  setBrowserNotificationsEnabled: (enabled: boolean) => void
  toggleBrowserNotifications: () => void
}

export const useNotificationPreferencesStore = create<NotificationPreferencesState>()(
  persist(
    (set) => ({
      soundEnabled: true,
      browserNotificationsEnabled: true,
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
      setBrowserNotificationsEnabled: (browserNotificationsEnabled) =>
        set({ browserNotificationsEnabled }),
      toggleBrowserNotifications: () =>
        set((state) => ({
          browserNotificationsEnabled: !state.browserNotificationsEnabled,
        })),
    }),
    {
      name: 'gps-notification-preferences',
    },
  ),
)
