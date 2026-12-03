import type { AppStateStatus } from "react-native";
import { AppState } from "react-native";

import {
  AudioManager,
  type AudioBufferSourceNode,
  type AudioContext,
  type GainNode,
} from "react-native-audio-api";

import type {
  Progression,
  SoundId,
  TimeSignature,
} from "@/features/progression/types";

import { getAudioContext, resumeAudioSession } from "./audioContext";
import { bassMidiNote, voiceLeadChord } from "./chords";
import { ensureLoopLoaded, getLoopBuffer, isLoopLoaded } from "./loopAudio";
import {
  hideMediaSession,
  showMediaSession,
  subscribeMediaControls,
  unsubscribeMediaControls,
  type MediaPlaybackState,
} from "./mediaSession";
import { scheduleMetronomeClick } from "./metronome";
import {
  ensureSoundLoaded,
  getPlayableSound,
  hasLoadedSound,
  isSoundLoaded,
} from "./samples/loader";
import { getVoice } from "./synth";
import type { VoiceHandle } from "./synth/types";
import type { MetronomeAccent } from "./timing";
import {
  beatUnitSeconds,
  gridStepAtOrAfter,
  gridStepTime,
  isCompoundMeter,
  metronomeAccent,
  secondsPerBar,
  slotGridSteps,
} from "./timing";

export interface ChordLooperState {
  progression: Progression | null;
  timeSignature: TimeSignature;
  isPlaying: boolean;
  loopEnabled: boolean;
  metronomeEnabled: boolean;
  quantizeEnabled: boolean;
}

export type GetChordLooperState = () => ChordLooperState;

export interface ChordLooperOptions {
  /** Called when non-looping playback finishes on its own. */
  onStopped?: () => void;
}

const LOOKAHEAD_MS = 25;
const LIVE_LOOKAHEAD_SECONDS = 0.35;
const BACKGROUND_LOOKAHEAD_SECONDS = 2.0;
const START_DELAY_SECONDS = 0.08;
/** Hard ceiling on live/scheduled voices; the oldest is stolen past this. */
const MAX_ACTIVE_VOICES = 16;
/** Larger cap while backgrounded, where the lookahead schedules further ahead. */
const BACKGROUND_MAX_ACTIVE_VOICES = 64;

/**
 * One precompiled grid step. Voice-leading, inversions and accents are computed
 * once on edit; the scheduler only reads these fields by integer index.
 */
interface CycleStep {
  midiNotes: readonly number[];
  bassMidiNote: number;
  accent: MetronomeAccent;
  /** Offset from the chord-group start, used for rhythmic attacks. */
  holdOffset: number;
  /** Exact root + quality + bass identity used by sustain ties. */
  chordKey: string;
  /** Length of the contiguous same-chord run, in grid steps. */
  sustainRunSteps: number;
  /** Offset from the start of the same-chord run, in grid steps. */
  sustainRunOffset: number;
  /** True where a rhythmic instrument should re-strike. */
  rhythmicAttack: boolean;
  /** Offset of the most recent rhythmic attack within the tied group. */
  attackOffset: number;
  /** Steps from here to the next rhythmic attack, or the group end. */
  stepsToNextAttack: number;
  /** Velocity for this rhythmic attack, derived from the metric accent. */
  rhythmicVelocity: number;
  slotIndex: number;
}
const MASTER_GAIN = 0.35;
const METRONOME_GAIN = 0.6;
const LOOP_GAIN = 0.55;
const SUSTAIN_VELOCITY = 0.85;
/** Bass roots sit under the chord bed at a slightly lower level. */
const BASS_VELOCITY_RATIO = 0.65;

export class ChordLooper {
  private readonly getState: GetChordLooperState;
  private readonly onStopped?: () => void;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private metronomeBus: GainNode | null = null;
  private loopBus: GainNode | null = null;
  /** Imported-loop occurrences, each re-triggered from an exact grid step. */
  private readonly loopSources = new Set<AudioBufferSourceNode>();
  private lastScheduledLoopCycle: number | null = null;
  private loopKey = "";
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopTimeout: ReturnType<typeof setTimeout> | null = null;

  private playing = false;
  private paused = false;
  private appState: string = AppState.currentState ?? "active";
  private appStateSubscription: { remove: () => void } | null = null;
  private interruptionSubscription: { remove: () => void } | null = null;
  private mediaControlsReady = false;

