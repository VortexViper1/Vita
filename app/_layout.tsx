
import { useEffect, useRef, useState } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "../src/lib/supabase";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { TransitionProvider } from "../src/components/navigation/Transitionprovider";
import { SplashGate } from "../src/components/splash/Splashgate";
import { HealthSyncCoordinator } from "../src/data/HealthSyncCoordinator";
import { recordReminderOpened } from "../src/data/goalReminderFeedback";

function AuthGate() {
  const router = useRouter();
  const segments = useSegments();

  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Prevent recording the same notification response twice.
  const handledResponses = useRef(new Set<string>());

  // Restore authentication session.
  useEffect(() => {
    let alive = true;

    const restoreSession = async () => {
      const minDisplayTime = new Promise<void>((resolve) =>
        setTimeout(resolve, 1200)
      );

      try {
        const [{ data, error }] = await Promise.all([
          supabase.auth.getSession(),
          minDisplayTime,
        ]);

        if (!alive) return;

        if (error) {
          console.error(
            "Could not restore Supabase session:",
            error.message
          );
        }

        setSession(data.session);
      } catch (error) {
        console.error("Failed to restore Supabase session:", error);

        if (alive) setSession(null);
      } finally {
        if (alive) setLoading(false);
      }
    };

    void restoreSession();

    const safetyTimer = setTimeout(() => {
      if (alive) setLoading(false);
    }, 5000);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!alive) return;

      setSession(newSession);
      setLoading(false);
    });

    return () => {
      alive = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  // Track adaptive reminder delivery and user interactions.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    let active = true;

    const handleResponse = (
      response: Notifications.NotificationResponse
    ) => {
      const notification = response.notification;
      const identifier = notification.request.identifier;

      if (handledResponses.current.has(identifier)) return;

      handledResponses.current.add(identifier);

void recordReminderOpened(notification, userId);
7
    };

    // Notification received while app is running.
    const receivedSubscription =
      Notifications.addNotificationReceivedListener((notification) => {
        if (!active) return;

void recordReminderOpened(notification, userId);
      });

    // User taps a notification.
    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        handleResponse
      );

    // Handle notification that launched the app from a closed state.
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (active && response) {
          handleResponse(response);
        }
      })
      .catch((error) => {
        console.error(
          "[Vita AI] Could not retrieve last notification response:",
          error
        );
      });

    return () => {
      active = false;
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [session?.user?.id]);

  // Authentication-based navigation.
  useEffect(() => {
    if (loading) return;

    const group = segments[0];
    if (!group) return;

    const inAuthGroup = group === "(auth)";
    const inTabsGroup = group === "(tabs)";

    if (!session && inTabsGroup) {
      router.replace("/(auth)/welcome");
    } else if (session && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [loading, session, segments, router]);

  return (
    <SplashGate ready={!loading}>
      {loading ? null : (
        <TransitionProvider>
          <HealthSyncCoordinator
            userId={session?.user?.id ?? null}
          />

          <Stack
            screenOptions={{
              headerShown: false,
              animation: "none",
            }}
          />
        </TransitionProvider>
      )}
    </SplashGate>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <StatusBar style="auto" />
      <AuthGate />
    </ThemeProvider>
  );
}
