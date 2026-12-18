import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  InteractionManager,
  Keyboard,
  Modal,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Reanimated, {
  FadeIn,
  FadeInDown,
  FadeInRight,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  ZoomIn,
} from "react-native-reanimated";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { AsyncView } from "../../src/components/ui/AsyncView";
import { UnavailableState } from "../../src/components/ui/states";
import { formatNumber, formatShortDate } from "../../src/data/format";
import {
  getProgressPhotos,
  setProgressPhoto,
  type PhotoSlot,
  type ProgressPhotos,
} from "../../src/data/Progressphotos";
import { useBody } from "../../src/data/hooks";
import { supabase } from "../../src/lib/supabase";
import { useAnimatedKeyboardPadding } from "../../src/lib/Useanimatedkeyboardpadding";
import { refreshProps } from "../../src/data/resource";
import type { BodyData } from "../../src/data/types";
import {
  useSemanticColors,
  type SemanticColors,
} from "../../src/theme/semantic";
import { spacing } from "../../src/theme/spacing";

const MAX_HISTORY_ROWS = 7;
const HEALTH_SOURCE = Platform.OS === "ios" ? "Apple Health" : "Health Connect";

const SLOTS: { key: PhotoSlot; label: string }[] = [
  { key: "front", label: "Front" },
  { key: "side", label: "Side" },
  { key: "back", label: "Back" },
];

// Dim layer behind dialogs. Scrims are the one colour that isn't themed.
const SCRIM = "rgba(0,0,0,0.5)";

const sectionReveal = (delay: number) =>
  FadeInDown.delay(delay)
    .duration(520)
    .springify()
    .damping(19)
    .reduceMotion(ReduceMotion.System);

const itemReveal = (delay: number) =>
  FadeInRight.delay(delay)
    .duration(420)
    .springify()
    .damping(20)
    .reduceMotion(ReduceMotion.System);

type PhotoAction = "camera" | "library" | "remove";
type WeightEntry = { date: string; value: number };

// Remembers what was last synced to Supabase, so revisiting the screen
// doesn't repeat three network calls when nothing has changed.
let lastSyncedSignature: string | null = null;

export default function BodyScreen() {
  const body = useBody();

  return (
    <TabScreen title="Body" subtitle="Weight and progress photos" {...refreshProps(body)}>
      <AsyncView
        resource={body}
        unavailable={
          <UnavailableState description="Your real weight measurements and body progress will appear here when data is available." />
        }
      >
        {(data) => <BodyContent data={data} />}
      </AsyncView>
    </TabScreen>
  );
}

function changeFromPrevious(
  current: number,
  previous: number | undefined,
): string | undefined {
  if (previous === undefined) return undefined;
  const difference = Math.round((current - previous) * 10) / 10;
  if (difference === 0) return "No change";
  return `${difference > 0 ? "+" : "−"}${formatNumber(Math.abs(difference), 1)} kg`;
}

