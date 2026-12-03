import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGridPlan,
  gridTiming,
  metronomeAccent,
  slotAtGridStep,
} from "../src/features/playback/timing.ts";

const BPM = 120;
const BARS = 4;
const START_TIME = 10;

const METERS = [
  {
    name: "4/4",
    timeSignature: { beatsPerBar: 4, beatUnit: 4 },
    stepsPerBar: 4,
    stepSeconds: 0.5,
    accents: ["primary", "weak", "weak", "weak"],
  },
  {
    name: "3/4",
    timeSignature: { beatsPerBar: 3, beatUnit: 4 },
    stepsPerBar: 3,
    stepSeconds: 0.5,
    accents: ["primary", "weak", "weak"],
  },
  {
    name: "6/8",
    timeSignature: { beatsPerBar: 6, beatUnit: 8 },
    stepsPerBar: 6,
    stepSeconds: 0.25,
    accents: ["primary", "weak", "weak", "secondary", "weak", "weak"],
  },
  {
    name: "7/8",
    timeSignature: { beatsPerBar: 7, beatUnit: 8 },
    stepsPerBar: 7,
    stepSeconds: 0.25,
    accents: [
      "primary",
      "weak",
      "secondary",
      "weak",
      "secondary",
      "weak",
      "weak",
    ],
  },
];

function barSlots(beatsPerBar) {
  return Array.from({ length: BARS }, () => ({
    semitone: 0,
    quality: "maj",
    beats: beatsPerBar,
  }));
}

test("grid timing uses one atomic denominator-note unit", () => {
  for (const meter of METERS) {
    const timing = gridTiming(BPM, meter.timeSignature);

    assert.equal(timing.stepSeconds, meter.stepSeconds, meter.name);
    assert.equal(timing.stepsPerBar, meter.stepsPerBar, meter.name);
    assert.equal(
      timing.barSeconds,
      meter.stepSeconds * meter.stepsPerBar,
      meter.name,
    );
  }

  // 6/8: BPM is the dotted-quarter pulse, so one eighth is exactly
  // (60 / bpm) * 0.5 and one bar is 6 eighths = 3.0 * (60 / bpm).
  const sixEight = gridTiming(BPM, { beatsPerBar: 6, beatUnit: 8 });
  assert.equal(sixEight.stepSeconds, (60 / BPM) * 0.5);
  assert.equal(sixEight.barSeconds, 6 * ((60 / BPM) * 0.5));
  assert.equal(sixEight.barSeconds, 3.0 * (60 / BPM));
});

test("every click and chord boundary is exactly on the integer grid over 4 bars", () => {
  for (const meter of METERS) {
    const slots = barSlots(meter.stepsPerBar);
    const plan = buildGridPlan({
      bpm: BPM,
      timeSignature: meter.timeSignature,
      startTime: START_TIME,
      bars: BARS,
      slots,
    });

    const expectedSteps = BARS * meter.stepsPerBar;
    assert.equal(plan.steps, expectedSteps, meter.name);
    assert.equal(plan.clicks.length, expectedSteps, meter.name);

    for (let stepIndex = 0; stepIndex < expectedSteps; stepIndex += 1) {
      const click = plan.clicks[stepIndex];

      assert.equal(click.stepIndex, stepIndex, `${meter.name} step index`);
      assert.equal(
        click.time,
        START_TIME + stepIndex * meter.stepSeconds,
        `${meter.name} step ${stepIndex} timestamp`,
      );
      assert.equal(
        click.accent,
        meter.accents[stepIndex % meter.stepsPerBar],
        `${meter.name} step ${stepIndex} accent`,
      );

      // The wrap from the last step of a bar into the next must be identical.
      if (stepIndex > 0) {
        assert.equal(
          click.time - plan.clicks[stepIndex - 1].time,
          meter.stepSeconds,
          `${meter.name} interval at ${stepIndex}`,
        );
      }
    }

    // One chord per bar: boundaries sit exactly one bar apart, and the first
    // chord of each bar is the same subdivision as bar 1.
    assert.equal(plan.chords.length, BARS, meter.name);
    for (let bar = 0; bar < BARS; bar += 1) {
      const boundary = plan.chords[bar];
      const expectedStep = bar * meter.stepsPerBar;

      assert.equal(
        boundary.stepIndex,
        expectedStep,
        `${meter.name} chord step`,
      );
      assert.equal(
        boundary.time,
        START_TIME + expectedStep * meter.stepSeconds,
        `${meter.name} chord time`,
      );
      assert.equal(
        boundary.beats,
        meter.stepsPerBar,
        `${meter.name} chord beats`,
      );

      if (bar > 0) {
        assert.equal(
          boundary.time - plan.chords[bar - 1].time,
          plan.barSeconds,
          `${meter.name} bar wrap ${bar}`,
        );
      }
    }

    assert.equal(
      plan.clicks[plan.clicks.length - 1].time + meter.stepSeconds,
      START_TIME + expectedSteps * meter.stepSeconds,
      `${meter.name} tail timestamp`,
    );
  }
});

test("6/8 has six equidistant eighths with accents on 1 and 4", () => {
  const timeSignature = { beatsPerBar: 6, beatUnit: 8 };
  const plan = buildGridPlan({
    bpm: BPM,
    timeSignature,
    startTime: 0,
    bars: 1,
  });

  assert.deepEqual(
    plan.clicks.map((click) => click.time),
    [0, 0.25, 0.5, 0.75, 1.0, 1.25],
  );
  assert.deepEqual(
    plan.clicks.map((click) => click.accent),
    ["primary", "weak", "weak", "secondary", "weak", "weak"],
  );
  assert.equal(plan.barSeconds, 1.5);
});

test("slot lookup maps steps to chords without accumulating floats", () => {
  const slots = [
    { semitone: 0, quality: "maj", beats: 2 },
    { semitone: 5, quality: "maj", beats: 4 },
  ];

  assert.deepEqual(slotAtGridStep(slots, 0), {
    slotIndex: 0,
    offset: 0,
    steps: 2,
  });
  assert.deepEqual(slotAtGridStep(slots, 1), {
    slotIndex: 0,
    offset: 1,
    steps: 2,
  });
  assert.deepEqual(slotAtGridStep(slots, 2), {
    slotIndex: 1,
    offset: 0,
    steps: 4,
  });
  assert.deepEqual(slotAtGridStep(slots, 5), {
    slotIndex: 1,
    offset: 3,
    steps: 4,
  });
  // Wraps back to the first chord on the next loop.
  assert.deepEqual(slotAtGridStep(slots, 6), {
    slotIndex: 0,
    offset: 0,
    steps: 2,
  });

  const validAccents = new Set(["primary", "secondary", "weak"]);
  for (let step = 0; step < 24; step += 1) {
    const info = slotAtGridStep(slots, step);
    assert.ok(info, `step ${step} has a chord`);
    assert.ok(
      validAccents.has(metronomeAccent({ beatsPerBar: 4, beatUnit: 4 }, step)),
      `step ${step} has a valid accent`,
    );
  }
});
