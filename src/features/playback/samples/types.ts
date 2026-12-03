import type { AudioBuffer } from "react-native-audio-api";

/** A single rendered sample: a require() asset module id keyed by MIDI note. */
export type SampleAssetId = number;

/** Map of MIDI note -> asset module id, per preset. */
export type SampleMap = Record<number, SampleAssetId>;

/** Decoded buffers keyed by the MIDI note they were rendered at. */
export type DecodedSampleMap = Record<number, AudioBuffer>;
