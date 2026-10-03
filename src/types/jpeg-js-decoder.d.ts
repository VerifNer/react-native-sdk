// The decoder alone: `jpeg-js` also pulls in the encoder, which wants Node's Buffer.
declare module 'jpeg-js/lib/decoder' {
  export default function decode(
    jpegData: Uint8Array | ArrayBuffer,
    opts: {
      useTArray: true;
      formatAsRGBA?: boolean;
      tolerantDecoding?: boolean;
      maxResolutionInMP?: number;
      maxMemoryUsageInMB?: number;
    }
  ): { width: number; height: number; data: Uint8Array };
}
