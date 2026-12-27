// The flow writes photos to the app's cache: the camera's full-size shots,
// the preview snapshots the live quality gate scores several times a second,
// the cropped uploads. They are images of an identity document and a face,
// so none should outlive its use. React Native has no file API of its own:
// the app passes `removeFile` (one line with the file library it already
// has), and the flow deletes each file as soon as it is done with it.
//
//   import RNFS from 'react-native-fs';
//   <VerifNerFlow removeFile={(uri) => RNFS.unlink(uri.replace('file://', ''))} … />
//
//   import { File } from 'expo-file-system';
//   <VerifNerFlow removeFile={(uri) => new File(uri).delete()} … />

/** Deletes a local file. May throw or reject: the flow ignores failures. */
export type RemoveFile = (uri: string) => unknown;

/** Fire-and-forget deletion; never throws, never waits. */
export type Discard = (uri: string | null | undefined) => void;

export function discarder(remove: RemoveFile | undefined): Discard {
  return (uri) => {
    if (!remove || !uri) return;
    try {
      Promise.resolve(remove(uri)).catch(() => {});
    } catch {
      // A missing file, a read-only path: nothing to do.
    }
  };
}

/**
 * A discarder that reads the app's `removeFile` when it deletes, not when it
 * is made: an app that passes a new function on every render (an inline
 * arrow) must not make the flow start over with its photos.
 */
export function liveDiscarder(current: () => RemoveFile | undefined): Discard {
  return (uri) => discarder(current())(uri);
}

/** Files the flow made and still needs (the photos to upload), deleted together when they are done with. */
export class Scratch {
  private readonly uris = new Set<string>();
  constructor(private readonly discard: Discard) {}

  keep(uri: string): void {
    this.uris.add(uri);
  }

  drop(uri: string | null | undefined): void {
    if (!uri) return;
    this.uris.delete(uri);
    this.discard(uri);
  }

  clear(): void {
    for (const u of this.uris) this.discard(u);
    this.uris.clear();
  }

  get size(): number {
    return this.uris.size;
  }
}
