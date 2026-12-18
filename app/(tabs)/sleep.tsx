import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Keyboard,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Reanimated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { RingHero } from "../../src/components/ui/Ringhero";
import { AsyncView } from "../../src/components/ui/AsyncView";
import { BarChart } from "../../src/components/ui/BarChart";
import Card from "../../src/components/ui/Card";
import { Metric } from "../../src/components/ui/Metric";
import { Section } from "../../src/components/ui/Section";
import { UnavailableState } from "../../src/components/ui/states";

import { formatClock, formatDuration, progressOf } from "../../src/data/format";
import { useSleep } from "../../src/data/hooks";
import { refreshProps } from "../../src/data/resource";
import type { SleepData } from "../../src/data/types";

import { supabase } from "../../src/lib/supabase";
import { useAnimatedKeyboardPadding } from "../../src/lib/Useanimatedkeyboardpadding";
import { withTimeout } from "../../src/lib/Withtimeout";
import { useTheme } from "../../src/theme/ThemeProvider";
import { layout } from "../../src/theme/spacing";

type ManualSleep = {
  id: string;
  sleep_date: string;
  bedtime: string;
  wake_time: string;
  duration_min: number;
  note: string | null;
  source: "manual";
};

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const TARGET_MIN = 480;
const LOAD_TIMEOUT_MS = 15000;

const BED_PRESETS = ["21:30", "22:00", "22:30", "23:00", "00:00"];
const WAKE_PRESETS = ["06:00", "06:30", "07:00", "07:30", "08:00"];

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftedDateString(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

function isValidLocalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

function timeToMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function displayTime(value: string) {
  const minutes = timeToMinutes(value);
  if (minutes === null) return value;
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function calculateDuration(bedtime: string, wakeTime: string) {
  const start = timeToMinutes(bedtime);
  const end = timeToMinutes(wakeTime);
  if (start === null || end === null || start === end) return null;
  return end > start ? end - start : 1440 - start + end;
}

function friendlyDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function useBrand() {
  const { colors, resolvedMode } = useTheme();
  const dark = resolvedMode === "dark";
  return {
    dark,
    bg: dark ? colors.background : "#F7F4EC",
    panel: dark ? "#172923" : "#FFFEFA",
    ink: dark ? "#F4F1E8" : "#10241D",
    soft: dark ? "#A9B5AE" : "#607067",
    line: dark ? "rgba(247,244,236,0.14)" : "rgba(24,61,50,0.14)",
    accent: dark ? "#B7E6CB" : "#183D32",
    gold: colors.amber ?? "#D6B47A",
    danger: colors.red ?? "#C94D4D",
  };
}

// getSession() reads the local session; getUser() makes a network round trip
// to the auth server on every call. Row-level security still enforces ownership.
async function getSessionUser() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user ?? null;
}

async function fetchManualEntries(): Promise<ManualSleep[] | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("manual_sleep_logs")
    .select("id, sleep_date, bedtime, wake_time, duration_min, note, source")
    .order("sleep_date", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as ManualSleep[];
}

type Brand = ReturnType<typeof useBrand>;

// ----------------------------------------------------------------------
// Small UI pieces
// ----------------------------------------------------------------------

// Pressable with a springy press-in/press-out scale. The outer view carries the
// scale (and any entrance animation); the inner Pressable keeps all behaviour.
type ScalePressableProps = Omit<PressableProps, "children" | "style"> & {
  children: React.ReactNode;
  style?: PressableProps["style"];
  outerStyle?: StyleProp<ViewStyle>;
  entering?: React.ComponentProps<typeof Reanimated.View>["entering"];
  scaleTo?: number;
};

function ScalePressable({
  children,
  style,
  outerStyle,
  entering,
  scaleTo = 0.965,
  onPressIn,
  onPressOut,
  ...rest
}: ScalePressableProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Reanimated.View entering={entering} style={[outerStyle, animatedStyle]}>
      <Pressable
        {...rest}
        onPressIn={(event) => {
          if (!reduceMotion) scale.value = withSpring(scaleTo, { damping: 16, stiffness: 320 });
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          if (!reduceMotion) scale.value = withSpring(1, { damping: 12, stiffness: 240 });
          onPressOut?.(event);
        }}
        style={style}
      >
        {children}
      </Pressable>
    </Reanimated.View>
  );
}

