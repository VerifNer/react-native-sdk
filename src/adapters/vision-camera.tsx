// The camera adapter for react-native-vision-camera 4. A separate entry so
// apps on another camera library never import it:
//
//   import { visionCamera } from '@verifner/react-native/vision-camera';
//   <VerifNerFlow camera={visionCamera} … />
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Image, Platform } from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
} from 'react-native-vision-camera';
import type { ImageFile } from '../api/types';
import type {
  CameraAdapter,
  CameraHandle,
  CameraViewProps,
} from '../camera/types';

const fileUri = (path: string) =>
  path.startsWith('file://') ? path : `file://${path}`;

/** Size as displayed: vision-camera reports sensor dimensions on some Android devices. */
function displayed(
  uri: string,
  fallback: { width: number; height: number }
): Promise<ImageFile> {
  return new Promise((resolve) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ uri, width, height }),
      () => resolve({ uri, ...fallback })
    );
  });
}

const VisionCameraView = forwardRef<CameraHandle, CameraViewProps>(
  function VisionCameraViewImpl(
    { facing, active, style, onReady, onError },
    ref
  ) {
    const device = useCameraDevice(facing);
    // A 4:3 photo near 2–3 MP is plenty once cropped to 1600 px, and quick to write.
    const format = useCameraFormat(device, [
      { photoAspectRatio: 4 / 3 },
      { photoResolution: { width: 2048, height: 1536 } },
    ]);
    const camera = useRef<Camera>(null);

    useImperativeHandle(
      ref,
      () => ({
        async takePhoto() {
          const p = await camera.current!.takePhoto({
            flash: 'off',
            enableShutterSound: false,
          });
          return displayed(fileUri(p.path), p);
        },
        async takeSnapshot() {
          const p = await camera.current!.takeSnapshot({ quality: 70 });
          const shot = await displayed(fileUri(p.path), p);
          // Android copies the preview, which mirrors the front camera; the
          // photos are saved unmirrored (isMirrored={false}).
          return Platform.OS === 'android' && facing === 'front'
            ? { ...shot, mirrored: true }
            : shot;
        },
      }),
      [facing]
    );

    // The device list can arrive a moment after mount; only a lasting absence is an error.
    useEffect(() => {
      if (device) return;
      const t = setTimeout(() => onError?.('camera_unavailable'), 1500);
      return () => clearTimeout(t);
    }, [device, onError]);

    if (!device) return null;
    return (
      <Camera
        ref={camera}
        style={style}
        device={device}
        format={format}
        isActive={active}
        photo
        // A selfie is saved as the camera saw it, not as a mirror: the default
        // writes a flipped EXIF orientation on Android that the image editor
        // reads as "not rotated" and then refuses to crop, and a true image is
        // what the face comparison wants anyway. The preview stays a mirror.
        isMirrored={false}
        // Photos follow the screen, never the phone's posture. The default,
        // 'device', turns the photo the way the phone is held: held flat over
        // a card on a table (or tilted while turning it over), the phone may
        // think it is upside down or sideways, and the crop to the guide,
        // computed on the screen, then cut a rotated photo (the MRZ was lost).
        outputOrientation="preview"
        // iOS takes snapshots from the video pipeline. Android does not need
        // it, and with it the preview follows the 16:9 video stream while the
        // photo is 4:3: the photo then shows more than the screen did, and the
        // crop to the guide comes out too wide (the document looks far away).
        video={Platform.OS === 'ios'}
        resizeMode="cover"
        onInitialized={onReady}
        onError={(e) =>
          onError?.(
            e.code.startsWith('permission')
              ? 'camera_denied'
              : 'camera_unavailable'
          )
        }
      />
    );
  }
);

export const visionCamera: CameraAdapter = {
  async requestPermission() {
    if (Camera.getCameraPermissionStatus() === 'granted') return true;
    return (await Camera.requestCameraPermission()) === 'granted';
  },
  View: VisionCameraView,
};
