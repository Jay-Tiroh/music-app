import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { MAX_BPM, MIN_BPM } from "@/core/config/app";
import { clamp } from "@/core/utils/math";

interface TempoFieldProps {
  value: number;
  onChange: (bpm: number) => void;
}

/**
 * Editable BPM field. Typing a value is quicker than tapping steppers, so this
 * commits on blur or submit and clamps to the supported tempo range.
 */
export function TempoField({ value, onChange }: TempoFieldProps) {
  // `null` means "follow the applied value"; a draft is kept while editing so
  // the field always reflects external changes without an effect.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const parsed = Number.parseInt(draft ?? String(value), 10);
    setDraft(null);

    if (!Number.isFinite(parsed)) {
      return;
    }

    const bpm = clamp(Math.round(parsed), MIN_BPM, MAX_BPM);
    if (bpm !== value) {
      onChange(bpm);
    }
  };

  return (
    <View className="flex-row items-center gap-2">
      <TextInput
        value={draft ?? String(value)}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="number-pad"
        returnKeyType="done"
        maxLength={3}
        selectTextOnFocus
        accessibilityLabel="Tempo in beats per minute"
        className="w-20 rounded-xl border border-border bg-background px-3 py-2 text-center text-lg font-semibold text-foreground"
      />
      <Text className="text-sm text-muted">BPM</Text>
    </View>
  );
}