// Slow, subtle vertical drift for decorative icons.
function Floating({
  children,
  amplitude = 3,
  duration = 2400,
  delay = 0,
}: {
  children: React.ReactNode;
  amplitude?: number;
  duration?: number;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    y.value = withDelay(
      delay,
      withRepeat(
        withTiming(-amplitude, { duration, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(y);
  }, [amplitude, delay, duration, reduceMotion, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

function RefreshButton({ onPress, color }: { onPress: () => void; color: string }) {
  const reduceMotion = useReducedMotion();
  const rotation = useSharedValue(0);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Pressable
      onPress={() => {
        if (!reduceMotion) {
          rotation.value = withTiming(rotation.value + 360, {
            duration: 700,
            easing: Easing.out(Easing.cubic),
          });
        }
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel="Refresh entries"
      hitSlop={8}
      style={styles.refreshButton}
    >
      <Reanimated.View style={iconStyle}>
        <Ionicons name="refresh-outline" size={15} color={color} />
      </Reanimated.View>
      <Text style={[styles.refreshText, { color }]}>Refresh</Text>
    </Pressable>
  );
}

function GoalBar({
  ratio,
  color,
  track,
  height = 6,
  delay = 0,
}: {
  ratio: number;
  color: string;
  track: string;
  height?: number;
  delay?: number;
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const reduceMotion = useReducedMotion();
  // Starts empty and fills on mount, then follows any later change.
  const progress = useSharedValue(reduceMotion ? pct : 0);
  useEffect(() => {
    progress.value = reduceMotion
      ? pct
      : withDelay(delay, withSpring(pct, { damping: 18, stiffness: 105, mass: 0.8 }));
  }, [delay, pct, progress, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: "hidden" }}>
      <Reanimated.View
        style={[
          { height: "100%", borderRadius: height / 2, backgroundColor: color },
          fillStyle,
        ]}
      />
    </View>
  );
}

function Chip({
  brand,
  label,
  selected,
  onPress,
}: {
  brand: Brand;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const onAccent = brand.dark ? "#10241D" : "#F7F4EC";
  return (
    <ScalePressable
      onPress={onPress}
      scaleTo={0.94}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? brand.accent : brand.bg,
          borderColor: selected ? brand.accent : brand.line,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? onAccent : brand.ink }]}>{label}</Text>
    </ScalePressable>
  );
}

function StatTile({
  brand,
  icon,
  label,
  value,
  index = 0,
}: {
  brand: Brand;
  icon: IconName;
  label: string;
  value: string;
  index?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Reanimated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(index * 80).duration(480).springify().damping(17)
      }
      style={[styles.statTile, { backgroundColor: brand.panel, borderColor: brand.line }]}
    >
      <Ionicons name={icon} size={16} color={brand.accent} />
      <Text style={[styles.statValue, { color: brand.ink }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: brand.soft }]} numberOfLines={1}>
        {label}
      </Text>
    </Reanimated.View>
  );
}

function Toast({ message, brand }: { message: string; brand: Brand }) {
  const reduceMotion = useReducedMotion();
  const onAccent = brand.dark ? "#10241D" : "#F7F4EC";

  return (
    <Reanimated.View
      pointerEvents="none"
      entering={
        reduceMotion ? undefined : FadeInDown.duration(480).springify().damping(14)
      }
      exiting={reduceMotion ? undefined : FadeOutUp.duration(240)}
      style={styles.toastWrap}
    >
      <View style={[styles.toast, { backgroundColor: brand.accent }]}>
        <Reanimated.View
          entering={
            reduceMotion ? undefined : ZoomIn.delay(180).duration(420).springify().damping(10)
          }
        >
          <Ionicons name="checkmark-circle" size={18} color={onAccent} />
        </Reanimated.View>
        <Text style={[styles.toastText, { color: onAccent }]}>{message}</Text>
      </View>
    </Reanimated.View>
  );
}

// ----------------------------------------------------------------------
// Screen
// ----------------------------------------------------------------------

export default function SleepScreen() {
  const sleep = useSleep();
  const brand = useBrand();
  const reduceMotion = useReducedMotion();
  const [manualEntries, setManualEntries] = useState<ManualSleep[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [sleepDate, setSleepDate] = useState(localDateString());
  const [bedtime, setBedtime] = useState("23:00");
  const [wakeTime, setWakeTime] = useState("07:00");
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ManualSleep | null>(null);
  const [deleting, setDeleting] = useState(false);

  const mounted = useRef(true);
  const loadId = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const duration = useMemo(
    () => calculateDuration(bedtime, wakeTime),
    [bedtime, wakeTime],
  );

  const showToast = useCallback((message: string) => {
    setSuccessMessage(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSuccessMessage(null), 3500);
  }, []);

  // Only the latest request may update state. `silent` reloads (after a save)
  // don't bring the loading spinner back.
  const loadManualEntries = useCallback(async (silent = false) => {
    const id = ++loadId.current;
    if (!silent) {
      setLoadingEntries(true);
      setErrorMessage(null);
    }

    try {
      const rows = await withTimeout(fetchManualEntries(), LOAD_TIMEOUT_MS);
      if (!mounted.current || id !== loadId.current) return;
      if (rows === null) {
        setManualEntries([]);
        setErrorMessage("Sign in to save and view your manual sleep entries.");
        return;
      }
      setManualEntries(rows);
    } catch (error) {
      if (!mounted.current || id !== loadId.current) return;
      console.error("Unable to load manual sleep logs:", error);
      setErrorMessage(
        "Manual sleep history could not be loaded. Check your connection and that the manual_sleep_logs table and its RLS policies are set up.",
      );
    } finally {
      if (mounted.current && id === loadId.current) setLoadingEntries(false);
    }
  }, []);

  useEffect(() => {
    void loadManualEntries();
  }, [loadManualEntries]);

  const saveManualSleep = useCallback(async () => {
    Keyboard.dismiss();
    setErrorMessage(null);

    if (savingRef.current) return;

    const validDate = isValidLocalDate(sleepDate);
    const calculated = calculateDuration(bedtime, wakeTime);

    if (!validDate) {
      setErrorMessage("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    if (timeToMinutes(bedtime) === null || timeToMinutes(wakeTime) === null) {
      setErrorMessage("Enter bedtime and wake-up time in 24-hour HH:MM format.");
      return;
    }
    if (calculated === null || calculated < 1 || calculated > 960) {
      setErrorMessage("Check the times. Sleep duration must be between 1 minute and 16 hours.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const user = await getSessionUser();
      if (!user) {
        setErrorMessage("Please sign in before saving sleep.");
        return;
      }

      // Store the times as local wall-clock values for the selected sleep date.
      // If bedtime is after midnight relative to the wake time, the wake date is next day.
      const start = new Date(`${sleepDate}T${bedtime}:00`);
      const wakeDate = new Date(start);
      if (timeToMinutes(wakeTime)! <= timeToMinutes(bedtime)!) {
        wakeDate.setDate(wakeDate.getDate() + 1);
      }
      const [wakeHour, wakeMinute] = wakeTime.split(":").map(Number);
      wakeDate.setHours(wakeHour, wakeMinute, 0, 0);

      const { error } = await supabase.from("manual_sleep_logs").insert({
        user_id: user.id,
        sleep_date: sleepDate,
        bedtime: start.toISOString(),
        wake_time: wakeDate.toISOString(),
        duration_min: calculated,
        note: note.trim() || null,
        source: "manual",
      });
      if (error) throw error;

      setShowForm(false);
      setNote("");
      setSleepDate(localDateString());
      setBedtime("23:00");
      setWakeTime("07:00");
      showToast(`${formatDuration(calculated)} of sleep added to your history.`);
      // Reload in the background instead of making the user wait for it.
      void loadManualEntries(true);
    } catch (error) {
      console.error("Unable to save manual sleep:", error);
      setErrorMessage(
        "Could not save sleep. Confirm the SQL setup has been run and try again.",
      );
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [bedtime, wakeTime, sleepDate, note, loadManualEntries, showToast]);

  const deleteManualSleep = useCallback((entry: ManualSleep) => {
    setErrorMessage(null);
    setPendingDelete(entry);
  }, []);

  const confirmDeleteSleep = useCallback(async () => {
    if (!pendingDelete || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setErrorMessage(null);
    try {
      const user = await getSessionUser();
      if (!user) {
        setErrorMessage("Please sign in to delete this entry.");
        setPendingDelete(null);
        return;
      }
      const { error, count } = await supabase
        .from("manual_sleep_logs")
        .delete({ count: "exact" })
        .eq("id", pendingDelete.id)
        .eq("user_id", user.id);
      if (error) throw error;
      if (count === 0) {
        void loadManualEntries(true);
        setErrorMessage("This entry was not deleted. Check the DELETE policy for manual_sleep_logs in Supabase.");
        return;
      }
      setManualEntries((current) => current.filter((item) => item.id !== pendingDelete.id));
      showToast("Sleep entry deleted.");
    } catch (error) {
      console.error("Unable to delete sleep entry:", error);
      setErrorMessage("Could not delete this entry. Check your connection and the manual_sleep_logs DELETE policy.");
    } finally {
      deletingRef.current = false;
      if (mounted.current) {
        setPendingDelete(null);
        setDeleting(false);
      }
    }
  }, [pendingDelete, loadManualEntries, showToast]);

  // Props shared by both render paths below.
  const contentProps: Omit<SleepContentProps, "data"> = {
    brand,
    manualEntries,
    loadingEntries,
    showForm,
    setShowForm,
    sleepDate,
    setSleepDate,
    bedtime,
    setBedtime,
    wakeTime,
    setWakeTime,
    note,
    setNote,
    duration,
    saving,
    errorMessage,
    onSave: saveManualSleep,
    onDelete: deleteManualSleep,
    onRefreshManual: loadManualEntries,
  };

  return (
    <TabScreen title="Sleep" subtitle="REST & RECOVERY" {...refreshProps(sleep)}>
      <AsyncView
        resource={sleep}
        unavailable={
          <>
            <UnavailableState description="Connect your health source to see synced sleep data, or add a sleep session manually below." />
            {/* Manual journal stays usable even when synced data is unavailable. */}
            <SleepContent {...contentProps} />
          </>
        }
      >
        {(data) => <SleepContent data={data} {...contentProps} />}
      </AsyncView>

      {successMessage ? <Toast key={successMessage} message={successMessage} brand={brand} /> : null}

      <Modal
        visible={pendingDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setPendingDelete(null)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <Reanimated.View
            entering={
              reduceMotion ? undefined : ZoomIn.duration(320).springify().damping(18)
            }
            style={[styles.confirmCard, { backgroundColor: brand.panel, borderColor: brand.line }]}
          >
            <Reanimated.View
              entering={
                reduceMotion
                  ? undefined
                  : ZoomIn.delay(90).duration(420).springify().damping(10)
              }
              style={[styles.modalIcon, { backgroundColor: brand.dark ? "rgba(201,77,77,0.16)" : "#FBE9E5" }]}
            >
              <Ionicons name="trash-outline" size={22} color={brand.danger} />
            </Reanimated.View>
            <Reanimated.Text
              entering={reduceMotion ? undefined : FadeInDown.delay(140).duration(380)}
              style={[styles.confirmTitle, { color: brand.ink }]}
            >
              Delete this night?
            </Reanimated.Text>
            <Reanimated.Text
              entering={reduceMotion ? undefined : FadeInDown.delay(200).duration(380)}
              style={[styles.confirmDescription, { color: brand.soft }]}
            >
              {pendingDelete
                ? `${friendlyDate(pendingDelete.sleep_date)} · ${formatDuration(pendingDelete.duration_min)} of sleep`
                : "This entry will be removed from your history."}
            </Reanimated.Text>
            <Reanimated.Text
              entering={reduceMotion ? undefined : FadeIn.delay(260).duration(420)}
              style={[styles.confirmHint, { color: brand.soft }]}
            >
              You can't undo this.
            </Reanimated.Text>
            <Reanimated.View
              entering={reduceMotion ? undefined : FadeInUp.delay(300).duration(420)}
              style={styles.modalActions}
            >
              <ScalePressable
                disabled={deleting}
                onPress={() => setPendingDelete(null)}
                outerStyle={styles.modalButtonWrap}
                style={({ pressed }) => [styles.modalButton, styles.cancelButton, { borderColor: brand.line, opacity: pressed ? 0.75 : 1 }]}
              >
                <Text style={[styles.modalButtonText, { color: brand.ink }]}>Cancel</Text>
              </ScalePressable>
              <ScalePressable
                disabled={deleting}
                onPress={() => void confirmDeleteSleep()}
                outerStyle={styles.modalButtonWrap}
                style={({ pressed }) => [styles.modalButton, { backgroundColor: brand.danger, opacity: deleting ? 0.65 : pressed ? 0.82 : 1 }]}
              >
                {deleting ? <ActivityIndicator color="#FFFFFF" /> : null}
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>{deleting ? "Deleting..." : "Delete"}</Text>
              </ScalePressable>
            </Reanimated.View>
          </Reanimated.View>
        </View>
      </Modal>
    </TabScreen>
  );
}

type SleepContentProps = {
  data?: SleepData;
  brand: Brand;
  manualEntries: ManualSleep[];
  loadingEntries: boolean;
  showForm: boolean;
  setShowForm: (value: boolean) => void;
  sleepDate: string;
  setSleepDate: (value: string) => void;
  bedtime: string;
  setBedtime: (value: string) => void;
  wakeTime: string;
  setWakeTime: (value: string) => void;
  note: string;
  setNote: (value: string) => void;
  duration: number | null;
  saving: boolean;
  errorMessage: string | null;
  onSave: () => void;
  onDelete: (entry: ManualSleep) => void;
  onRefreshManual: () => Promise<void>;
};

function SleepContent({
  data,
  brand,
  manualEntries,
  loadingEntries,
  showForm,
  setShowForm,
  sleepDate,
  setSleepDate,
  bedtime,
  setBedtime,
  wakeTime,
  setWakeTime,
  note,
  setNote,
  duration,
  saving,
  errorMessage,
  onSave,
  onDelete,
  onRefreshManual,
}: SleepContentProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const reveal = (delay = 0) =>
    reduceMotion ? undefined : FadeInDown.delay(delay).duration(620).springify().damping(19);
  const rowReveal = (index: number) =>
    reduceMotion ? undefined : FadeInUp.delay(Math.min(index, 7) * 55).duration(480).springify().damping(20);
  // Staggered entrance for the add-sleep sheet's fields each time it opens.
  const sheetReveal = (index: number) =>
    reduceMotion ? undefined : FadeInDown.delay(140 + index * 45).duration(420);
  // Sheet padding glides with the keyboard instead of jumping to its height.
  const sheetPadding = useAnimatedKeyboardPadding(insets.bottom + 16, 16);
  const target = data?.targetMin ?? TARGET_MIN;
  const onAccent = brand.dark ? "#10241D" : "#F7F4EC";
  const errorBg = brand.dark ? "rgba(201,77,77,0.16)" : "#FBE9E5";

  // Picker state lives here because only this component uses it.
  const [activePicker, setActivePicker] = useState<"date" | "bedtime" | "wakeTime" | null>(null);
  const [pickerValue, setPickerValue] = useState(new Date());

  // Manual sleep entries and Health Connect sessions are stored separately.
  // Use whichever session has the most recent wake-up timestamp for the hero
  // summary, so a newly saved manual entry updates the ring and both time tiles
  // without allowing an older manual log to replace newer synced health data.
  const latestManualEntry = useMemo(() => {
    return manualEntries.reduce<ManualSleep | null>((latest, entry) => {
      const entryWake = new Date(entry.wake_time).getTime();
      if (!Number.isFinite(entryWake)) return latest;
      if (!latest) return entry;
      const latestWake = new Date(latest.wake_time).getTime();
      return entryWake > latestWake ? entry : latest;
    }, null);
  }, [manualEntries]);

  const syncedWakeTimestamp = data?.wakeTime
    ? new Date(data.wakeTime).getTime()
    : Number.NaN;
  const manualWakeTimestamp = latestManualEntry
    ? new Date(latestManualEntry.wake_time).getTime()
    : Number.NaN;
  const manualIsLatest =
    latestManualEntry !== null &&
    Number.isFinite(manualWakeTimestamp) &&
    (!Number.isFinite(syncedWakeTimestamp) || manualWakeTimestamp > syncedWakeTimestamp);

  const summaryData: SleepData | undefined = manualIsLatest && latestManualEntry
    ? {
        durationMin: Number(latestManualEntry.duration_min),
        targetMin: target,
        bedtime: latestManualEntry.bedtime,
        wakeTime: latestManualEntry.wake_time,
        // Manual logs do not contain a measured sleep score or stage breakdown.
        week: data?.week,
      }
    : data;

  const stages = summaryData?.stages
    ? [
        { label: "Deep", minutes: summaryData.stages.deepMin, color: brand.dark ? "#9FA8FF" : "#534AB7" },
        { label: "REM", minutes: summaryData.stages.remMin, color: brand.dark ? "#B7E6CB" : "#6FAD91" },
        { label: "Light", minutes: summaryData.stages.lightMin, color: brand.dark ? "#D6B47A" : "#A8CDB9" },
        ...(summaryData.stages.awakeMin !== undefined
          ? [{ label: "Awake", minutes: summaryData.stages.awakeMin, color: brand.dark ? "#D5A0A0" : "#C97970" }]
          : []),
      ].filter((stage) => Number.isFinite(stage.minutes) && stage.minutes >= 0)
    : [];

  // Quick stats for the journal (newest 7 manual entries).
  const stats = useMemo(() => {
    const recent = manualEntries.slice(0, 7).map((e) => Number(e.duration_min)).filter(Number.isFinite);
    if (recent.length === 0) return null;
    const total = recent.reduce((sum, n) => sum + n, 0);
    return {
      average: Math.round(total / recent.length),
      best: Math.max(...recent),
      atGoal: recent.filter((n) => n >= target).length,
      count: recent.length,
    };
  }, [manualEntries, target]);

  const goalRatio = summaryData ? summaryData.durationMin / target : 0;
  const goalReached = goalRatio >= 1;

  const openDatePicker = () => {
    const parsed = isValidLocalDate(sleepDate)
      ? new Date(`${sleepDate}T12:00:00`)
      : new Date();
    setPickerValue(parsed);
    setActivePicker("date");
  };

  const openTimePicker = (kind: "bedtime" | "wakeTime") => {
    const value = kind === "bedtime" ? bedtime : wakeTime;
    const [hours, minutes] = value.split(":").map(Number);
    const selected = new Date();
    selected.setHours(hours || 0, minutes || 0, 0, 0);
    setPickerValue(selected);
    setActivePicker(kind);
  };

  const handlePickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed") {
      if (Platform.OS === "android") setActivePicker(null);
      return;
    }
    if (!selected) return;

    setPickerValue(selected);
    if (activePicker === "date") {
      setSleepDate(localDateString(selected));
    } else {
      const value = `${String(selected.getHours()).padStart(2, "0")}:${String(selected.getMinutes()).padStart(2, "0")}`;
      if (activePicker === "bedtime") setBedtime(value);
      if (activePicker === "wakeTime") setWakeTime(value);
    }
    if (Platform.OS === "android") setActivePicker(null);
  };

  const closeForm = () => {
    if (saving) return;
    setActivePicker(null);
    Keyboard.dismiss();
    setShowForm(false);
  };

  const today = localDateString();
  const yesterday = shiftedDateString(-1);
  const durationLabel = duration === null ? "Check your times" : formatDuration(duration);

  return (
    <>
      {summaryData ? (
        <Reanimated.View entering={reveal(0)} layout={LinearTransition.springify()}>
          <RingHero
            rings={[
              {
                label: "Time asleep",
                value: formatDuration(summaryData.durationMin),
                color: brand.dark ? "#9FA8FF" : "#534AB7",
                progress: progressOf(summaryData.durationMin, target),
              },
              ...(summaryData.score !== undefined
                ? [{
                    label: "Sleep score",
                    value: String(summaryData.score),
                    color: brand.dark ? "#B7E6CB" : "#6FAD91",
                    progress: summaryData.score / 100,
                  }]
                : []),
            ]}
          />

          <View style={styles.summaryRow}>
            <Reanimated.View
              entering={
                reduceMotion ? undefined : FadeInDown.delay(120).duration(520).springify().damping(18)
              }
              style={styles.summaryCell}
            >
              <Metric
                tile
                square
                size="small"
                label="Bedtime"
                accent={brand.dark ? "#9FA8FF" : "#534AB7"}
                icon={<Ionicons name="moon-outline" size={16} color={brand.dark ? "#9FA8FF" : "#534AB7"} />}
                value={summaryData.bedtime ? formatClock(summaryData.bedtime) : "—"}
              />
            </Reanimated.View>
            <Reanimated.View
              entering={
                reduceMotion ? undefined : FadeInDown.delay(200).duration(520).springify().damping(18)
              }
              style={styles.summaryCell}
            >
              <Metric
                tile
                square
                size="small"
                label="Wake-up"
                accent={brand.dark ? "#B7E6CB" : "#6FAD91"}
                icon={<Ionicons name="sunny-outline" size={16} color={brand.dark ? "#B7E6CB" : "#6FAD91"} />}
                value={summaryData.wakeTime ? formatClock(summaryData.wakeTime) : "—"}
              />
            </Reanimated.View>
          </View>

          <Reanimated.View
            entering={
              reduceMotion ? undefined : FadeInDown.delay(280).duration(560).springify().damping(18)
            }
            style={[styles.goalCard, { backgroundColor: brand.panel, borderColor: brand.line }]}
          >
            <View style={styles.goalTop}>
              <View style={styles.goalTitleRow}>
                <Reanimated.View
                  key={goalReached ? "reached" : "pending"}
                  entering={
                    reduceMotion ? undefined : ZoomIn.duration(420).springify().damping(10)
                  }
                >
                  <Ionicons
                    name={goalReached ? "checkmark-circle" : "flag-outline"}
                    size={18}
                    color={goalReached ? brand.accent : brand.soft}
                  />
                </Reanimated.View>
                <Text style={[styles.goalTitle, { color: brand.ink }]}>Sleep goal</Text>
              </View>
              <Text style={[styles.goalValue, { color: brand.ink }]}>
                {formatDuration(summaryData.durationMin)}
                <Text style={{ color: brand.soft, fontWeight: "500" }}> / {formatDuration(target)}</Text>
              </Text>
            </View>
            <GoalBar
              ratio={goalRatio}
              color={goalReached ? brand.accent : brand.gold}
              track={brand.line}
              height={8}
              delay={420}
            />
            <Text style={[styles.bodyText, { color: brand.soft }]}>
              {goalReached
                ? "You hit your goal."
                : `${formatDuration(Math.max(target - summaryData.durationMin, 0))} short of your goal.`}
            </Text>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}

      <Reanimated.View entering={reveal(100)} layout={LinearTransition.springify()} style={[styles.manualHero, { backgroundColor: brand.panel, borderColor: brand.line }]}>
        <View style={styles.manualHeroTop}>
          <View style={[styles.heroBadge, { backgroundColor: brand.dark ? "rgba(183,230,203,0.12)" : "rgba(24,61,50,0.08)" }]}>
            <Floating amplitude={2.5} duration={2200}>
              <Ionicons name="moon-outline" size={22} color={brand.accent} />
            </Floating>
          </View>
          <View style={styles.manualHeroText}>
            <Text style={[styles.eyebrow, { color: brand.soft }]}>YOUR SLEEP JOURNAL</Text>
            <Text style={[styles.manualTitle, { color: brand.ink }]}>Add a night manually</Text>
          </View>
        </View>
        <Text style={[styles.bodyText, { color: brand.soft }]}>
          No watch? Enter when you went to bed and when you woke up. Anthrop works out the rest.
        </Text>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel="Add a sleep entry manually"
          onPress={() => setShowForm(true)}
          scaleTo={0.97}
          outerStyle={styles.addButtonWrap}
          style={({ pressed }) => [
            styles.addButton,
            { backgroundColor: brand.accent, opacity: pressed ? 0.82 : 1 },
          ]}
        >
          <Ionicons name="add" size={18} color={onAccent} />
          <Text style={[styles.addButtonText, { color: onAccent }]}>Add sleep</Text>
        </ScalePressable>
      </Reanimated.View>

      {/* Add-sleep sheet: glides up with the keyboard so inputs are never covered */}
      <Modal
        visible={showForm}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
        statusBarTranslucent
      >
        <View style={styles.sheetRoot}>
          <Pressable style={styles.sheetBackdrop} onPress={closeForm} accessibilityLabel="Close" />
          <Animated.View
            style={[
              styles.sheet,
              {
                backgroundColor: brand.panel,
                borderColor: brand.line,
                maxHeight: height - insets.top - 12,
                paddingBottom: sheetPadding,
              },
            ]}
          >
            <View style={[styles.grabber, { backgroundColor: brand.line }]} />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetContent}
            >
              <Reanimated.View entering={sheetReveal(0)} style={styles.sheetHead}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.manualTitle, { color: brand.ink }]}>Add sleep</Text>
                  <Text style={[styles.bodyText, { color: brand.soft }]}>When did you sleep, and for how long?</Text>
                </View>
                <ScalePressable
                  onPress={closeForm}
                  hitSlop={10}
                  scaleTo={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={[styles.closeButton, { backgroundColor: brand.bg, borderColor: brand.line }]}
                >
                  <Ionicons name="close" size={18} color={brand.ink} />
                </ScalePressable>
              </Reanimated.View>

              <Reanimated.Text entering={sheetReveal(1)} style={[styles.fieldLabel, { color: brand.ink }]}>Sleep date</Reanimated.Text>
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={`Choose sleep date, currently ${friendlyDate(sleepDate)}`}
                onPress={openDatePicker}
                scaleTo={0.98}
                entering={sheetReveal(2)}
                style={({ pressed }) => [styles.pickerButton, { backgroundColor: brand.bg, borderColor: brand.line, opacity: pressed ? 0.78 : 1 }]}
              >
                <View style={[styles.pickerButtonIcon, { backgroundColor: brand.dark ? "rgba(183,230,203,0.12)" : "rgba(24,61,50,0.08)" }]}>
                  <Ionicons name="calendar-outline" size={19} color={brand.accent} />
                </View>
                <View style={styles.pickerButtonCopy}>
                  <Text style={[styles.pickerCaption, { color: brand.soft }]}>DATE</Text>
                  <Text style={[styles.pickerValue, { color: brand.ink }]}>{friendlyDate(sleepDate)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={brand.soft} />
              </ScalePressable>
              <Reanimated.View entering={sheetReveal(3)} style={styles.chipRow}>
                <Chip brand={brand} label="Today" selected={sleepDate === today} onPress={() => setSleepDate(today)} />
                <Chip brand={brand} label="Yesterday" selected={sleepDate === yesterday} onPress={() => setSleepDate(yesterday)} />
              </Reanimated.View>

              <Reanimated.View entering={sheetReveal(4)} style={styles.timeRow}>
                <View style={styles.timeField}>
                  <Text style={[styles.fieldLabel, { color: brand.ink }]}>Bedtime</Text>
                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose bedtime, currently ${bedtime}`}
                    onPress={() => openTimePicker("bedtime")}
                    scaleTo={0.97}
                    style={({ pressed }) => [styles.timePickerButton, { backgroundColor: brand.bg, borderColor: brand.line, opacity: pressed ? 0.78 : 1 }]}
                  >
                    <Ionicons name="moon-outline" size={20} color={brand.dark ? "#9FA8FF" : "#534AB7"} />
                    <Reanimated.Text
                      key={bedtime}
                      entering={reduceMotion ? undefined : FadeIn.duration(220)}
                      style={[styles.timePickerValue, { color: brand.ink }]}
                    >
                      {displayTime(bedtime)}
                    </Reanimated.Text>
                    <Text style={[styles.timePickerHint, { color: brand.soft }]}>Tap to change</Text>
                  </ScalePressable>
                </View>
                <View style={styles.timeField}>
                  <Text style={[styles.fieldLabel, { color: brand.ink }]}>Wake-up</Text>
                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose wake-up time, currently ${wakeTime}`}
                    onPress={() => openTimePicker("wakeTime")}
                    scaleTo={0.97}
                    style={({ pressed }) => [styles.timePickerButton, { backgroundColor: brand.bg, borderColor: brand.line, opacity: pressed ? 0.78 : 1 }]}
                  >
                    <Ionicons name="sunny-outline" size={20} color={brand.dark ? "#B7E6CB" : "#6FAD91"} />
                    <Reanimated.Text
                      key={wakeTime}
                      entering={reduceMotion ? undefined : FadeIn.duration(220)}
                      style={[styles.timePickerValue, { color: brand.ink }]}
                    >
                      {displayTime(wakeTime)}
                    </Reanimated.Text>
                    <Text style={[styles.timePickerHint, { color: brand.soft }]}>Tap to change</Text>
                  </ScalePressable>
                </View>
              </Reanimated.View>

              {activePicker ? (
                <Reanimated.View
                  entering={reduceMotion ? undefined : ZoomIn.duration(220)}
                  exiting={reduceMotion ? undefined : FadeOut.duration(140)}
                  style={[styles.pickerPanel, { backgroundColor: brand.bg, borderColor: brand.line }]}
                >
                  <View style={styles.pickerPanelHeader}>
                    <Text style={[styles.pickerPanelTitle, { color: brand.ink }]}>
                      {activePicker === "date" ? "Choose sleep date" : activePicker === "bedtime" ? "Set bedtime" : "Set wake-up time"}
                    </Text>
                    {Platform.OS === "ios" ? (
                      <Pressable onPress={() => setActivePicker(null)} accessibilityRole="button">
                        <Text style={[styles.pickerDone, { color: brand.accent }]}>Done</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <DateTimePicker
                    value={pickerValue}
                    mode={activePicker === "date" ? "date" : "time"}
                    display={Platform.OS === "ios" ? "spinner" : activePicker === "date" ? "calendar" : "clock"}
                    onChange={handlePickerChange}
                    themeVariant={brand.dark ? "dark" : "light"}
                    accentColor={brand.accent}
                    style={styles.nativePicker}
                  />
                </Reanimated.View>
              ) : null}

              <Reanimated.Text entering={sheetReveal(5)} style={[styles.fieldLabel, { color: brand.ink }]}>Usual bedtime</Reanimated.Text>
              <Reanimated.View entering={sheetReveal(6)} style={styles.chipRow}>
                {BED_PRESETS.map((time) => (
                  <Chip key={time} brand={brand} label={displayTime(time)} selected={bedtime === time} onPress={() => setBedtime(time)} />
                ))}
              </Reanimated.View>

              <Reanimated.Text entering={sheetReveal(7)} style={[styles.fieldLabel, { color: brand.ink }]}>Usual wake-up</Reanimated.Text>
              <Reanimated.View entering={sheetReveal(8)} style={styles.chipRow}>
                {WAKE_PRESETS.map((time) => (
                  <Chip key={time} brand={brand} label={displayTime(time)} selected={wakeTime === time} onPress={() => setWakeTime(time)} />
                ))}
              </Reanimated.View>

              <Reanimated.Text entering={sheetReveal(9)} style={[styles.fieldLabel, { color: brand.ink }]}>Note (optional)</Reanimated.Text>
              <Reanimated.View entering={sheetReveal(10)}>
                <TextInput
                  accessibilityLabel="Optional sleep note"
                  value={note}
                  onChangeText={setNote}
                  placeholder="e.g. Woke up once during the night"
                  placeholderTextColor={brand.soft}
                  multiline
                  maxLength={300}
                  style={[styles.input, styles.noteInput, { color: brand.ink, borderColor: brand.line, backgroundColor: brand.bg }]}
                />
              </Reanimated.View>

              <Reanimated.View
                entering={sheetReveal(11)}
                layout={LinearTransition.springify()}
                style={[styles.durationPreview, { backgroundColor: brand.bg, borderColor: brand.line }]}
              >
                <View style={styles.durationTop}>
                  <View style={{ gap: 2 }}>
                    <Text style={[styles.bodyText, { color: brand.soft }]}>Calculated duration</Text>
                    <Reanimated.Text
                      key={durationLabel}
                      entering={reduceMotion ? undefined : FadeIn.duration(220)}
                      style={[styles.durationText, { color: brand.ink }]}
                    >
                      {durationLabel}
                    </Reanimated.Text>
                  </View>
                  {duration !== null && duration >= target ? (
                    <Reanimated.View
                      entering={
                        reduceMotion ? undefined : ZoomIn.duration(360).springify().damping(11)
                      }
                      exiting={reduceMotion ? undefined : FadeOut.duration(140)}
                      style={[styles.goalPill, { backgroundColor: brand.accent }]}
                    >
                      <Ionicons name="checkmark" size={13} color={onAccent} />
                      <Text style={[styles.goalPillText, { color: onAccent }]}>Goal met</Text>
                    </Reanimated.View>
                  ) : null}
                </View>
                {duration !== null ? (
                  <>
                    <GoalBar
                      ratio={duration / target}
                      color={duration >= target ? brand.accent : brand.gold}
                      track={brand.line}
                      delay={300}
                    />
                    <Text style={[styles.bodyText, { color: brand.soft }]}>
                      {duration >= target
                        ? `That's ${formatDuration(duration - target)} over your ${formatDuration(target)} goal.`
                        : `${formatDuration(target - duration)} to your ${formatDuration(target)} goal`}
                    </Text>
                  </>
                ) : null}
              </Reanimated.View>

              {errorMessage ? (
                <Reanimated.View
                  entering={FadeInDown.duration(220)}
                  exiting={reduceMotion ? undefined : FadeOut.duration(140)}
                  accessibilityRole="alert"
                  style={[styles.errorBox, { backgroundColor: errorBg }]}
                >
                  <Ionicons name="alert-circle-outline" size={18} color={brand.danger} />
                  <Text style={[styles.errorBoxText, { color: brand.danger }]}>{errorMessage}</Text>
                </Reanimated.View>
              ) : null}

              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={saving ? "Saving sleep entry" : "Save sleep entry"}
                accessibilityState={{ disabled: saving, busy: saving }}
                disabled={saving}
                onPress={onSave}
                scaleTo={0.97}
                entering={sheetReveal(12)}
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: brand.accent, opacity: saving ? 0.6 : pressed ? 0.82 : 1 },
                ]}
              >
                {saving ? <ActivityIndicator color={onAccent} /> : <Ionicons name="checkmark" size={18} color={onAccent} />}
                <Text style={[styles.addButtonText, { color: onAccent }]}>
                  {saving ? "Saving..." : "Save sleep entry"}
                </Text>
              </ScalePressable>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      {errorMessage && !showForm ? (
        <Reanimated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(320).springify().damping(18)}
          exiting={reduceMotion ? undefined : FadeOutUp.duration(180)}
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: errorBg }]}
        >
          <Ionicons name="alert-circle-outline" size={18} color={brand.danger} />
          <Text style={[styles.errorBoxText, { color: brand.danger }]}>{errorMessage}</Text>
        </Reanimated.View>
      ) : null}

      {stages.some((stage) => stage.minutes > 0) ? (
        <Reanimated.View entering={reveal(160)}>
        <Section title="Sleep stages" description="Breakdown reported by your connected health source. Values are not estimated.">
          <View style={styles.stages}>
            {stages.map((stage, index) => (
              <Reanimated.View key={stage.label} entering={rowReveal(index)} style={styles.stageCell}>
                <Metric
                  tile
                  size="small"
                  label={stage.label}
                  accent={stage.color}
                  value={formatDuration(stage.minutes)}
                />
              </Reanimated.View>
            ))}
          </View>
        </Section>
        </Reanimated.View>
      ) : null}

      {data?.week && data.week.length > 0 ? (
        <Reanimated.View entering={reveal(220)}>
        <Section title="Last 7 nights" description={`Line marks your ${formatDuration(target)} target`}>
          <Card>
            <BarChart title="Synced sleep over the last 7 nights" data={data.week} goal={target} color={brand.dark ? "#9FA8FF" : "#534AB7"} formatValue={formatDuration} />
          </Card>
        </Section>
        </Reanimated.View>
      ) : null}

      <Reanimated.View entering={reveal(280)}>
      <Section title="Manual sleep history" description="Only entries saved to your Anthrop account appear here.">
        {stats ? (
          <View style={styles.statRow}>
            <StatTile brand={brand} index={0} icon="stats-chart-outline" label={`Average, last ${stats.count}`} value={formatDuration(stats.average)} />
            <StatTile brand={brand} index={1} icon="ribbon-outline" label="Longest night" value={formatDuration(stats.best)} />
            <StatTile brand={brand} index={2} icon="flag-outline" label="Nights at goal" value={`${stats.atGoal} of ${stats.count}`} />
          </View>
        ) : null}

        <View style={[styles.historyCard, { backgroundColor: brand.panel, borderColor: brand.line }]}>
          <View style={styles.historyHeader}>
            <Text style={[styles.historyTitle, { color: brand.ink }]}>Recent entries</Text>
            <RefreshButton onPress={() => void onRefreshManual()} color={brand.accent} />
          </View>
          {loadingEntries ? (
            <ActivityIndicator color={brand.accent} style={{ padding: 18 }} />
          ) : manualEntries.length === 0 ? (
            <Reanimated.View
              entering={reduceMotion ? undefined : FadeIn.duration(520)}
              style={styles.emptyState}
            >
              <Floating amplitude={4} duration={2600}>
                <Ionicons name="bed-outline" size={28} color={brand.soft} />
              </Floating>
              <Text style={[styles.bodyText, { color: brand.soft, textAlign: "center" }]}>
                Nothing here yet. Add your first night above.
              </Text>
            </Reanimated.View>
          ) : (
            manualEntries.map((entry, entryIndex) => {
              const minutes = Number(entry.duration_min);
              const reached = minutes >= target;
              return (
                <Reanimated.View
                  key={entry.id}
                  entering={rowReveal(entryIndex)}
                  exiting={reduceMotion ? undefined : FadeOutUp.duration(180)}
                  layout={LinearTransition.springify()}
                  style={[styles.historyEntry, { borderTopColor: brand.line }]}
                >
                  <View style={[styles.entryIcon, { backgroundColor: brand.dark ? "rgba(159,168,255,0.14)" : "rgba(83,74,183,0.09)" }]}>
                    <Ionicons name="moon-outline" size={17} color={brand.dark ? "#9FA8FF" : "#534AB7"} />
                  </View>

                  <View style={styles.historyMain}>
                    <View style={styles.entryTop}>
                      <Text style={[styles.historyDate, { color: brand.ink }]}>{friendlyDate(entry.sleep_date)}</Text>
                      <Text style={[styles.historyDuration, { color: brand.ink }]}>{formatDuration(minutes)}</Text>
                    </View>
                    <Text style={[styles.bodyText, { color: brand.soft }]}>
                      {formatClock(entry.bedtime)} – {formatClock(entry.wake_time)}
                    </Text>
                    <GoalBar
                      ratio={minutes / target}
                      color={reached ? brand.accent : brand.gold}
                      track={brand.line}
                      height={4}
                      delay={120 + Math.min(entryIndex, 7) * 55}
                    />
                    {entry.note ? <Text style={[styles.noteText, { color: brand.soft }]}>{entry.note}</Text> : null}
                  </View>

                  <ScalePressable
                    onPress={() => onDelete(entry)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete sleep entry from ${entry.sleep_date}`}
                    hitSlop={6}
                    scaleTo={0.85}
                    style={styles.smallAction}
                  >
                    <Ionicons name="trash-outline" size={18} color={brand.danger} />
                  </ScalePressable>
                </Reanimated.View>
              );
            })
          )}
        </View>
      </Section>
      </Reanimated.View>
      <Reanimated.Text entering={reveal(340)} style={[styles.disclaimer, { color: brand.soft }]}>
        Manual entries are kept separate from Health Connect data. They do not include estimated deep or REM stages and are not automatically merged into the synced weekly chart.
      </Reanimated.Text>
    </>
  );
}

const styles = StyleSheet.create({
  toastWrap: { position: "absolute", top: 18, left: 20, right: 20, alignItems: "center", zIndex: 1000 },
  toast: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, maxWidth: 420, width: "100%", shadowColor: "#10241D", shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 9 },
  toastText: { flex: 1, fontSize: 13, fontWeight: "700", letterSpacing: 0.1 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(6, 15, 11, 0.64)", justifyContent: "center", alignItems: "center", padding: 24 },
  confirmCard: { width: "100%", maxWidth: 390, borderWidth: 1, borderRadius: 28, padding: 24, alignItems: "center", shadowColor: "#000", shadowOpacity: 0.24, shadowRadius: 30, shadowOffset: { width: 0, height: 14 }, elevation: 14 },
  modalIcon: { width: 54, height: 54, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  confirmTitle: { fontSize: 21, fontWeight: "800", letterSpacing: -0.6, textAlign: "center" },
  confirmDescription: { fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 10 },
  confirmHint: { fontSize: 11, marginTop: 8 },
  modalActions: { flexDirection: "row", gap: 10, width: "100%", marginTop: 24 },
  modalButtonWrap: { flex: 1 },
  modalButton: { minHeight: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7, paddingHorizontal: 10 },
  cancelButton: { borderWidth: 1 },
  modalButtonText: { fontSize: 13, fontWeight: "700" },

  sheetRoot: { flex: 1, justifyContent: "flex-end" },
  sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(6, 15, 11, 0.62)" },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 20, paddingTop: 12, shadowColor: "#07140F", shadowOpacity: 0.18, shadowRadius: 28, shadowOffset: { width: 0, height: -8 }, elevation: 18 },
  grabber: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 16 },
  sheetContent: { gap: 12, paddingBottom: 6 },
  sheetHead: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 6 },
  closeButton: { width: 38, height: 38, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  summaryRow: {
    flexDirection: "row",
    gap: layout.tileGap,
    marginTop: layout.tileGap,
  },
  summaryCell: { flex: 1 },

  goalCard: { borderWidth: 1, borderRadius: 24, padding: 18, gap: 13, marginTop: layout.tileGap, shadowColor: "#10241D", shadowOpacity: 0.045, shadowRadius: 16, shadowOffset: { width: 0, height: 7 }, elevation: 2 },
  goalTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  goalTitleRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  goalTitle: { fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  goalValue: { fontSize: 15, fontWeight: "800", letterSpacing: -0.4 },

  manualHero: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 20,
    marginTop: layout.tileGap,
    gap: 16,
    shadowColor: "#10241D",
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  manualHeroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  heroBadge: { width: 52, height: 52, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  manualHeroText: { flex: 1, gap: 4 },
  eyebrow: { fontSize: 9, fontWeight: "800", letterSpacing: 1.6 },
  manualTitle: { fontSize: 21, fontWeight: "700", letterSpacing: -0.55 },
  bodyText: { fontSize: 13, lineHeight: 20 },
  addButtonWrap: { alignSelf: "stretch" },
  addButton: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 17,
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 50,
    justifyContent: "center",
  },
  addButtonText: { fontSize: 14, fontWeight: "700", letterSpacing: 0.1 },

  fieldLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.1, marginTop: 5 },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14, minHeight: 38, justifyContent: "center" },
  chipText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.05 },

  timeRow: { flexDirection: "row", gap: 10 },
  timeField: { flex: 1, gap: 8, minWidth: 0 },
  pickerButton: { minHeight: 72, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  pickerButtonIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pickerButtonCopy: { flex: 1, gap: 4 },
  pickerCaption: { fontSize: 9, fontWeight: "800", letterSpacing: 1.3 },
  pickerValue: { fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  timePickerButton: { minHeight: 104, borderWidth: 1, borderRadius: 19, padding: 12, alignItems: "center", justifyContent: "center", gap: 5 },
  timePickerValue: { fontSize: 24, fontWeight: "800", letterSpacing: -0.8 },
  timePickerHint: { fontSize: 10, fontWeight: "600", marginTop: 1 },
  pickerPanel: { borderWidth: 1, borderRadius: 20, padding: 13, marginTop: 3, overflow: "hidden" },
  pickerPanelHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingBottom: 8 },
  pickerPanelTitle: { fontSize: 13, fontWeight: "800", letterSpacing: -0.1 },
  pickerDone: { fontSize: 13, fontWeight: "800" },
  nativePicker: { alignSelf: "center" },
  noteInput: { minHeight: 82, textAlignVertical: "top" },

  durationPreview: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    marginTop: 5,
  },
  durationTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  durationText: { fontSize: 28, fontWeight: "800", letterSpacing: -1 },
  goalPill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 11 },
  goalPillText: { fontSize: 11, fontWeight: "800" },

  saveButton: {
    minHeight: 54,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 9,
    marginTop: 5,
  },
  errorBox: { flexDirection: "row", alignItems: "flex-start", gap: 9, borderRadius: 16, padding: 14, marginTop: 5 },
  errorBoxText: { flex: 1, fontSize: 12.5, lineHeight: 19, fontWeight: "500" },

  stages: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: layout.tileGap,
  },
  stageCell: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 0,
  },

  statRow: { flexDirection: "row", gap: 9, marginBottom: 14 },
  statTile: { flex: 1, borderWidth: 1, borderRadius: 19, padding: 13, gap: 5, minWidth: 0, shadowColor: "#10241D", shadowOpacity: 0.035, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 1 },
  statValue: { fontSize: 17, fontWeight: "800", letterSpacing: -0.5, marginTop: 5 },
  statLabel: { fontSize: 10, fontWeight: "600", lineHeight: 14 },

  historyCard: { borderWidth: 1, borderRadius: 24, padding: 17, shadowColor: "#10241D", shadowOpacity: 0.04, shadowRadius: 16, shadowOffset: { width: 0, height: 7 }, elevation: 2 },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 7 },
  historyTitle: { fontSize: 16, fontWeight: "700", letterSpacing: -0.3 },
  refreshButton: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 6, paddingLeft: 8 },
  refreshText: { fontSize: 12, fontWeight: "700" },
  emptyState: { alignItems: "center", gap: 11, paddingVertical: 28, paddingHorizontal: 14 },
  historyEntry: {
    borderTopWidth: 1,
    paddingTop: 15,
    paddingBottom: 8,
    marginTop: 11,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  entryIcon: { width: 40, height: 40, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  historyMain: { flex: 1, gap: 7 },
  entryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  historyDate: { fontSize: 14, fontWeight: "700", letterSpacing: -0.2 },
  historyDuration: { fontSize: 15, fontWeight: "800", letterSpacing: -0.4 },
  noteText: { fontSize: 12, lineHeight: 18 },
  smallAction: {
    minHeight: 40,
    minWidth: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  disclaimer: { fontSize: 11, lineHeight: 17, marginBottom: 20, marginTop: 3 },
});