function BodyContent({ data }: { data: BodyData }) {
  const t = useSemanticColors();
  const styles = useMemo(() => createStyles(t), [t]);
  const screenMotion = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.timing(screenMotion, {
      toValue: 1,
      duration: 460,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    entrance.start();
    return () => entrance.stop();
  }, [screenMotion]);

  // The weight dialog glides up with the keyboard instead of jumping.
  const weightDialogPadding = useAnimatedKeyboardPadding(24, 24);
  const heightDialogPadding = useAnimatedKeyboardPadding(24, 24);
  const [photos, setPhotos] = useState<ProgressPhotos>({});
  const [active, setActive] = useState(0);
  const [photoMenuVisible, setPhotoMenuVisible] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(false);

  // Manual weight history and deletion confirmation
  const [manualRows, setManualRows] = useState<WeightEntry[]>([]);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [weightInput, setWeightInput] = useState("");
  const [savingWeight, setSavingWeight] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<WeightEntry | null>(null);
  const [deletingDate, setDeletingDate] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [heightInput, setHeightInput] = useState("");
  const [heightModalVisible, setHeightModalVisible] = useState(false);
  const [savingHeight, setSavingHeight] = useState(false);

  const slot = SLOTS[active];
  const activePhoto = photos[slot.key];
  const hasPhoto = Boolean(activePhoto);
  const photoCount = SLOTS.filter((item) => Boolean(photos[item.key])).length;

  useEffect(() => {
    let mounted = true;
    getProgressPhotos()
      .then((result) => {
        if (mounted) setPhotos(result);
      })
      .catch(() => {
        if (mounted) {
          setError(true);
          setFeedback("Progress photos could not be loaded.");
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadHeight() {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const user = sessionData.session?.user;
        if (!user) return;
        const { data: profile, error } = await supabase
          .from("profiles")
          .select("height_cm")
          .eq("id", user.id)
          .maybeSingle();
        if (error) throw error;
        const value = profile?.height_cm == null ? null : Number(profile.height_cm);
        if (!cancelled && value !== null && Number.isFinite(value)) {
          setHeightCm(value);
          setHeightInput(String(value));
        }
      } catch (loadError) {
        console.warn("Height could not be loaded:", loadError);
      }
    }
    void loadHeight();
    return () => { cancelled = true; };
  }, []);

  const healthEntries = useMemo(
    () =>
      [...(data.history ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [data.history],
  );

  const entries = useMemo(() => {
    const byDate = new Map<string, { date: string; value: number }>();
    // Manual entries take precedence for a date when both sources have a value.
    for (const entry of healthEntries) {
      if (!byDate.has(entry.date)) byDate.set(entry.date, entry);
    }
    for (const entry of manualRows) byDate.set(entry.date, entry);
    return [...byDate.values()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_HISTORY_ROWS + 1);
  }, [healthEntries, manualRows]);

  const rows = useMemo(() => entries.slice(0, MAX_HISTORY_ROWS), [entries]);

  useEffect(() => {
    let cancelled = false;

    async function loadManualMeasurements() {
      try {
        // getSession() reads the local session; getUser() makes a network
        // round trip to the auth server on every call.
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (sessionError || !user) return;

        const { data: saved, error: queryError } = await supabase
          .from("body_measurements")
          .select("measured_on, weight_kg, source")
          .eq("user_id", user.id)
          .eq("source", "manual")
          .order("measured_on", { ascending: false });

        if (queryError) throw queryError;
        if (!cancelled) {
          setManualRows(
            (saved ?? []).map((row) => ({
              date: row.measured_on,
              value: Number(row.weight_kg),
            })),
          );
        }
      } catch (loadError) {
        console.warn("Manual measurements could not be loaded:", loadError);
      }
    }

    void loadManualMeasurements();
    return () => {
      cancelled = true;
    };
  }, []);

  // Save real readings from the connected health platform to the signed-in user's account.
  // Runs after the screen has finished rendering, and only when the readings changed.
  useEffect(() => {
    if (healthEntries.length === 0) return;
    let cancelled = false;

    async function syncMeasurements() {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (sessionError || !user || cancelled) return;

        const signature = `${user.id}|${healthEntries.map((entry) => `${entry.date}:${entry.value}`).join(",")}`;
        if (signature === lastSyncedSignature) return;

        // Do not let a synced reading overwrite a manual measurement for the same date.
        const { data: manualRowsForDates, error: manualQueryError } = await supabase
          .from("body_measurements")
          .select("measured_on")
          .eq("user_id", user.id)
          .eq("source", "manual");

        if (manualQueryError) throw manualQueryError;
        if (cancelled) return;
        const manualDates = new Set(
          (manualRowsForDates ?? []).map((row) => String(row.measured_on)),
        );

        const syncedAt = new Date().toISOString();
        const source = Platform.OS === "ios" ? "healthkit" : "health_connect";
        const records = healthEntries
          .filter((entry) => !manualDates.has(entry.date))
          .map((entry) => ({
            user_id: user.id,
            measured_on: entry.date,
            weight_kg: entry.value,
            source,
            health_data_synced_at: syncedAt,
          }));

        if (records.length === 0) {
          lastSyncedSignature = signature;
          return;
        }

        const { error: syncError } = await supabase
          .from("body_measurements")
          .upsert(records, { onConflict: "user_id,measured_on" });

        if (syncError) {
          if (!cancelled) {
            console.warn("Body measurements could not be synced to Supabase:", syncError.message);
          }
          return;
        }
        lastSyncedSignature = signature;
      } catch (syncError) {
        if (!cancelled) console.warn("Body measurement sync failed:", syncError);
      }
    }

    const task = InteractionManager.runAfterInteractions(() => {
      void syncMeasurements();
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [healthEntries]);

  function showSyncHelp() {
    const hasSynced = rows.some((entry) =>
      healthEntries.some((health) => health.date === entry.date),
    );
    Alert.alert(
      hasSynced ? "Health sync" : "No measurements synced",
      Platform.OS === "ios"
        ? "Anthrop reads weight from Apple Health when Body Mass access is allowed. Open the Health app, check your Weight records and Anthrop's read permission, then return and refresh."
        : "Anthrop reads weight from Health Connect when Body Mass access is allowed. Open Health Connect, check app permissions and make sure a connected app has saved a Weight record, then return and refresh.",
      [{ text: "OK" }],
    );
  }

  function closeWeightModal() {
    if (savingWeight) return;
    Keyboard.dismiss();
    setWeightModalVisible(false);
  }

  async function saveManualWeight() {
    const value = Number(weightInput.trim().replace(",", "."));
    if (!weightInput.trim() || !Number.isFinite(value) || value <= 0 || value > 500) {
      Alert.alert("Check the weight", "Enter a valid weight in kilograms.");
      return;
    }

    Keyboard.dismiss();

    try {
      setSavingWeight(true);
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) {
        throw new Error("Please sign in before saving a measurement.");
      }

      const today = (() => {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      })();

      const { error: saveError } = await supabase
        .from("body_measurements")
        .upsert(
          {
            user_id: user.id,
            measured_on: today,
            weight_kg: Math.round(value * 100) / 100,
            source: "manual",
            health_data_synced_at: null,
          },
          { onConflict: "user_id,measured_on" },
        );

      if (saveError) throw saveError;

      setManualRows((current) => [
        { date: today, value: Math.round(value * 100) / 100 },
        ...current.filter((entry) => entry.date !== today),
      ]);
      setWeightInput("");
      setWeightModalVisible(false);
      setSuccessMessage("Weight saved");
    } catch (saveError) {
      Alert.alert(
        "Couldn't save weight",
        saveError instanceof Error ? saveError.message : "Please try again.",
      );
    } finally {
      setSavingWeight(false);
    }
  }

  async function saveHeight() {
    const value = Number(heightInput.trim().replace(",", "."));
    if (!heightInput.trim() || !Number.isFinite(value) || value < 50 || value > 300) {
      Alert.alert("Check your height", "Enter a valid height between 50 and 300 cm.");
      return;
    }
    try {
      setSavingHeight(true);
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) throw new Error("Please sign in before saving your height.");
      const rounded = Math.round(value * 10) / 10;
      const { data: savedProfile, error } = await supabase
        .from("profiles")
        .update({ height_cm: rounded })
        .eq("id", user.id)
        .select("height_cm")
        .maybeSingle();
      if (error) throw error;
      if (!savedProfile) {
        throw new Error("Height wasn't saved. Check your profiles table UPDATE policy.");
      }
      setHeightCm(rounded);
      setHeightInput(String(rounded));
      Keyboard.dismiss();
      setHeightModalVisible(false);
      setSuccessMessage("Height saved");
    } catch (saveError) {
      Alert.alert("Couldn't save height", saveError instanceof Error ? saveError.message : "Please try again.");
    } finally {
      setSavingHeight(false);
    }
  }

  async function deleteHeight() {
    if (heightCm === null || savingHeight) return;

    Alert.alert(
      "Delete saved height?",
      "Your height will be removed from your profile. BMI and height-based distance estimates will no longer be available until you add it again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                setSavingHeight(true);
                const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
                if (sessionError) throw sessionError;
                const user = sessionData.session?.user;
                if (!user) throw new Error("Please sign in before deleting your height.");

                const { data: updatedProfile, error } = await supabase
                  .from("profiles")
                  .update({ height_cm: null })
                  .eq("id", user.id)
                  .select("height_cm")
                  .maybeSingle();
                if (error) throw error;
                if (!updatedProfile) {
                  throw new Error("Height wasn't deleted. Check your profiles table UPDATE policy.");
                }

                setHeightCm(null);
                setHeightInput("");
                Keyboard.dismiss();
                setHeightModalVisible(false);
                setSuccessMessage("Height deleted");
              } catch (deleteError) {
                Alert.alert(
                  "Couldn't delete height",
                  deleteError instanceof Error ? deleteError.message : "Please try again.",
                );
              } finally {
                setSavingHeight(false);
              }
            })();
          },
        },
      ],
    );
  }

  async function confirmDeleteWeight() {
    if (!pendingDelete || deletingDate) return;

    const entryToDelete = pendingDelete;
    setDeletingDate(entryToDelete.date);
    setFeedback("");
    setError(false);

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) throw new Error("Please sign in to delete a measurement.");

      const { data: deletedRows, error: deleteError } = await supabase
        .from("body_measurements")
        .delete()
        .eq("user_id", user.id)
        .eq("measured_on", entryToDelete.date)
        .eq("source", "manual")
        .select("measured_on");

      if (deleteError) throw deleteError;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "The entry was not deleted. Check the body_measurements DELETE policy in Supabase.",
        );
      }

      setManualRows((current) =>
        current.filter((entry) => entry.date !== entryToDelete.date),
      );
      setPendingDelete(null);
      setSuccessMessage("Weight entry deleted");
    } catch (deleteError) {
      console.error("Unable to delete weight entry:", deleteError);
      setError(true);
      setFeedback(
        deleteError instanceof Error
          ? deleteError.message
          : "Couldn't delete this weight entry. Please try again.",
      );
      setPendingDelete(null);
    } finally {
      setDeletingDate(null);
    }
  }

  useEffect(() => {
    if (!successMessage) return;
    const timeout = setTimeout(() => setSuccessMessage(""), 2400);
    return () => clearTimeout(timeout);
  }, [successMessage]);

  async function performPhotoAction(action: PhotoAction) {
    setPhotoMenuVisible(false);
    setError(false);
    setFeedback("");

    if (action === "remove") {
      setConfirmRemove(true);
      return;
    }

    try {
      setBusy(true);

      if (action === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(true);
          setFeedback("Allow camera access in your device settings to take a progress photo.");
          return;
        }
      }

      const options = {
        allowsEditing: true,
        aspect: [1, 1] as [number, number],
        quality: 0.8,
      };

      const result =
        action === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync({
              ...options,
              mediaTypes: ["images"],
            });

      if (result.canceled || !result.assets[0]) return;

      const updated = await setProgressPhoto(slot.key, result.assets[0].uri);
      setPhotos(updated);
      setFeedback(`${slot.label} progress photo saved.`);
    } catch {
      setError(true);
      setFeedback("Couldn't save the photo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeCurrentPhoto() {
    try {
      setBusy(true);
      const updated = await setProgressPhoto(slot.key, null);
      setPhotos(updated);
      setConfirmRemove(false);
      setFeedback(`${slot.label} photo removed.`);
      setError(false);
    } catch {
      setError(true);
      setFeedback("Couldn't remove this photo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const latest = rows[0];
  const latestChange = latest
    ? changeFromPrevious(latest.value, entries[1]?.value)
    : undefined;
  const bmi = latest && heightCm ? latest.value / ((heightCm / 100) ** 2) : null;
  const bmiLabel = bmi === null
    ? "Add height and weight to calculate"
    : bmi < 18.5 ? "Underweight"
      : bmi < 25 ? "Healthy range"
        : bmi < 30 ? "Overweight" : "Obesity range";

  return (
    <Animated.View
      style={[
        styles.screen,
        {
          opacity: screenMotion,
          transform: [
            {
              translateY: screenMotion.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        },
      ]}
    >
      {/* HEIGHT & BMI */}
      <Reanimated.View entering={sectionReveal(0)} layout={LinearTransition.springify().damping(20)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Height & BMI</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit height"
            onPress={() => {
              setHeightInput(heightCm === null ? "" : String(heightCm));
              setHeightModalVisible(true);
            }}
            style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}
          >
            <Ionicons name="create-outline" size={18} color={t.primary} />
            <Text style={styles.textActionLabel}>{heightCm === null ? "Add height" : "Edit"}</Text>
          </Pressable>
        </View>
        <View style={styles.latestCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryValue}>{heightCm === null ? "—" : formatNumber(heightCm, 1)}</Text>
            <Text style={styles.summaryUnit}>cm</Text>
          </View>
          <View style={styles.latestBottomRow}>
            <Text style={styles.caption}>Your saved height</Text>
            <View style={styles.changePill}>
              <Text style={styles.changePillText}>BMI {bmi === null ? "—" : bmi.toFixed(1)}</Text>
            </View>
          </View>
          <Text style={styles.caption}>{bmiLabel}</Text>
        </View>
      </Reanimated.View>

      {/* WEIGHT */}
      <Reanimated.View entering={sectionReveal(100)} layout={LinearTransition.springify().damping(20)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Weight
          </Text>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Health sync help"
              onPress={showSyncHelp}
              hitSlop={8}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            >
              <Ionicons name="information-circle-outline" size={22} color={t.textSecondary} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add weight"
              onPress={() => setWeightModalVisible(true)}
              hitSlop={8}
              style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={20} color={t.primary} />
              <Text style={styles.textActionLabel}>Add</Text>
            </Pressable>
          </View>
        </View>

        {latest ? (
          <>
            <View style={styles.latestCard}>
              <View style={styles.latestTopRow}>
                <View style={styles.latestLabelWrap}>
                  <View style={styles.latestIcon}>
                    <Ionicons name="scale-outline" size={18} color={t.primary} />
                  </View>
                  <Text style={styles.latestLabel}>LATEST WEIGHT</Text>
                </View>
                <View style={styles.latestPill}>
                  <View style={styles.latestDot} />
                  <Text style={styles.latestPillText}>Current</Text>
                </View>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryValue}>{formatNumber(latest.value, 1)}</Text>
                <Text style={styles.summaryUnit}>kg</Text>
              </View>
              <View style={styles.latestBottomRow}>
                <Text style={styles.caption}>{formatShortDate(latest.date)}</Text>
                {latestChange ? (
                  <View style={styles.changePill}>
                    <Text style={styles.changePillText}>{latestChange}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Recent measurements</Text>
              <Text style={styles.caption}>{rows.length} {rows.length === 1 ? "entry" : "entries"}</Text>
            </View>
            <View style={styles.card}>
              {rows.map((entry, index) => {
                const previous = entries[index + 1]?.value;
                const isManual = manualRows.some((manual) => manual.date === entry.date);
                // Show delete for every manual entry, even when a health-app
                // reading exists on the same date. Deleting the manual row will
                // reveal the health-app reading again.
                const isLast = index === rows.length - 1;
                const change = changeFromPrevious(entry.value, previous);

                return (
                  <Reanimated.View
                    key={entry.date}
                    entering={itemReveal(index * 55)}
                    layout={LinearTransition.springify().damping(20)}
                    style={[styles.row, !isLast && styles.rowDivider]}
                  >
                    <View style={styles.rowInfo}>
                      <Text style={styles.rowDate}>{formatShortDate(entry.date)}</Text>
                      <Text style={styles.caption}>
                        {isManual ? "Manual entry" : HEALTH_SOURCE}
                      </Text>
                    </View>

                    <View style={styles.rowValue}>
                      <Text style={styles.rowWeight}>
                        {formatNumber(entry.value, 1)}
                        <Text style={styles.rowUnit}> kg</Text>
                      </Text>
                      {change ? <Text style={styles.caption}>{change}</Text> : null}
                    </View>

                    {isManual ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete weight entry for ${formatShortDate(entry.date)}`}
                        disabled={deletingDate === entry.date}
                        onPress={() => setPendingDelete(entry)}
                        style={({ pressed }) => [styles.rowDelete, pressed && styles.pressed]}
                        hitSlop={6}
                      >
                        {deletingDate === entry.date ? (
                          <ActivityIndicator size="small" color={t.danger} />
                        ) : (
                          <Ionicons name="trash-outline" size={18} color={t.textSecondary} />
                        )}
                      </Pressable>
                    ) : (
                      <View style={styles.rowDeleteSpacer} />
                    )}
                  </Reanimated.View>
                );
              })}
            </View>

            <Text style={styles.footnote}>
              You can delete manual entries here. Health app readings are managed in {HEALTH_SOURCE}.
            </Text>
          </>
        ) : (
          <Reanimated.View entering={FadeInDown.duration(420).reduceMotion(ReduceMotion.System)} style={[styles.card, styles.empty]}>
            <Text style={styles.emptyTitle}>No weight entries yet</Text>
            <Text style={styles.emptyText}>
              Add your weight, or sync readings from {HEALTH_SOURCE}.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setWeightModalVisible(true)}
                style={({ pressed }) => [styles.primaryButton, styles.emptyPrimary, pressed && styles.pressed]}
              >
                <Text style={styles.primaryButtonText}>Add weight</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={showSyncHelp}
                hitSlop={6}
                style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
              >
                <Text style={styles.linkButtonText}>Set up health sync</Text>
              </Pressable>
            </View>
          </Reanimated.View>
        )}
      </Reanimated.View>

      {/* PROGRESS PHOTOS */}
      <Reanimated.View entering={sectionReveal(260)} layout={LinearTransition.springify().damping(20)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Progress photos
          </Text>
          <Text style={styles.caption}>{photoCount} of 3</Text>
        </View>

        <Reanimated.View
          entering={sectionReveal(340)}
          layout={LinearTransition.springify().damping(20)}
          style={styles.card}
        >
          <View style={styles.segment} accessibilityRole="tablist">
            {SLOTS.map((item, index) => {
              const selected = active === index;
              const filled = Boolean(photos[item.key]);
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.label}${filled ? ", photo added" : ""}`}
                  onPress={() => setActive(index)}
                  style={[styles.segmentItem, selected && styles.segmentItemActive]}
                >
                  <Text
                    style={[styles.segmentText, selected && styles.segmentTextActive]}
                  >
                    {item.label}
                  </Text>
                  {filled ? (
                    <Ionicons name="checkmark-circle" size={14} color={t.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hasPhoto
                ? `Change ${slot.label.toLowerCase()} photo`
                : `Add ${slot.label.toLowerCase()} photo`
            }
            disabled={busy}
            onPress={() => setPhotoMenuVisible(true)}
            style={styles.preview}
          >
            {activePhoto ? (
              <Reanimated.View
                key={`${slot.key}-${activePhoto}`}
                entering={FadeIn.duration(360).reduceMotion(ReduceMotion.System)}
                style={StyleSheet.absoluteFill}
              >
                <Image source={{ uri: activePhoto }} style={styles.previewImage} />
              </Reanimated.View>
            ) : (
              <View style={styles.previewEmpty}>
                <Ionicons name="camera-outline" size={28} color={t.textSecondary} />
                <Text style={styles.previewEmptyTitle}>
                  No {slot.label.toLowerCase()} photo
                </Text>
                <Text style={styles.caption}>Tap to add one</Text>
              </View>
            )}
            {busy ? (
              <View style={styles.previewBusy}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
          </Pressable>

          <View style={styles.photoActions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => setPhotoMenuVisible(true)}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                busy && styles.disabled,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {hasPhoto ? "Change photo" : "Add photo"}
              </Text>
            </Pressable>

            {hasPhoto ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${slot.label.toLowerCase()} photo`}
                disabled={busy}
                onPress={() => setConfirmRemove(true)}
                style={({ pressed }) => [
                  styles.squareButton,
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                <Ionicons name="trash-outline" size={20} color={t.danger} />
              </Pressable>
            ) : null}
          </View>
        </Reanimated.View>
      </Reanimated.View>

      {/* FEEDBACK */}
      {feedback ? (
        <Reanimated.View
          entering={FadeInDown.springify().damping(19).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(180)}
          layout={LinearTransition.springify().damping(20)}
          accessibilityRole="alert"
          style={[styles.feedback, error && styles.feedbackError]}
        >
          <Ionicons
            name={error ? "alert-circle-outline" : "checkmark-circle-outline"}
            size={20}
            color={error ? t.danger : t.primary}
          />
          <Text style={styles.feedbackText}>{feedback}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            onPress={() => setFeedback("")}
            hitSlop={10}
          >
            <Ionicons name="close" size={18} color={t.textSecondary} />
          </Pressable>
        </Reanimated.View>
      ) : null}

      {/* ADD WEIGHT — dialog glides up with the keyboard so the input stays visible */}
      <Modal
        visible={weightModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeWeightModal}
      >
        <Animated.View style={[styles.dialogRoot, { paddingBottom: weightDialogPadding }]}>
          <Pressable
            style={styles.backdrop}
            disabled={savingWeight}
            onPress={closeWeightModal}
            accessibilityLabel="Close"
          />
          <Reanimated.View
            entering={ZoomIn.springify().damping(18).reduceMotion(ReduceMotion.System)}
            style={styles.dialog}
          >
            <Text style={styles.dialogTitle}>Add weight</Text>
            <Text style={styles.dialogText}>
              Enter your weight for today. It's saved to your Anthrop account.
            </Text>
            <View style={styles.inputRow}>
              <TextInput
                value={weightInput}
                onChangeText={setWeightInput}
                placeholder="68.5"
                placeholderTextColor={t.textSecondary}
                keyboardType="decimal-pad"
                returnKeyType="done"
                onSubmitEditing={() => void saveManualWeight()}
                editable={!savingWeight}
                accessibilityLabel="Weight in kilograms"
                style={styles.input}
                autoFocus
              />
              <Text style={styles.inputUnit}>kg</Text>
            </View>
            <View style={styles.dialogButtons}>
              <Pressable
                accessibilityRole="button"
                disabled={savingWeight}
                onPress={() => {
                  Keyboard.dismiss();
                  setWeightModalVisible(false);
                  setWeightInput("");
                }}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={savingWeight}
                onPress={() => void saveManualWeight()}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                {savingWeight ? (
                  <ActivityIndicator color={t.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Save</Text>
                )}
              </Pressable>
            </View>
          </Reanimated.View>
        </Animated.View>
      </Modal>

      {/* EDIT HEIGHT */}
      <Modal
        visible={heightModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !savingHeight && setHeightModalVisible(false)}
      >
        <Animated.View style={[styles.dialogRoot, { paddingBottom: heightDialogPadding }]}>
          <Pressable style={styles.backdrop} disabled={savingHeight} onPress={() => setHeightModalVisible(false)} accessibilityLabel="Close" />
          <Reanimated.View
            entering={ZoomIn.springify().damping(18).reduceMotion(ReduceMotion.System)}
            style={styles.dialog}
          >
            <Text style={styles.dialogTitle}>Update height</Text>
            <Text style={styles.dialogText}>Enter your height in centimetres. Anthrop uses it to calculate BMI and estimate walking distance.</Text>
            <View style={styles.inputRow}>
              <TextInput
                value={heightInput}
                onChangeText={setHeightInput}
                placeholder="175"
                placeholderTextColor={t.textSecondary}
                keyboardType="decimal-pad"
                returnKeyType="done"
                onSubmitEditing={() => void saveHeight()}
                editable={!savingHeight}
                accessibilityLabel="Height in centimetres"
                style={styles.input}
                autoFocus
              />
              <Text style={styles.inputUnit}>cm</Text>
            </View>
            <View style={styles.dialogButtons}>
              {heightCm !== null && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete saved height"
                  disabled={savingHeight}
                  onPress={deleteHeight}
                  style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                >
                  <Text style={[styles.secondaryButtonText, { color: "#DC2626" }]}>Delete</Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" disabled={savingHeight} onPress={() => { Keyboard.dismiss(); setHeightModalVisible(false); }} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={savingHeight} onPress={() => void saveHeight()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
                {savingHeight ? <ActivityIndicator color={t.onPrimary} /> : <Text style={styles.primaryButtonText}>Save</Text>}
              </Pressable>
            </View>
          </Reanimated.View>
        </Animated.View>
      </Modal>

      {successMessage ? (
        <Reanimated.View
          pointerEvents="none"
          entering={FadeInDown.springify().damping(16).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(180)}
          style={styles.toastWrap}
        >
          <Reanimated.View style={styles.toast}>
            <Ionicons name="checkmark-circle" size={18} color={t.background} />
            <Text style={styles.toastText}>{successMessage}</Text>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}

      {/* DELETE WEIGHT CONFIRMATION */}
      <Modal
        visible={pendingDelete !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !deletingDate && setPendingDelete(null)}
      >
        <View style={styles.dialogRoot}>
          <Pressable
            style={styles.backdrop}
            disabled={!!deletingDate}
            onPress={() => !deletingDate && setPendingDelete(null)}
            accessibilityLabel="Cancel delete"
          />
          <Reanimated.View
            entering={ZoomIn.springify().damping(18).reduceMotion(ReduceMotion.System)}
            style={styles.dialog}
          >
            <Text style={styles.dialogTitle}>Delete this entry?</Text>
            <Text style={styles.dialogText}>
              {pendingDelete
                ? `${formatNumber(pendingDelete.value, 1)} kg on ${formatShortDate(pendingDelete.date)}. `
                : ""}
              Only this manual entry is removed. Records from your health app stay as they are.
            </Text>
            <View style={styles.dialogButtons}>
              <Pressable
                accessibilityRole="button"
                disabled={!!deletingDate}
                onPress={() => setPendingDelete(null)}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!!deletingDate}
                onPress={() => void confirmDeleteWeight()}
                style={({ pressed }) => [
                  styles.dangerButton,
                  pressed && styles.pressed,
                  deletingDate ? styles.disabled : null,
                ]}
              >
                {deletingDate ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.dangerButtonText}>Delete</Text>
                )}
              </Pressable>
            </View>
          </Reanimated.View>
        </View>
      </Modal>

      {/* PHOTO ACTION SHEET */}
      <Modal
        visible={photoMenuVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPhotoMenuVisible(false)}
      >
        <View style={styles.sheetRoot}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setPhotoMenuVisible(false)}
            accessibilityLabel="Close"
          />
          <Reanimated.View
            entering={FadeInDown.springify().damping(18).reduceMotion(ReduceMotion.System)}
            style={styles.sheet}
          >
            <Text style={styles.sheetTitle}>{slot.label} photo</Text>

            <View style={styles.sheetGroup}>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.sheetOption, styles.sheetDivider, pressed && styles.pressed]}
                onPress={() => performPhotoAction("camera")}
              >
                <Ionicons name="camera-outline" size={22} color={t.text} />
                <Text style={styles.sheetOptionText}>Take photo</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.sheetOption,
                  hasPhoto && styles.sheetDivider,
                  pressed && styles.pressed,
                ]}
                onPress={() => performPhotoAction("library")}
              >
                <Ionicons name="images-outline" size={22} color={t.text} />
                <Text style={styles.sheetOptionText}>Choose from library</Text>
              </Pressable>

              {hasPhoto ? (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.sheetOption, pressed && styles.pressed]}
                  onPress={() => performPhotoAction("remove")}
                >
                  <Ionicons name="trash-outline" size={22} color={t.danger} />
                  <Text style={[styles.sheetOptionText, { color: "#DC2626" }]}>
                    Remove photo
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}
              onPress={() => setPhotoMenuVisible(false)}
            >
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>
          </Reanimated.View>
        </View>
      </Modal>

      {/* REMOVE PHOTO CONFIRMATION */}
      <Modal
        visible={confirmRemove}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!busy) setConfirmRemove(false);
        }}
      >
        <View style={styles.dialogRoot}>
          <Pressable
            style={styles.backdrop}
            disabled={busy}
            onPress={() => setConfirmRemove(false)}
            accessibilityLabel="Cancel"
          />
          <Reanimated.View
            entering={ZoomIn.springify().damping(18).reduceMotion(ReduceMotion.System)}
            style={styles.dialog}
          >
            <Text style={styles.dialogTitle}>Remove this photo?</Text>
            <Text style={styles.dialogText}>
              Your {slot.label.toLowerCase()} progress photo will be removed. Your weight entries aren't affected.
            </Text>
            <View style={styles.dialogButtons}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setConfirmRemove(false)}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>Keep photo</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={removeCurrentPhoto}
                style={({ pressed }) => [
                  styles.dangerButton,
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.dangerButtonText}>Remove</Text>
                )}
              </Pressable>
            </View>
          </Reanimated.View>
        </View>
      </Modal>
    </Animated.View>
  );
}

function createStyles(t: SemanticColors) {
  return StyleSheet.create({
    screen: { gap: spacing.xxl, paddingBottom: spacing.xxl },
    section: { gap: spacing.md },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.5 },

    // Section headers
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 38,
    },
    sectionTitle: {
      color: t.text,
      fontSize: 20,
      fontWeight: "600",
      letterSpacing: -0.2,
    },
    headerActions: { flexDirection: "row", alignItems: "center", gap: 4 },
    iconButton: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
    },
    textAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      minHeight: 40,
      paddingHorizontal: spacing.md,
      borderRadius: 999,
      backgroundColor: t.primaryTint,
    },
    textActionLabel: { color: t.primary, fontSize: 16, fontWeight: "600" },

    // Shared text
    caption: { color: t.textSecondary, fontSize: 13, lineHeight: 18 },
    footnote: { color: t.textSecondary, fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },

    // Card
    card: {
      backgroundColor: t.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
      shadowColor: "#10241D",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.045,
      shadowRadius: 16,
      elevation: 2,
    },

    // Latest weight
    latestCard: {
      backgroundColor: t.surface,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xl,
      gap: spacing.sm,
      shadowColor: "#10241D",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.055,
      shadowRadius: 18,
      elevation: 2,
    },
    latestTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    latestLabelWrap: { flexDirection: "row", alignItems: "center", gap: 9 },
    latestIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      backgroundColor: t.primaryTint,
      alignItems: "center",
      justifyContent: "center",
    },
    latestLabel: { color: t.textSecondary, fontSize: 10, fontWeight: "800", letterSpacing: 1.3 },
    latestPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderRadius: 999,
      backgroundColor: t.primaryTint,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    latestDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.primary },
    latestPillText: { color: t.primary, fontSize: 11, fontWeight: "600" },
    latestBottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    changePill: {
      borderRadius: 999,
      backgroundColor: t.track,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    changePillText: { color: t.text, fontSize: 12, fontWeight: "600" },
    historyHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: spacing.xs,
      marginBottom: spacing.xs,
    },
    historyTitle: { color: t.text, fontSize: 16, fontWeight: "600" },
    summaryRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginVertical: 2 },
    summaryValue: {
      color: t.text,
      fontSize: 44,
      lineHeight: 50,
      fontWeight: "700",
      letterSpacing: -1.2,
      fontVariant: ["tabular-nums"],
    },
    summaryUnit: { color: t.textSecondary, fontSize: 17, fontWeight: "500" },

    // Weight list
    row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 72, paddingVertical: spacing.xs },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border },
    rowInfo: { flex: 1, minWidth: 0 },
    rowDate: { color: t.text, fontSize: 16, fontWeight: "500" },
    rowValue: { alignItems: "flex-end" },
    rowWeight: { color: t.text, fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
    rowUnit: { color: t.textSecondary, fontSize: 13, fontWeight: "400" },
    rowDelete: {
      width: 38,
      height: 38,
      borderRadius: 11,
      backgroundColor: t.dangerTint,
      alignItems: "center",
      justifyContent: "center",
    },
    rowDeleteSpacer: { width: 32 },

    // Empty state
    empty: {
      alignItems: "center",
      paddingVertical: spacing.xxxl,
      paddingHorizontal: spacing.xl,
      borderStyle: "dashed",
      backgroundColor: t.primaryTint,
    },
    emptyTitle: { color: t.text, fontSize: 17, fontWeight: "600" },
    emptyText: {
      color: t.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
      marginTop: 6,
      maxWidth: 280,
    },
    emptyActions: { alignItems: "center", gap: 6, marginTop: 18, alignSelf: "stretch" },
    emptyPrimary: { alignSelf: "stretch", flex: 0 },
    linkButton: { minHeight: 36, justifyContent: "center" },
    linkButtonText: { color: t.primary, fontSize: 15, fontWeight: "500" },

    // Buttons
    primaryButton: {
      flex: 1,
      minHeight: 50,
      borderRadius: 999,
      backgroundColor: t.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryButtonText: { color: t.onPrimary, fontSize: 16, fontWeight: "600" },
    secondaryButton: {
      flex: 1,
      minHeight: 50,
      borderRadius: 999,
      backgroundColor: t.track,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryButtonText: { color: t.text, fontSize: 16, fontWeight: "600" },
    dangerButton: {
      flex: 1,
      minHeight: 50,
      borderRadius: 999,
      backgroundColor: t.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    dangerButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
    squareButton: {
      width: 50,
      height: 50,
      borderRadius: 16,
      backgroundColor: t.dangerTint,
      alignItems: "center",
      justifyContent: "center",
    },

    // Photos
    segment: {
      flexDirection: "row",
      backgroundColor: t.track,
      borderRadius: 14,
      padding: 3,
    },
    segmentItem: {
      flex: 1,
      minHeight: 36,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      borderRadius: 11,
    },
    segmentItemActive: {
      backgroundColor: t.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
    },
    segmentText: { color: t.textSecondary, fontSize: 14, fontWeight: "500" },
    segmentTextActive: { color: t.text, fontWeight: "600" },
    preview: {
      marginTop: spacing.md,
      width: "100%",
      aspectRatio: 1,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      backgroundColor: t.track,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    previewImage: { width: "100%", height: "100%", resizeMode: "cover" },
    previewEmpty: { alignItems: "center", gap: 4, padding: 20 },
    previewEmptyTitle: { color: t.text, fontSize: 15, fontWeight: "500", marginTop: 6 },
    previewBusy: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.35)",
      alignItems: "center",
      justifyContent: "center",
    },
    photoActions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },

    // Feedback + toast
    feedback: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderRadius: 16,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: t.primaryTint,
    },
    feedbackError: { backgroundColor: t.dangerTint },
    feedbackText: { flex: 1, color: t.text, fontSize: 14, lineHeight: 20 },
    toastWrap: {
      position: "absolute",
      bottom: 22,
      left: 16,
      right: 16,
      alignItems: "center",
      zIndex: 20,
    },
    toast: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      maxWidth: 380,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
      elevation: 5,
      backgroundColor: t.text,
    },
    toastText: { fontSize: 14, fontWeight: "500", color: t.background },

    // Dialogs
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: SCRIM },
    dialogRoot: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    dialog: {
      width: "100%",
      maxWidth: 400,
      backgroundColor: t.surface,
      borderRadius: 26,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      padding: spacing.xl,
      shadowColor: "#10241D",
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 8,
    },
    dialogTitle: { color: t.text, fontSize: 18, fontWeight: "600" },
    dialogText: {
      color: t.textSecondary,
      fontSize: 14,
      lineHeight: 21,
      marginTop: 6,
      marginBottom: 18,
    },
    dialogButtons: { flexDirection: "row", gap: 10 },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      borderRadius: 16,
      backgroundColor: t.track,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.lg,
    },
    input: {
      flex: 1,
      color: t.text,
      fontSize: 22,
      fontWeight: "600",
      paddingVertical: 12,
      fontVariant: ["tabular-nums"],
    },
    inputUnit: { color: t.textSecondary, fontSize: 16, fontWeight: "500" },

    // Photo action sheet
    sheetRoot: { flex: 1, justifyContent: "flex-end" },
    sheet: {
      backgroundColor: t.background,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
      paddingBottom: spacing.xxxl,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: 0.12,
      shadowRadius: 22,
      elevation: 16,
    },
    sheetTitle: {
      color: t.textSecondary,
      fontSize: 13,
      fontWeight: "500",
      textAlign: "center",
      marginBottom: 12,
    },
    sheetGroup: {
      backgroundColor: t.surface,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      paddingHorizontal: 16,
    },
    sheetOption: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 14 },
    sheetDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border },
    sheetOptionText: { color: t.text, fontSize: 17 },
    sheetCancel: {
      minHeight: 52,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 10,
    },
  });
}
