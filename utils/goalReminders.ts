import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requestNotificationPermission } from "./notifications";

export type GoalProgress = {
  current: number;
  target: number;
};

export type DailyGoals = {
  steps?: GoalProgress;
  hydrationMl?: GoalProgress;
  sleepMinutes?: GoalProgress;
};

type Reminder = {
  key: "steps" | "hydration" | "sleep";
  title: string;
  body: string;
};

function formatNumber(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-IN");
}

function choose<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function buildReminders(goals: DailyGoals): Reminder[] {
  const reminders: Reminder[] = [];

  if (goals.steps && goals.steps.target > 0) {
    const current = Math.max(0, goals.steps.current);
    const target = goals.steps.target;

    if (current < target) {
      const remaining = target - current;
      reminders.push({
        key: "steps",
        ...choose([
          {
            title: "Mama, steps ekkada? 😂",
            body: `Ivvala ${formatNumber(current)} / ${formatNumber(target)} steps ae ayyayi ra! Inka ${formatNumber(remaining)} steps veyyi mama. Let's go! 👟`,
          },
          {
            title: "Orey walking champion! 😜",
            body: `Nee ${formatNumber(target)} steps goal inka complete kaaledu ra. Konchem walk cheyyi mama! 💪`,
          },
          {
            title: "Legs strike lo unnaya enti? 🤣",
            body: `${formatNumber(current)} steps ayyayi mama! Inka ${formatNumber(remaining)} vesi ivala goal finish cheddam. 🔥`,
          },
        ]),
      });
    }
  }

  if (goals.hydrationMl && goals.hydrationMl.target > 0) {
    const current = Math.max(0, goals.hydrationMl.current);
    const target = goals.hydrationMl.target;

    if (current < target) {
      const remaining = target - current;
      reminders.push({
        key: "hydration",
        ...choose([
          {
            title: "Mama, water taagava? 💧😂",
            body: `Ivvala ${formatNumber(current)} ml ae taagavu ra. Nee goal ${formatNumber(target)} ml! Konchem water taagu mama. 💦`,
          },
          {
            title: "Water bottle ninnu miss avuthondi! 🥹",
            body: `Inka ${formatNumber(remaining)} ml hydration goal migilindi mama. Water break teesko! 💧`,
          },
          {
            title: "Orey dehydration hero! 😜",
            body: "Jokes pakkana pettu mama—thirst unte water taagu. Hydration ni kuda care cheddam! 💙",
          },
        ]),
      });
    }
  }

  if (goals.sleepMinutes && goals.sleepMinutes.target > 0) {
    const current = Math.max(0, goals.sleepMinutes.current);
    const target = goals.sleepMinutes.target;

    if (current < target) {
      const remaining = target - current;
      const hours = Math.floor(remaining / 60);
      const minutes = remaining % 60;
      const remainingText = hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;

      reminders.push({
        key: "sleep",
        ...choose([
          {
            title: "Mama, rest kuda important ra! 🌙",
            body: "Nee sleep goal inka complete kaaledu. Avakasam unte konchem early ga paduko mama. 😴",
          },
          {
            title: "Phone ki bye cheppe time aa? 😂",
            body: `Sleep goal ki inka ${remainingText} difference undi mama. Repu fresh ga undalante rest teesko! ✨`,
          },
        ]),
      });
    }
  }

  return reminders;
}

/**
 * Sends immediate local reminders for incomplete goals.
 * This does not create the 2 PM / 7 PM schedule; the Supabase Edge Function
 * and cron job handle those remote reminders when the app is closed.
 */
export async function checkAndSendGoalReminders(goals: DailyGoals): Promise<void> {
  const permissionGranted = await requestNotificationPermission();
  if (!permissionGranted) return;

  const reminders = buildReminders(goals);
  if (reminders.length === 0) return;

  const today = new Date();
  const dateKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  for (const reminder of reminders) {
    const storageKey = `vita-goal-reminder:${dateKey}:${reminder.key}`;
    const alreadySent = await AsyncStorage.getItem(storageKey);
    if (alreadySent === "sent") continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: reminder.title,
        body: reminder.body,
        sound: true,
        data: {
          type: "daily-goal-reminder",
          goal: reminder.key,
          date: dateKey,
        },
      },
      trigger: null,
    });

    await AsyncStorage.setItem(storageKey, "sent");
  }
}
