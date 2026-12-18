import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  UIManager,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  FadeOutUp,
  ZoomIn,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { Button } from "../../src/components/ui/Button";
import { ErrorState, LoadingState } from "../../src/components/ui/states";
import { Text } from "../../src/components/ui/Text";
import { TextField } from "../../src/components/ui/TextField";
import {
  addSupplement,
  deleteSupplement,
  getSupplements,
  toggleSupplement,
  type Supplement,
} from "../../src/data/supplements";
import { useKeyboardHeight } from "../../src/lib/Usekeyboardheight";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing } from "../../src/theme/spacing";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const TIME_PRESETS = ["Morning", "Afternoon", "Evening", "Bedtime"] as const;
const LOAD_TIMEOUT_MS = 15000;

function animate() {
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

function getTimeGroup(value?: string) {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized.includes("morning")) return "Morning";
  if (normalized.includes("afternoon")) return "Afternoon";
  if (normalized.includes("evening")) return "Evening";
  if (normalized.includes("bed") || normalized.includes("night")) return "Bedtime";
  return "Anytime";
}

const GROUP_META: Record<string, { time: string; symbol: string; note: string }> = {
  Morning: { time: "06:00 — 11:59", symbol: "☀", note: "Start your day" },
  Afternoon: { time: "12:00 — 16:59", symbol: "◒", note: "Midday ritual" },
  Evening: { time: "17:00 — 20:59", symbol: "☼", note: "Wind down" },
  Bedtime: { time: "21:00 onwards", symbol: "☾", note: "Before rest" },
  Anytime: { time: "Whenever it suits you", symbol: "✳", note: "Flexible timing" },
};