  /**
   * One integer grid step is one denominator note (eighth in x/8, quarter in
   * x/4). Every timestamp is derived from this anchor by multiplication -- no
   * accumulated floats -- so 6/8 bar wraps stay equidistant forever.
   */
  private gridAnchorTime = 0;
  private gridAnchorStep = 0;
  private stepSeconds = 0;
  private gridKey = "";
  /** Absolute grid step to schedule next. Incremented by exactly one. */
  private nextStepIndex = 0;
  /** Absolute step of the last sustained group that was struck. */
  private lastSustainGroupStart: number | null = null;
  /** Absolute step of the last rhythmic attack. */
  private lastRhythmicAttackStep: number | null = null;

  /** Precompiled loop cycle, rebuilt only when key/meter/chords change. */
  private cyclePlan: CycleStep[] = [];
  private cyclePlanSteps = 0;
  private cyclePlanStepsPerBar = 1;
  private cyclePlanSlots: Progression["slots"] | null = null;
  private cyclePlanTonic = -1;
  private cyclePlanBeatsPerBar = 0;
  private cyclePlanBeatUnit = 0;

  /** Audio-time anchor of the bar grid used to quantize starts. */
  private transportOrigin: number | null = null;
  /** Meter/tempo key the transport grid was anchored at. */
  private transportKey: string | null = null;
  /** Absolute step where a quantized stop lands; null when not stopping. */
  private stopBoundaryStep: number | null = null;

  private readonly activeVoices = new Set<VoiceHandle>();

  constructor(getState: GetChordLooperState, options: ChordLooperOptions = {}) {
    this.getState = getState;
    this.onStopped = options.onStopped;
  }

  private attachAppState(): void {
    this.appState = AppState.currentState ?? "active";
    if (this.appStateSubscription) {
      return;
    }
    this.appStateSubscription = AppState.addEventListener(
      "change",
      this.handleAppStateChange,
    );
  }

  private detachAppState(): void {
    this.appStateSubscription?.remove();
    this.appStateSubscription = null;
    this.appState = AppState.currentState ?? "active";
  }

  private handleAppStateChange = (next: AppStateStatus): void => {
    this.appState = next;
    if (this.playing && !this.paused) {
      // Immediately fill the larger background horizon before the interval is
      // throttled by the OS.
      this.scheduleAhead();
    }
  };

  private updateMediaSession(state: MediaPlaybackState): void {
    const progression = this.getState().progression;
    if (progression) {
      void showMediaSession(progression, state);
    }
  }

  private ensureMediaControls(): void {
    if (this.mediaControlsReady) {
      return;
    }

    subscribeMediaControls({
      onPlay: () => {
        if (!this.playing) {
          return;
        }
        this.paused = false;
        void resumeAudioSession().then(() => {
          this.updateMediaSession("playing");
          this.scheduleAhead();
        });
      },
      onPause: () => {
        if (!this.playing) {
          return;
        }
        this.paused = true;
        void this.ctx?.suspend().catch(() => {});
        this.updateMediaSession("paused");
      },
      onStop: () => {
        this.stopNow();
      },
    });
    this.mediaControlsReady = true;
  }

  private ensureInterruptionObserver(): void {
    if (this.interruptionSubscription) {
      return;
    }

    this.interruptionSubscription = AudioManager.addSystemEventListener(
      "interruption",
      (event) => {
        if (event.type === "began") {
          this.paused = true;
          void this.ctx?.suspend().catch(() => {});
          this.updateMediaSession("paused");
          return;
        }

        if (event.shouldResume) {
          this.paused = false;
          void resumeAudioSession().then(() => {
            this.updateMediaSession("playing");
            this.scheduleAhead();
          });
        } else {
          this.stopNow();
        }
      },
    );
  }

  private teardownMediaSession(): void {
    unsubscribeMediaControls();
    this.mediaControlsReady = false;
    this.interruptionSubscription?.remove();
    this.interruptionSubscription = null;
    hideMediaSession();
    this.detachAppState();

    // iOS removes the Now Playing controls once the context is suspended. Check
    // again on the next tick so an immediate restart is not suspended by a
    // stale teardown.
    const ctx = this.ctx;
    queueMicrotask(() => {
      if (!this.playing) {
        void ctx?.suspend().catch(() => {});
      }
    });
  }

