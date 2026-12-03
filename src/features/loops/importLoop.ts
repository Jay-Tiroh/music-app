import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";

export interface PickedLoop {
  uri: string;
  name: string;
}

export interface PickLoopOptions {
  /** Called as soon as a file is chosen, before it is copied. */
  onSelected?: (name: string) => void;
}

/** Where imported loops are copied so the system can't evict them from cache. */
const LOOPS_DIRECTORY = "loops";

function extensionFor(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match ? match[1].toLowerCase() : "m4a";
}

/**
 * Open the system picker, copy the chosen audio into the document directory,
 * and read its duration. Returns `null` when the user cancels.
 *
 * The copy is required because the picker's cache URI is temporary and the
 * audio decoder needs a stable `file://` path on both platforms.
 */
export async function pickLoopFile(
  options: PickLoopOptions = {},
): Promise<PickedLoop | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "audio/*",
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];
  if (!asset) {
    return null;
  }

  options.onSelected?.(asset.name);

  const directory = new Directory(Paths.document, LOOPS_DIRECTORY);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }

  const destination = new File(
    directory,
    `${Date.now()}.${extensionFor(asset.name)}`,
  );
  await new File(asset.uri).copy(destination);

  return {
    uri: destination.uri,
    name: asset.name,
  };
}

/** Remove a copied loop file after a failed validation or replacement. */
export function deleteLoopFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // The file may already be gone or be owned by the picker cache.
  }
}