export default function SupplementsScreen() {
  const { colors, resolvedMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
  const reduceMotion = Boolean(useReducedMotion());
  const pageOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const pageOffset = useSharedValue(reduceMotion ? 0 : 18);
  const progressValue = useSharedValue(0);
  const haloRotation = useSharedValue(0);
  const pageStyle = useAnimatedStyle(() => ({ opacity: pageOpacity.value, transform: [{ translateY: pageOffset.value }] }));
  const progressFillStyle = useAnimatedStyle(() => ({ width: `${progressValue.value * 100}%` }));
  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${haloRotation.value}deg` }, { scale: 1 + Math.sin((haloRotation.value * Math.PI) / 180) * 0.025 }],
  }));
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Supplement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ title: string; message: string; kind: "success" | "error" } | null>(null);
  const [name, setName] = useState("");
  const [dosage, setDosage] = useState("");
  const [time, setTime] = useState("");

  const mounted = useRef(true);
  const requestId = useRef(0);
  const onAccent = resolvedMode === "dark" ? colors.background : colors.white;
  const mutedSurface = colors.surfaceAlt;
  const todayLabel = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()), []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async (animated = false) => {
    const id = ++requestId.current;
    try {
      const items = await withTimeout(getSupplements(), LOAD_TIMEOUT_MS);
      if (!mounted.current || id !== requestId.current) return;
      if (animated) animate();
      setSupplements(items);
      setLoadError(false);
    } catch {
      if (!mounted.current || id !== requestId.current) return;
      setLoadError(true);
    } finally {
      if (mounted.current && id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const takenCount = useMemo(() => supplements.filter((item) => item.takenToday).length, [supplements]);
  const total = supplements.length;
  const progress = total ? takenCount / total : 0;

  useEffect(() => {
    pageOpacity.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
    pageOffset.value = withTiming(0, { duration: 650, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [pageOffset, pageOpacity]);

  useEffect(() => {
    progressValue.value = withTiming(progress, { duration: reduceMotion ? 0 : 700, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [progress, progressValue, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      haloRotation.value = 0;
      return;
    }
    haloRotation.value = withRepeat(
      withTiming(360, { duration: 18000, easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      haloRotation.value = 0;
    };
  }, [haloRotation, reduceMotion]);

  const allDone = total > 0 && takenCount === total;
  const remaining = Math.max(0, total - takenCount);
  const grouped = useMemo(() => {
    const order = ["Morning", "Afternoon", "Evening", "Bedtime", "Anytime"];
    return order.map((group) => ({
      name: group,
      items: supplements.filter((item) => getTimeGroup(item.time) === group),
    })).filter((group) => group.items.length > 0);
  }, [supplements]);

  function resetForm() { setName(""); setDosage(""); setTime(""); }
  function closeAdd() {
    if (saving) return;
    setShowAdd(false);
    resetForm();
  }

  async function handleAdd() {
    const trimmedName = name.trim();
    if (!trimmedName || saving) return;
    setSaving(true);
    try {
      await addSupplement(trimmedName, dosage.trim(), time.trim());
      setShowAdd(false);
      resetForm();
      setFeedback({ title: "Added to your ritual", message: `${trimmedName} is now part of your daily routine.`, kind: "success" });
      void load(true);
    } catch {
      setFeedback({ title: "Couldn’t save", message: "Your supplement wasn’t added. Please try again.", kind: "error" });
    } finally { setSaving(false); }
  }

  async function handleToggle(id: string) {
    const previous = supplements;
    animate();
    setSupplements((items) => items.map((item) => item.id === id ? { ...item, takenToday: !item.takenToday } : item));
    try {
      await toggleSupplement(id);
    } catch {
      animate();
      setSupplements(previous);
      setFeedback({ title: "Couldn’t update", message: "That change didn’t save. Please try again.", kind: "error" });
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    const item = deleteTarget;
    setDeleting(true);
    try {
      await deleteSupplement(item.id);
      setSupplements((items) => items.filter((entry) => entry.id !== item.id));
      setDeleteTarget(null);
      animate();
      setFeedback({ title: "Supplement removed", message: `${item.name} was removed from your routine.`, kind: "success" });
    } catch {
      setDeleteTarget(null);
      void load();
      setFeedback({ title: "Couldn’t delete", message: "The supplement could not be deleted. Please try again.", kind: "error" });
    } finally { setDeleting(false); }
  }

  const canSave = name.trim().length > 0 && !saving;

  return (
    <TabScreen title="Supplements" subtitle="A little care, every day">
      <Animated.ScrollView
        style={pageStyle}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 42 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
      >
        {loading ? <LoadingState /> : loadError && total === 0 ? (
          <ErrorState onRetry={() => { setLoading(true); void load(); }} />
        ) : (
          <>
            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(620)} style={styles.intro}>
              <View style={styles.introCopy}>
                <Text variant="caption" style={[styles.kicker, { color: colors.primary }]}>YOUR DAILY WELLNESS</Text>
                <Text variant="display" style={[styles.pageTitle, { color: colors.text }]}>Nourish{ "\n" }yourself.</Text>
                <Text variant="bodySmall" tone="muted" style={styles.dateText}>{todayLabel}</Text>
              </View>
<View
  style={[
    styles.introSeal,
    {
      backgroundColor: "transparent",
      borderColor: "transparent",
    },
  ]}
>
  <Image
    source={require("../../assets/images/anthrop.png")}
    style={styles.vitaLogo}
    resizeMode="contain"
    accessibilityLabel="Vita logo"
  />
</View>
            </Animated.View>

            <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(120).duration(580)} style={[styles.progressCard, { backgroundColor: colors.primary }]}>
              <Animated.View pointerEvents="none" style={[styles.progressOrb, { borderColor: `${onAccent}16` }, haloStyle]} />
              <View style={styles.progressHeader}>
                <View>
                  <Text variant="caption" style={[styles.cardEyebrow, { color: `${onAccent}B8` }]}>TODAY’S CONSISTENCY</Text>
                  <Text variant="heading2" style={{ color: onAccent, marginTop: 5 }}>{allDone ? "Routine complete" : total === 0 ? "Start your ritual" : "You’re showing up."}</Text>
                </View>
                <View style={[styles.percentBadge, { borderColor: `${onAccent}35`, backgroundColor: `${onAccent}12` }]}>
                  <Text variant="bodySmall" style={{ color: onAccent, fontWeight: "700" }}>{Math.round(progress * 100)}%</Text>
                </View>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: `${onAccent}24` }]}>
                <Animated.View style={[styles.progressFill, { backgroundColor: colors.ringExercise }, progressFillStyle]} />
              </View>
              <View style={styles.progressFooter}>
                <View>
                  <Text variant="heading2" style={{ color: onAccent }}>{takenCount}<Text variant="bodyMedium" style={{ color: `${onAccent}A8` }}> / {total} completed</Text></Text>
                  <Text variant="caption" style={{ color: `${onAccent}B8`, marginTop: 3 }}>{total === 0 ? "Add the essentials to begin" : allDone ? "A beautiful commitment to yourself." : `${remaining} ${remaining === 1 ? "step" : "steps"} remaining today`}</Text>
                </View>
                <View style={[styles.progressIcon, { backgroundColor: `${onAccent}14` }]}>
                  {allDone ? (
                    <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}>
                      <Text style={{ fontSize: 24, color: onAccent }}>✓</Text>
                    </Animated.View>
                  ) : null}
                </View>
              </View>
            </Animated.View>

            <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(220).duration(500)} style={styles.sectionHeading}>
              <View style={{ flex: 1 }}>
                <Text variant="heading2" style={{ color: colors.text }}>Your routine</Text>
                <Text variant="bodySmall" tone="muted" style={styles.sectionCaption}>{total ? "Thoughtfully timed, one day at a time." : "Build a routine that feels right for you."}</Text>
              </View>
              <Pressable onPress={() => setShowAdd(true)} accessibilityRole="button" style={({ pressed }) => [styles.addButton, { backgroundColor: colors.text, opacity: pressed ? 0.82 : 1 }]}>
                <Text style={{ color: colors.surface, fontSize: 20, lineHeight: 22 }}>＋</Text>
                <Text variant="bodySmall" style={{ color: colors.surface, fontWeight: "700" }}>Add new</Text>
              </Pressable>
            </Animated.View>

            {total === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                <Text variant="heading3" style={{ color: colors.text }}>Make space for better habits.</Text>
                <Text variant="bodySmall" tone="muted" style={styles.emptyDescription}>Add your supplements, set a preferred time, and keep your daily routine in one calm place.</Text>
                <Button label="Create your routine" onPress={() => setShowAdd(true)} />
              </View>
            ) : (
              <View style={styles.groupsWrap}>
                {grouped.map((group, groupIndex) => {
                  const meta = GROUP_META[group.name];
                  const groupTaken = group.items.filter((item) => item.takenToday).length;
                  return (
                    <Animated.View
                      key={group.name}
                      entering={reduceMotion ? undefined : FadeInDown.delay(250 + groupIndex * 115).duration(560).springify().damping(19)}
                      layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
                      style={styles.groupBlock}
                    >
                      <View style={styles.groupHeader}>
                        <View style={[styles.groupIcon, { backgroundColor: mutedSurface }]}><Text style={[styles.groupSymbol, { color: colors.primary }]}>{meta.symbol}</Text></View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text variant="heading3" style={{ color: colors.text }}>{group.name}</Text>
                          <Text variant="caption" tone="muted">{meta.time}</Text>
                        </View>
                        <Text variant="caption" style={{ color: colors.text, fontWeight: "700" }}>{groupTaken}/{group.items.length}</Text>
                      </View>
                      <View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                        {group.items.map((item, index) => {
                          const taken = !!item.takenToday;
                          return (
                            <Animated.View
                              key={item.id}
                              entering={reduceMotion ? undefined : FadeInUp.delay(90 + index * 65).duration(430).springify().damping(20)}
                              exiting={reduceMotion ? undefined : FadeOutUp.duration(190)}
                              layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
                              style={[styles.supplementRow, index < group.items.length - 1 && { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth }]}
                            >
                              <Pressable onPress={() => void handleToggle(item.id)} accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityHint="Mark this supplement as taken" accessibilityState={{ checked: taken }} style={({ pressed }) => [styles.checkHit, { opacity: pressed ? 0.68 : 1 }]}>
                                <View style={[styles.checkCircle, { borderColor: taken ? colors.ringExercise : colors.borderStrong, backgroundColor: taken ? colors.ringExercise : "transparent" }]}>
                                  {taken ? (
                                    <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().damping(11)}>
                                      <Text style={{ color: onAccent, fontSize: 15, fontWeight: "900" }}>✓</Text>
                                    </Animated.View>
                                  ) : null}
                                </View>
                              </Pressable>
                              <Pressable style={styles.itemCopy} onPress={() => void handleToggle(item.id)} onLongPress={() => setDeleteTarget(item)} delayLongPress={450} accessibilityHint="Tap to mark as taken. Press and hold to delete.">
                                <Text variant="bodyMedium" numberOfLines={1} style={[styles.itemName, { color: colors.text }, taken && styles.takenName]}>{item.name}</Text>
                                <View style={styles.itemMeta}>
                                  {!!item.dosage && <Text variant="caption" tone="muted" numberOfLines={1}>{item.dosage}</Text>}
                                  {!!item.dosage && !!item.time && <View style={[styles.metaDot, { backgroundColor: colors.borderStrong }]} />}
                                  {!!item.time && <Text variant="caption" tone="muted" numberOfLines={1}>{item.time}</Text>}
                                  {!item.dosage && !item.time && <Text variant="caption" tone="muted">Daily supplement</Text>}
                                </View>
                              </Pressable>
                              <Pressable onPress={() => setDeleteTarget(item)} accessibilityRole="button" accessibilityLabel={`More options for ${item.name}`} hitSlop={10} style={({ pressed }) => [styles.moreButton, { backgroundColor: pressed ? mutedSurface : "transparent" }]}>
                                <Text style={{ color: colors.text, fontSize: 21, lineHeight: 22 }}>···</Text>
                              </Pressable>
                            </Animated.View>
                          );
                        })}
                      </View>
                    </Animated.View>
                  );
                })}
              </View>
            )}

            {total > 0 ? (
              <View style={[styles.bottomNote, { backgroundColor: mutedSurface }]}>
                <Text style={{ color: colors.primary, fontSize: 17 }}></Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodySmall" style={{ color: colors.text, fontWeight: "700" }}>{allDone ? "You did it today." : "Consistency over perfection."}</Text>
                  <Text variant="caption" tone="muted">{allDone ? "Your daily supplement routine is complete." : "Tap the circle when you’ve taken a supplement."}</Text>
                </View>
              </View>
            ) : null}
          </>
        )}
      </Animated.ScrollView>

      {/* Add supplement bottom sheet */}
      <Modal visible={showAdd} transparent animationType="slide" onRequestClose={closeAdd} statusBarTranslucent>
        <View style={styles.modalContainer}>
          <Pressable style={styles.backdrop} onPress={closeAdd} accessibilityLabel="Close add supplement" />
          <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(420).springify().damping(18)} style={[styles.sheet, { backgroundColor: colors.surface, maxHeight: height - insets.top - spacing.md, paddingBottom: (keyboardHeight > 0 ? keyboardHeight : Math.max(insets.bottom, 16)) + 8 }]}>
            <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
              <View style={styles.sheetHeading}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="caption" style={{ color: colors.primary, fontWeight: "800", letterSpacing: 1.2 }}>PERSONALISE YOUR DAY</Text>
                  <Text variant="heading2" style={{ color: colors.text }}>Add a supplement</Text>
                  <Text variant="bodySmall" tone="muted">A few details make your routine easier to follow.</Text>
                </View>
                <Pressable onPress={closeAdd} disabled={saving} style={[styles.closeButton, { backgroundColor: mutedSurface }]} accessibilityRole="button" accessibilityLabel="Close">
                  <Text style={{ color: colors.text, fontSize: 21 }}>×</Text>
                </Pressable>
              </View>
              <TextField label="Supplement name" placeholder="e.g. Vitamin D3" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} />
              <TextField label="Dosage (optional)" placeholder="e.g. 1000 mg" value={dosage} onChangeText={setDosage} maxLength={40} />
              <View style={{ gap: spacing.sm }}>
                <Text variant="bodyMedium" style={{ color: colors.text }}>When do you take it?</Text>
                <TextField label="Preferred time" placeholder="Choose below or enter a time" value={time} onChangeText={setTime} maxLength={30} />
                <View style={styles.chips}>
                  {TIME_PRESETS.map((preset, index) => {
                    const active = time === preset;
                    return (
                      <Animated.View
                        key={preset}
                        entering={reduceMotion ? undefined : FadeInUp.delay(index * 55).duration(320)}
                      >
                        <Pressable onPress={() => setTime(active ? "" : preset)} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.chip, { backgroundColor: active ? colors.primary : mutedSurface, borderColor: active ? colors.primary : colors.line }]}>
                          <Text variant="caption" style={{ color: active ? onAccent : colors.text, fontWeight: "700" }}>{preset}</Text>
                        </Pressable>
                      </Animated.View>
                    );
                  })}
                </View>
              </View>
              <Button label={saving ? "Saving…" : "Save to my routine"} onPress={() => void handleAdd()} disabled={!canSave} loading={saving} />
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      {/* Delete confirmation */}
      <Modal visible={!!deleteTarget} transparent animationType="fade" onRequestClose={() => !deleting && setDeleteTarget(null)} statusBarTranslucent>
        <View style={styles.dialogOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !deleting && setDeleteTarget(null)} accessibilityLabel="Cancel delete" />
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(360).springify().damping(18)} style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <View style={[styles.dialogIcon, { backgroundColor: `${colors.red ?? "#C94B4B"}18` }]}><Text style={{ color: colors.red ?? "#C94B4B", fontSize: 25, fontWeight: "600" }}>×</Text></View>
            <Text variant="heading2" style={{ color: colors.text }}>Remove supplement?</Text>
            <Text variant="bodySmall" tone="muted" style={styles.dialogMessage}>{deleteTarget ? `${deleteTarget.name} will be removed from your daily routine.` : "This supplement will be removed from your daily routine."} This can’t be undone.</Text>
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setDeleteTarget(null)} disabled={deleting} style={[styles.dialogButton, { backgroundColor: mutedSurface }]}><Text variant="bodyMedium" style={{ color: colors.text, fontWeight: "700" }}>Keep it</Text></Pressable>
              <Pressable onPress={() => void confirmDelete()} disabled={deleting} style={[styles.dialogButton, { backgroundColor: colors.red ?? "#C94B4B", opacity: deleting ? 0.7 : 1 }]}>
                {deleting ? <ActivityIndicator color={colors.white} /> : <Text variant="bodyMedium" style={{ color: colors.white, fontWeight: "800" }}>Remove</Text>}
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* In-app feedback */}
      <Modal visible={!!feedback} transparent animationType="fade" onRequestClose={() => setFeedback(null)} statusBarTranslucent>
        <Pressable style={styles.feedbackOverlay} onPress={() => setFeedback(null)}>
          <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(360).springify().damping(18)} style={[styles.feedbackCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Animated.View
              entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}
              style={[styles.feedbackMark, { backgroundColor: feedback?.kind === "success" ? colors.ringExercise : (colors.red ?? colors.primary) }]}
            >
              <Text style={{ color: onAccent, fontWeight: "900" }}>{feedback?.kind === "success" ? "✓" : "!"}</Text>
            </Animated.View>
            <View style={styles.feedbackCopy}><Text variant="bodyMedium" style={{ color: colors.text }}>{feedback?.title ?? ""}</Text><Text variant="bodySmall" tone="secondary">{feedback?.message ?? ""}</Text></View>
            <Text variant="bodyMedium" style={{ color: colors.text }}>×</Text>
          </Animated.View>
        </Pressable>
      </Modal>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.xl },
  intro: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingTop: spacing.sm },
  introCopy: { flex: 1, gap: 5 },
  kicker: { fontSize: 10, letterSpacing: 1.8, fontWeight: "800" },
  pageTitle: { fontSize: 39, lineHeight: 43, letterSpacing: -1.6, fontWeight: "700", marginTop: 5 },
  dateText: { marginTop: 4, letterSpacing: 0.2 },
introSeal: {
  width: 76,
  height: 76,
  backgroundColor: "transparent",
  borderWidth: 0,
  alignItems: "center",
  justifyContent: "center",
},

vitaLogo: {
  width: 76,
  height: 76,
  backgroundColor: "transparent",
},
  
  progressCard: { overflow: "hidden", borderRadius: radius.card + 8, padding: spacing.xl, minHeight: 190, gap: spacing.lg },
  progressOrb: { position: "absolute", width: 210, height: 210, borderRadius: 105, borderWidth: 1, right: -100, top: -105 },
  progressHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md },
  cardEyebrow: { fontSize: 10, letterSpacing: 1.5, fontWeight: "800" },
  percentBadge: { minWidth: 55, height: 34, paddingHorizontal: 10, borderWidth: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 7, borderRadius: 5, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 5 },
  progressFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  progressIcon: { width: 43, height: 43, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  sectionCaption: { marginTop: 4, lineHeight: 19 },
  addButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 43, paddingHorizontal: spacing.lg, borderRadius: radius.pill },
  emptyCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card + 4, padding: spacing.xl, gap: spacing.md, alignItems: "flex-start" },
  emptySymbol: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: spacing.xs },
  emptyDescription: { lineHeight: 21, marginBottom: spacing.sm },
  groupsWrap: { gap: spacing.lg },
  groupBlock: { gap: spacing.sm },
  groupHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: 2 },
  groupIcon: { width: 42, height: 42, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  groupSymbol: { fontSize: 21 },
  groupCard: { borderRadius: radius.card + 3, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, overflow: "hidden" },
  supplementRow: { flexDirection: "row", alignItems: "center", minHeight: 78, paddingVertical: spacing.sm, gap: spacing.sm },
  checkHit: { minWidth: 42, minHeight: 48, alignItems: "center", justifyContent: "center" },
  checkCircle: { width: 27, height: 27, borderRadius: 14, borderWidth: 1.8, alignItems: "center", justifyContent: "center" },
  itemCopy: { flex: 1, justifyContent: "center", gap: 5, minWidth: 0, paddingVertical: 5 },
  itemName: { fontWeight: "700" },
  takenName: { textDecorationLine: "line-through", opacity: 0.58 },
  itemMeta: { flexDirection: "row", alignItems: "center", gap: 7 },
  metaDot: { width: 3, height: 3, borderRadius: 2 },
  moreButton: { width: 36, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  bottomNote: { borderRadius: radius.card, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  modalContainer: { flex: 1, justifyContent: "flex-end" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.48)" },
  sheet: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopLeftRadius: radius.card + 8, borderTopRightRadius: radius.card + 8, gap: spacing.lg },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: spacing.xs },
  sheetHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: 38, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dialogOverlay: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xl, backgroundColor: "rgba(0,0,0,0.5)" },
  dialog: { width: "100%", maxWidth: 420, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card + 4, padding: spacing.xl, alignItems: "flex-start", gap: spacing.md },
  dialogIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  dialogMessage: { lineHeight: 21 },
  dialogActions: { flexDirection: "row", alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.sm },
  dialogButton: { minHeight: 48, flex: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md },
  feedbackOverlay: { flex: 1, justifyContent: "flex-end", paddingHorizontal: spacing.lg, paddingBottom: 36, backgroundColor: "rgba(0,0,0,0.12)" },
  feedbackCard: { maxWidth: 520, width: "100%", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth },
  feedbackMark: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  feedbackCopy: { flex: 1, gap: 3 },
});