  start(): void {
    if (this.playing) {
      // A quantized stop may be pending; pressing play cancels it. If the user
      // paused from the lock screen, this also resumes the suspended graph.
      this.stopBoundaryStep = null;
      this.paused = false;
      void resumeAudioSession().then(() => {
        this.updateMediaSession("playing");
        this.scheduleAhead();
      });
      return;
    }

    const ctx = getAudioContext();
    this.ctx = ctx;
    this.ensureBuses(ctx);
    void resumeAudioSession();

    this.playing = true;
    this.paused = false;
    this.stopBoundaryStep = null;
    this.nextStepIndex = 0;
    this.gridAnchorStep = 0;
    this.gridAnchorTime = 0;
    this.stepSeconds = 0;
    this.gridKey = "";
    this.lastSustainGroupStart = null;
    this.lastRhythmicAttackStep = null;
    this.lastScheduledLoopCycle = null;
    this.loopKey = "";
    this.stopLoopSources(ctx.currentTime);
    this.clearStopTimeout();

    this.attachAppState();
    this.ensureMediaControls();
    this.ensureInterruptionObserver();
    this.updateMediaSession("playing");

    // Delay the first chord until the selected preset's samples and any
    // imported loop are decoded, so playback never starts silent or glitchy.
    const state = this.getState();
    const sound = state.progression?.sound;
    const loopUri = state.progression?.loop?.uri;
    const needsSound = sound !== undefined && !isSoundLoaded(sound);
    const needsLoop = loopUri !== undefined && !isLoopLoaded(loopUri);

    if (needsSound || needsLoop) {
      void Promise.all([
        sound !== undefined ? ensureSoundLoaded(sound) : Promise.resolve(true),
        loopUri !== undefined
          ? ensureLoopLoaded(loopUri)
          : Promise.resolve(true),
      ]).then(([soundReady]) => {
        if (!this.playing) {
          return;
        }
        // A failed preset may still fall back to another loaded sound, but with
        // nothing decoded at all there is nothing to hear: stop cleanly and let
        // the banner offer a retry.
        if (soundReady || hasLoadedSound()) {
          this.beginScheduling(ctx);
        } else {
          this.stopNow();
        }
      });
      return;
    }

    this.beginScheduling(ctx);
  }

  private beginScheduling(ctx: AudioContext): void {
    const state = this.getState();
    const progression = state.progression;
    const stepSeconds = progression
      ? beatUnitSeconds(progression.bpm, state.timeSignature)
      : 0;
    const barSeconds = progression
      ? secondsPerBar(progression.bpm, state.timeSignature)
      : 0;
    const key = this.computeGridKey(state);
    if (progression) {
      this.ensureCyclePlan(progression, state.timeSignature);
    }
    const earliest = ctx.currentTime + START_DELAY_SECONDS;

    // Anchor a bar grid for quantization. Tempo/meter changes re-anchor so a
    // stale grid never shifts under the next run.
    if (this.transportOrigin === null || this.transportKey !== key) {
      this.transportOrigin = earliest;
      this.transportKey = key;
    }

    let firstTime = earliest;
    if (
      state.quantizeEnabled &&
      barSeconds > 0 &&
      this.transportOrigin !== null
    ) {
      firstTime = this.nextBarBoundary(earliest, barSeconds);
    }

    // Re-anchor to the actual first chord; for quantized starts this is a whole
    // number of bars from the previous origin, so the grid stays aligned.
    this.transportOrigin = firstTime;
    this.transportKey = key;

    // Absolute grid step 0 is the first chord. All later timestamps are
    // `gridAnchorTime + (step - gridAnchorStep) * stepSeconds`.
    this.gridAnchorTime = firstTime;
    this.gridAnchorStep = 0;
    this.nextStepIndex = 0;
    this.stepSeconds = stepSeconds;
    this.gridKey = key;
    this.lastSustainGroupStart = null;
    this.lastRhythmicAttackStep = null;

    this.updateMediaSession("playing");
    this.timer = setInterval(this.scheduleAhead, LOOKAHEAD_MS);
    this.scheduleAhead();
  }

  private computeGridKey(state: ChordLooperState): string {
    const progression = state.progression;
    return `${progression?.bpm ?? 0}:${state.timeSignature.beatsPerBar}:${state.timeSignature.beatUnit}`;
  }

  /**
   * Compile voice-led notes, bass roots and accents once per edit. The cache is
   * invalidated by reference when slots, key or meter change; BPM changes do
   * not recompile because only `stepSeconds` differs.
   */
  private ensureCyclePlan(
    progression: Progression,
    timeSignature: TimeSignature,
  ): void {
    const slots = progression.slots;
    const beatsPerBar = Math.max(1, Math.round(timeSignature.beatsPerBar));

    if (
      this.cyclePlanSlots === slots &&
      this.cyclePlanTonic === progression.tonic &&
      this.cyclePlanBeatsPerBar === beatsPerBar &&
      this.cyclePlanBeatUnit === timeSignature.beatUnit
    ) {
      return;
    }

    const slotSteps: number[] = [];
    const slotNotes: (readonly number[])[] = [];
    const slotBass: number[] = [];
    const stepSlotIndex: number[] = [];
    let totalSteps = 0;
    let previousVoicing: readonly number[] | null = null;

    for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
      const slot = slots[slotIndex];
      const steps = slotGridSteps(slot);
      const midiNotes = voiceLeadChord(
        slot,
        progression.tonic,
        previousVoicing,
      );
      previousVoicing = midiNotes;
      slotSteps.push(steps);
      slotNotes.push(midiNotes);
      slotBass.push(bassMidiNote(slot, progression.tonic));

      for (let offset = 0; offset < steps; offset += 1) {
        stepSlotIndex[totalSteps + offset] = slotIndex;
      }
      totalSteps += steps;
    }

