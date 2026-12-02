import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();

  if (current.granted) {
    await configureAndroidChannel();
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync();
  if (!requested.granted) return false;

  await configureAndroidChannel();
  return true;
}

async function configureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync("goal-reminders", {
    name: "Vīta Goal Reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250, 150, 250],
    // Leave sound unset to use Android's channel default and avoid treating
    // the word "default" as a custom sound asset.
  });
}

export async function sendLocalNotification(
  title: string,
  body: string,
  data: Record<string, string> = {}
): Promise<void> {
  const allowed = await requestNotificationPermission();
  if (!allowed) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data,
    },
    trigger: null,
  });
}
