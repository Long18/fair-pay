import { useCallback, useEffect, useMemo, useState } from "react";
import { isSameScene, visitSteps, type JourneyStep, type Scene, type Track } from "./flow";
import type { JourneySource } from "./use-debt-journey";

const STEP_MS = 1400;

/** Where the admin is: a step of the visit, or a screen beside it that the person never opened. */
interface Spot {
  personId: string | null;
  visitId: string | null;
  index: number;
  detour: Scene | null;
}

const NOWHERE: Spot = { personId: null, visitId: null, index: 0, detour: null };

/** Position, stepping and playback. The canvas, the story and the preview all follow this one place. */
export function useJourneyPlayer(source: JourneySource | undefined, tracks: Track[], initialPersonId: string | null) {
  const [spot, setSpot] = useState<Spot>({ ...NOWHERE, personId: initialPersonId });
  const [isPlaying, setIsPlaying] = useState(false);

  const stepsOf = useCallback(
    (track: Track, visitId: string | null): JourneyStep[] =>
      source ? visitSteps(track.person.id, visitId ? source.events.get(visitId) ?? [] : [], source.ledger) : [],
    [source],
  );
  /** Opens on the last screen the person saw: that is where they stopped. */
  const enter = useCallback((track: Track, visitId = track.visits[0]?.id ?? null): Spot => {
    const seen = stepsOf(track, visitId).filter((step) => step.seen).length;
    return { personId: track.person.id, visitId, index: Math.max(0, seen - 1), detour: null };
  }, [stepsOf]);

  const track = tracks.find((candidate) => candidate.person.id === spot.personId)
    ?? tracks.find((candidate) => candidate.stage !== "away")
    ?? tracks[0]
    ?? null;

  // The person or the visit can drop out when the data arrives or the date range changes
  const isValid = track?.person.id === spot.personId
    && (spot.visitId === null ? track.visits.length === 0 : track.visits.some((visit) => visit.id === spot.visitId));
  if (track && !isValid) {
    setSpot(enter(track));
    setIsPlaying(false);
  }

  const steps = useMemo(() => (track ? stepsOf(track, spot.visitId) : []), [track, spot.visitId, stepsOf]);
  const seenCount = steps.filter((step) => step.seen).length;
  const index = Math.min(spot.index, Math.max(0, steps.length - 1));
  const step = steps[index] ?? null;

  const goTo = useCallback((next: number) => {
    setIsPlaying(false);
    setSpot((current) => ({ ...current, index: Math.max(0, Math.min(next, steps.length - 1)), detour: null }));
  }, [steps.length]);
  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const previous = useCallback(() => goTo(spot.detour ? index : index - 1), [goTo, index, spot.detour]);

  /** A click inside the preview: on to where this person went next, else back to where they were, else a detour. */
  const openScene = useCallback((scene: Scene) => {
    const ahead = steps.findIndex((candidate, position) => position > index && isSameScene(candidate.scene, scene));
    if (ahead > 0) return goTo(ahead);
    if (spot.detour && step && isSameScene(step.scene, scene)) return goTo(index);
    const behind = steps.findLastIndex((candidate, position) => position < index && isSameScene(candidate.scene, scene));
    if (behind >= 0) return goTo(behind);
    setIsPlaying(false);
    setSpot((current) => ({ ...current, detour: scene }));
  }, [goTo, index, spot.detour, step, steps]);

  const pickPerson = useCallback((personId: string) => {
    const picked = tracks.find((candidate) => candidate.person.id === personId);
    if (!picked) return;
    setSpot(enter(picked));
    setIsPlaying(false);
  }, [enter, tracks]);
  const pickVisit = useCallback((visitId: string) => {
    if (!track) return;
    setSpot(enter(track, visitId));
    setIsPlaying(false);
  }, [enter, track]);

  const isAtEnd = index >= seenCount - 1;
  const togglePlay = useCallback(() => {
    if (!isPlaying) setSpot((current) => ({ ...current, detour: null, index: isAtEnd ? 0 : index }));
    setIsPlaying(!isPlaying);
  }, [index, isAtEnd, isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      if (isAtEnd) setIsPlaying(false);
      else setSpot((current) => ({ ...current, index: index + 1 }));
    }, isAtEnd ? 0 : STEP_MS);
    return () => clearTimeout(timer);
  }, [index, isAtEnd, isPlaying]);

  return {
    track,
    visitId: spot.visitId,
    steps,
    seenCount,
    index,
    step,
    scene: spot.detour ?? step?.scene ?? null,
    isDetour: !!spot.detour,
    isSeen: !spot.detour && !!step?.seen,
    isPlaying,
    goTo,
    next,
    previous,
    openScene,
    pickPerson,
    pickVisit,
    togglePlay,
  };
}

export type JourneyPlayer = ReturnType<typeof useJourneyPlayer>;