    // Adjacent slots with the exact same chord form one tie group: sustained
    // instruments hold across them instead of re-striking at the slot boundary.
    interface ChordGroup {
      startStep: number;
      steps: number;
      firstSlotIndex: number;
      slotOffsets: number[];
    }

    const groups: ChordGroup[] = [];
    let cursor = 0;

    for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
      const slot = slots[slotIndex];
      const steps = slotSteps[slotIndex];
      const last = groups[groups.length - 1];
      const firstSlot = last ? slots[last.firstSlotIndex] : undefined;

      if (
        last &&
        firstSlot &&
        firstSlot.semitone === slot.semitone &&
        firstSlot.quality === slot.quality
      ) {
        last.slotOffsets.push(cursor - last.startStep);
        last.steps += steps;
      } else {
        groups.push({
          startStep: cursor,
          steps,
          firstSlotIndex: slotIndex,
          slotOffsets: [0],
        });
      }

      cursor += steps;
    }

    const compound = isCompoundMeter(timeSignature);
    const plan: CycleStep[] = new Array(totalSteps);

    for (const group of groups) {
      // Rhythmic instruments attack on every slot onset plus each compound
      // main pulse (bar beat 1 and beat 4 in 6/8), never on weak clicks.
      const attackOffsets = new Set<number>(group.slotOffsets);
      if (compound) {
        for (let offset = 0; offset < group.steps; offset += 1) {
          if ((group.startStep + offset) % 3 === 0) {
            attackOffsets.add(offset);
          }
        }
      }

      const sortedAttacks = [...attackOffsets].sort((a, b) => a - b);
      const midiNotes = slotNotes[group.firstSlotIndex];
      const bass = slotBass[group.firstSlotIndex];
      const firstSlot = slots[group.firstSlotIndex];
      // Same root (semitone), quality and bass note = one sustained chord.
      const chordKey = `${firstSlot.semitone}:${firstSlot.quality}:${bass}`;
      let activeAttackOffset = 0;
      let nextAttackIndex = 0;

      for (let offset = 0; offset < group.steps; offset += 1) {
        if (attackOffsets.has(offset)) {
          activeAttackOffset = offset;
        }
        while (
          nextAttackIndex < sortedAttacks.length &&
          sortedAttacks[nextAttackIndex] <= offset
        ) {
          nextAttackIndex += 1;
        }

        const nextAttack = sortedAttacks[nextAttackIndex] ?? group.steps;
        const absoluteStep = group.startStep + offset;
        const accent = metronomeAccent(timeSignature, absoluteStep);
        const rhythmicVelocity =
          accent === "primary" ? 0.95 : accent === "secondary" ? 0.82 : 0.78;

        plan[absoluteStep] = {
          midiNotes,
          bassMidiNote: bass,
          accent,
          holdOffset: offset,
          chordKey,
          sustainRunSteps: group.steps,
          sustainRunOffset: offset,
          rhythmicAttack: attackOffsets.has(offset),
          attackOffset: activeAttackOffset,
          stepsToNextAttack: Math.max(1, nextAttack - offset),
          rhythmicVelocity,
          slotIndex: stepSlotIndex[absoluteStep],
        };
      }
    }

    // Compute contiguous same-chord runs cyclically. Sustained instruments use
    // this instead of slot grouping, so a repeated chord is struck exactly once
    // even when it wraps across the loop boundary.
    if (totalSteps > 0) {
      const keys = plan.map((step) => step.chordKey);
      const firstKey = keys[0];
      const allSame = keys.every((key) => key === firstKey);

      if (allSame) {
        for (let index = 0; index < totalSteps; index += 1) {
          plan[index].sustainRunOffset = index;
          plan[index].sustainRunSteps = totalSteps;
        }
      } else {
        let boundary = 0;
        for (let index = 0; index < totalSteps; index += 1) {
          if (keys[index] !== keys[(index - 1 + totalSteps) % totalSteps]) {
            boundary = index;
            break;
          }
        }

        let processed = 0;
        while (processed < totalSteps) {
          const start = (boundary + processed) % totalSteps;
          const key = keys[start];
          let length = 0;

          while (
            length < totalSteps &&
            keys[(boundary + processed + length) % totalSteps] === key
          ) {
            length += 1;
          }

          for (let offset = 0; offset < length; offset += 1) {
            const step = plan[(boundary + processed + offset) % totalSteps];
            step.sustainRunOffset = offset;
            step.sustainRunSteps = length;
          }

          processed += length;
        }
      }
    }

    this.cyclePlan = plan;
    this.cyclePlanSteps = totalSteps;
    this.cyclePlanStepsPerBar = beatsPerBar;
    this.cyclePlanSlots = slots;
    this.cyclePlanTonic = progression.tonic;
    this.cyclePlanBeatsPerBar = beatsPerBar;
    this.cyclePlanBeatUnit = timeSignature.beatUnit;
  }

  /** First bar boundary at or after `at` on the current transport grid. */
  private nextBarBoundary(at: number, barSeconds: number): number {
    const origin = this.transportOrigin ?? at;
    const bars = Math.max(0, Math.ceil((at - origin) / barSeconds - 1e-9));
    return origin + bars * barSeconds;
  }

  /** Audio time of an absolute integer grid step. */
  private timeForStep(stepIndex: number): number {
    return gridStepTime(
      this.gridAnchorTime,
      stepIndex - this.gridAnchorStep,
      this.stepSeconds,
    );
  }

  /**
   * Stop playback.
   *
   * With quantization enabled the current bar is allowed to finish and the
   * stop lands on the next downbeat. `immediate` (used on unmount) and a second
   * stop request bypass that and cut playback at once.
   */
  stop(immediate = false): void {
    if (this.paused) {
      this.stopNow();
      return;
    }

    if (
      !immediate &&
      this.playing &&
      this.ctx &&
      this.gridAnchorTime > 0 &&
      this.getState().quantizeEnabled
    ) {
      // A repeated stop request means "stop now".
      if (this.stopBoundaryStep !== null) {
        this.stopNow();
        return;
      }

      const state = this.getState();
      if (!state.progression || this.stepSeconds <= 0) {
        this.stopNow();
        return;
      }

      const stepsPerBar = Math.max(
        1,
        Math.round(state.timeSignature.beatsPerBar),
      );

      // Quantized start is still pending: stopping cancels it at the anchor.
      if (this.ctx.currentTime < this.gridAnchorTime) {
        this.stopBoundaryStep = this.gridAnchorStep;
        return;
      }

      const relativeStep = Math.floor(
        (this.ctx.currentTime - this.gridAnchorTime) / this.stepSeconds + 1e-9,
      );
      const absoluteStep = this.gridAnchorStep + Math.max(0, relativeStep);
      const currentBar = Math.floor(absoluteStep / stepsPerBar + 1e-9);
      this.stopBoundaryStep = (currentBar + 1) * stepsPerBar;
      return;
    }

    this.stopNow();
  }

  /** Cut playback immediately and report that it stopped. */
  private stopNow(): void {
    this.playing = false;
    this.paused = false;
    this.stopBoundaryStep = null;
    this.clearStopTimeout();

    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    const now = this.ctx ? this.ctx.currentTime + 0.02 : 0;
    this.stopLoopSources(now);
    for (const voice of this.activeVoices) {
      voice.stop(now);
    }
    this.activeVoices.clear();

    this.nextStepIndex = 0;
    this.gridAnchorStep = 0;
    this.gridAnchorTime = 0;
    this.stepSeconds = 0;
    this.gridKey = "";
    this.lastSustainGroupStart = null;
    this.lastRhythmicAttackStep = null;
    this.lastScheduledLoopCycle = null;
    this.loopKey = "";

    this.teardownMediaSession();
    this.onStopped?.();
  }

  /**
   * Index of the chord slot that is audible at the current audio time, or
   * `null` when nothing is playing. Used to drive the on-screen indicator.
   */
  getActiveSlotIndex(): number | null {
    return this.getActivePosition()?.slotIndex ?? null;
  }

  /**
   * Current absolute integer grid step from the audio clock. Computing this on
   * demand avoids per-step timers and long-lived timeline entries.
   */
  getCurrentStep(): number | null {
    const ctx = this.ctx;
    if (!ctx || !this.playing || this.stepSeconds <= 0) {
      return null;
    }
    if (ctx.currentTime < this.gridAnchorTime) {
      return null;
    }

    const elapsedSteps = Math.floor(
      (ctx.currentTime - this.gridAnchorTime) / this.stepSeconds + 1e-9,
    );
    return this.gridAnchorStep + Math.max(0, elapsedSteps);
  }

  /**
   * Audible slot plus the bar it falls in, derived directly from the grid so
   * the playhead never allocates timeline entries or JS timers.
   */
  getActivePosition(): { slotIndex: number; barIndex: number } | null {
    const absoluteStep = this.getCurrentStep();
    if (absoluteStep === null) {
      return null;
    }

    const totalSteps = this.cyclePlanSteps;
    if (totalSteps <= 0) {
      return null;
    }

    // While a non-looping pass rings out, keep the final chord highlighted.
    const loopStep = this.getState().loopEnabled
      ? ((absoluteStep % totalSteps) + totalSteps) % totalSteps
      : Math.min(absoluteStep, totalSteps - 1);
    const planStep = this.cyclePlan[loopStep];
    if (!planStep) {
      return null;
    }

    return {
      slotIndex: planStep.slotIndex,
      barIndex: Math.floor(loopStep / this.cyclePlanStepsPerBar),
    };
  }

  private ensureBuses(ctx: AudioContext): void {
    if (!this.master) {
      const master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
      this.master = master;
    }

    if (!this.metronomeBus) {
      const bus = ctx.createGain();
      bus.gain.value = METRONOME_GAIN;
      bus.connect(ctx.destination);
      this.metronomeBus = bus;
    }

    if (!this.loopBus) {
      const bus = ctx.createGain();
      bus.gain.value = LOOP_GAIN;
      bus.connect(ctx.destination);
      this.loopBus = bus;
    }
  }

  /**
   * Trigger one imported-loop occurrence from an exact grid step. No source
   * loops natively: each cycle is started from `gridAnchorTime + step * stepSeconds`
   * so sample-rate rounding cannot accumulate phase drift against the chords.
   */
  private scheduleLoopCycle(
    ctx: AudioContext,
    startTime: number,
    remainingSeconds: number,
    offsetSeconds: number,
  ): void {
    const loop = this.getState().progression?.loop;
    const buffer = loop ? getLoopBuffer(loop.uri) : undefined;
    const destination = this.loopBus;
    if (
      !loop ||
      !buffer ||
      !destination ||
      buffer.duration <= 0 ||
      this.stepSeconds <= 0
    ) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    // v1 loops are validated at the exact progression tempo: never stretch.
    source.playbackRate.value = 1.0;
    // Deliberately finite: the next occurrence is re-triggered on the grid.
    source.loop = false;

    const trimStart = loop.trimStartSeconds ?? 0;
    const bufferOffset = Math.min(
      Math.max(0, trimStart + offsetSeconds),
      Math.max(0, buffer.duration - 1e-4),
    );
    const when = Math.max(startTime, ctx.currentTime);

    source.connect(destination);
    source.start(when, bufferOffset);
    // Stop on the exact grid boundary, not the buffer's native duration.
    source.stop(when + Math.max(0.01, remainingSeconds));

    source.onended = () => {
      source.onended = null;
      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        source.buffer = null;
      } catch {
        // The source may already be detached.
      }
      this.loopSources.delete(source);
    };

    this.loopSources.add(source);
  }

  /** Stop every imported-loop occurrence at `time` and clear the references. */
  private stopLoopSources(time: number): void {
    const at = Math.max(time, this.ctx?.currentTime ?? time);
    for (const source of this.loopSources) {
      try {
        source.stop(at);
      } catch {
        // Already stopped.
      }
    }
    this.loopSources.clear();
  }

  private scheduleAhead = (): void => {
    const ctx = this.ctx;
    const master = this.master;
    const metronomeBus = this.metronomeBus;
    if (!ctx || !master || !metronomeBus || !this.playing || this.paused) {
      return;
    }

    const state = this.getState();
    const progression = state.progression;
    if (!progression || progression.slots.length === 0) {
      return;
    }

    // If the selected sound is still decoding, let it finish in the background.
    // A failed preset falls back to any other loaded sound so the transport is
    // never silently broken.
    if (!isSoundLoaded(progression.sound)) {
      void ensureSoundLoaded(progression.sound);
    }
    const sound = getPlayableSound(progression.sound);
    if (!isSoundLoaded(sound)) {
      // Nothing is playable: stop cleanly instead of running a silent timer.
      if (!hasLoadedSound()) {
        this.stopNow();
      }
      return;
    }

    // The one atomic grid unit: a quarter in x/4, an eighth in x/8. In 6/8 this
    // is exactly (60 / bpm) / 2, so six clicks fill one bar with no compression.
    const stepSeconds = beatUnitSeconds(progression.bpm, state.timeSignature);
    if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) {
      return;
    }

    // Compile once on edit; the timer loop below only reads integer indices.
    this.ensureCyclePlan(progression, state.timeSignature);
    const totalSteps = this.cyclePlanSteps;
    if (totalSteps <= 0) {
      return;
    }
    const stepsPerBar = this.cyclePlanStepsPerBar;

    // A tempo/meter change re-anchors the same absolute step index to a fresh
    // time, so the loop position is preserved without ever adding durations.
    const gridKey = this.computeGridKey(state);
    if (this.gridKey !== gridKey) {
      const nextTime =
        this.stepSeconds > 0 ? this.timeForStep(this.nextStepIndex) : 0;
      this.gridAnchorTime = Math.max(
        nextTime,
        ctx.currentTime + START_DELAY_SECONDS,
      );
      this.gridAnchorStep = this.nextStepIndex;
      this.stepSeconds = stepSeconds;
      this.gridKey = gridKey;
      this.lastScheduledLoopCycle = null;
      this.updateMediaSession(this.paused ? "paused" : "playing");
    }

    const now = ctx.currentTime;

    // Changing the imported loop invalidates its scheduled occurrences.
    const loopConfigKey = progression.loop
      ? `${progression.loop.uri}:${progression.loop.bars}`
      : "";
    if (this.loopKey !== loopConfigKey) {
      this.loopKey = loopConfigKey;
      this.lastScheduledLoopCycle = null;
      this.stopLoopSources(now);
    }

    // Guard against JS-thread stalls: jump straight to the next future grid
    // step instead of firing a burst of stale events into the audio graph.
    if (this.timeForStep(this.nextStepIndex) < now) {
      const futureStep =
        this.gridAnchorStep +
        gridStepAtOrAfter(this.gridAnchorTime, now, this.stepSeconds);
      if (futureStep > this.nextStepIndex) {
        this.nextStepIndex = futureStep;
      }
    }

    const horizon =
      now +
      (this.appState === "active"
        ? LIVE_LOOKAHEAD_SECONDS
        : BACKGROUND_LOOKAHEAD_SECONDS);

    // Articulation follows the user's selected preset, even if the timbre falls
    // back to another loaded sound.
    const sustainedInstrument =
      progression.sound === "pad" || progression.sound === "organ";

    while (this.playing) {
      const eventTime = this.timeForStep(this.nextStepIndex);
      if (eventTime >= horizon) {
        break;
      }

      if (
        this.stopBoundaryStep !== null &&
        this.nextStepIndex >= this.stopBoundaryStep
      ) {
        this.finishAt(this.timeForStep(this.stopBoundaryStep));
        return;
      }

      if (!state.loopEnabled && this.nextStepIndex >= totalSteps) {
        // Let the last chord ring out, then stop scheduling.
        this.finishAfterCurrentPass(this.timeForStep(totalSteps));
        return;
      }

      const loopStep =
        ((this.nextStepIndex % totalSteps) + totalSteps) % totalSteps;
      const planStep = this.cyclePlan[loopStep];
      if (!planStep) {
        this.nextStepIndex += 1;
        continue;
      }

      const groupStart = this.nextStepIndex - planStep.holdOffset;

      if (sustainedInstrument) {
        // Pad/Organ: one strike per contiguous same-chord run, held for its full
        // length. A dedicated field means rhythmic history can never re-strike
        // it, and the run is cyclic so loop-boundary ties hold too.
        const sustainRunStart = this.nextStepIndex - planStep.sustainRunOffset;
        if (this.lastSustainGroupStart !== sustainRunStart) {
          const remainingSteps =
            planStep.sustainRunSteps - planStep.sustainRunOffset;
          this.scheduleChord(
            ctx,
            master,
            sound,
            planStep.midiNotes,
            planStep.bassMidiNote,
            eventTime,
            remainingSteps * stepSeconds,
            SUSTAIN_VELOCITY,
          );
          this.lastSustainGroupStart = sustainRunStart;
        }
      } else {
        // Keys/Pluck: rhythmic comping on slot onsets and compound main pulses.
        const currentAttackStep = groupStart + planStep.attackOffset;
        const missedAttack =
          this.lastRhythmicAttackStep === null ||
          this.lastRhythmicAttackStep < currentAttackStep;

        if (
          missedAttack ||
          (planStep.rhythmicAttack &&
            this.lastRhythmicAttackStep !== this.nextStepIndex)
        ) {
          this.scheduleChord(
            ctx,
            master,
            sound,
            planStep.midiNotes,
            planStep.bassMidiNote,
            eventTime,
            planStep.stepsToNextAttack * stepSeconds,
            planStep.rhythmicVelocity,
          );
          this.lastRhythmicAttackStep = this.nextStepIndex;
        }
      }

      if (state.metronomeEnabled) {
        // Accent is precompiled, so no meter math runs in the timer loop.
        this.scheduleClick(ctx, metronomeBus, eventTime, planStep.accent);
      }

      // Imported loop occurrences are re-triggered from this exact grid step.
      const loop = progression.loop;
      if (loop) {
        const loopCycleSteps = Math.max(1, Math.round(loop.bars)) * stepsPerBar;
        const relativeStep = this.nextStepIndex - this.gridAnchorStep;
        const cycleIndex = Math.floor(relativeStep / loopCycleSteps);
        if (this.lastScheduledLoopCycle !== cycleIndex) {
          const offsetSteps = relativeStep - cycleIndex * loopCycleSteps;
          const remainingSteps = loopCycleSteps - offsetSteps;
          this.scheduleLoopCycle(
            ctx,
            eventTime,
            remainingSteps * stepSeconds,
            offsetSteps * stepSeconds,
          );
          this.lastScheduledLoopCycle = cycleIndex;
        }
      }

      this.nextStepIndex += 1;
    }
  };

  private scheduleChord(
    ctx: AudioContext,
    master: GainNode,
    sound: SoundId,
    notes: readonly number[],
    bassNote: number,
    startTime: number,
    durationSeconds: number,
    velocity: number,
  ): void {
    if (durationSeconds <= 0) {
      return;
    }

    const voice = getVoice(sound);

    for (const midiNote of notes) {
      let handle: VoiceHandle | null = null;
      handle = voice.playNote(
        ctx,
        master,
        midiNote,
        startTime,
        durationSeconds,
        velocity,
        () => {
          if (handle) {
            this.activeVoices.delete(handle);
          }
        },
      );
      this.registerVoice(handle);
    }

    let bass: VoiceHandle | null = null;
    bass = voice.playNote(
      ctx,
      master,
      bassNote,
      startTime,
      durationSeconds,
      velocity * BASS_VELOCITY_RATIO,
      () => {
        if (bass) {
          this.activeVoices.delete(bass);
        }
      },
    );
    this.registerVoice(bass);
  }

  private scheduleClick(
    ctx: AudioContext,
    bus: GainNode,
    time: number,
    accent: MetronomeAccent,
  ): void {
    let click: VoiceHandle | null = null;
    click = scheduleMetronomeClick(ctx, bus, time, accent, () => {
      if (click) {
        this.activeVoices.delete(click);
      }
    });
    this.registerVoice(click);
  }

  /**
   * Track a voice and steal the oldest one when the cap is reached, so release
   * tails can never pile up into an unbounded native audio graph.
   */
  private registerVoice(handle: VoiceHandle): void {
    const cap =
      this.appState === "active"
        ? MAX_ACTIVE_VOICES
        : BACKGROUND_MAX_ACTIVE_VOICES;
    if (this.activeVoices.size >= cap) {
      const oldest = this.activeVoices.values().next().value as
        VoiceHandle | undefined;
      if (oldest) {
        this.activeVoices.delete(oldest);
        oldest.stop(this.ctx?.currentTime ?? 0);
      }
    }
    this.activeVoices.add(handle);
  }

  private finishAfterCurrentPass(endTime: number): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    // Scheduling has ended, but the final chord keeps ringing. Keep reporting
    // it as playing until the audio actually stops.
    this.stopBoundaryStep = null;
    this.stopLoopSources(endTime);

    const remainingMs = this.ctx
      ? Math.max(0, (endTime - this.ctx.currentTime) * 1000)
      : 0;

    this.clearStopTimeout();
    this.stopTimeout = setTimeout(() => {
      this.stopTimeout = null;
      this.playing = false;
      this.paused = false;
      this.nextStepIndex = 0;
      this.lastSustainGroupStart = null;
      this.lastRhythmicAttackStep = null;
      this.activeVoices.clear();
      this.teardownMediaSession();
      this.onStopped?.();
    }, remainingMs);
  }

  /** End a quantized stop on `time`: fade everything out at the downbeat. */
  private finishAt(time: number): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopBoundaryStep = null;

    this.stopLoopSources(time);
    for (const voice of this.activeVoices) {
      voice.stop(time);
    }
    // Do not wait for `onended` to release the JS set when the transport is
    // being torn down; the handles have already been stopped.
    this.activeVoices.clear();

    const remainingMs = this.ctx
      ? Math.max(0, (time - this.ctx.currentTime) * 1000)
      : 0;

    this.clearStopTimeout();
    this.stopTimeout = setTimeout(() => {
      this.stopTimeout = null;
      this.playing = false;
      this.paused = false;
      this.nextStepIndex = 0;
      this.lastSustainGroupStart = null;
      this.lastRhythmicAttackStep = null;
      this.teardownMediaSession();
      this.onStopped?.();
    }, remainingMs + 30);
  }

  private clearStopTimeout(): void {
    if (this.stopTimeout !== null) {
      clearTimeout(this.stopTimeout);
      this.stopTimeout = null;
    }
  }
}
