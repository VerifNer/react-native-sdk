// What the flow needs from a camera library. The SDK ships an adapter for
// react-native-vision-camera 4 (`@verifner/react-native/vision-camera`); any
// other library fits behind the same small interface.
import type { ComponentType, RefAttributes } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { ImageFile } from '../api/types';

export type Facing = 'back' | 'front';

export interface CameraHandle {
  /** A full-resolution photo. `width`/`height` as the image is displayed (EXIF orientation applied). */
  takePhoto(): Promise<ImageFile>;
  /**
   * A cheap, low-resolution frame of the preview, for the live quality gate.
   * Optional: without it the shutter simply unlocks after a few seconds.
   */
  takeSnapshot?(): Promise<ImageFile>;
}

export interface CameraViewProps {
  facing: Facing;
  /** False while the screen is not shown: release the camera. */
  active: boolean;
  /** Fill this style; the preview must cover it ("cover" resize mode), as the guide is drawn over it. */
  style: StyleProp<ViewStyle>;
  /** The preview is running and `takePhoto` can be called. */
  onReady?: () => void;
  /** No device, or the session failed. */
  onError?: (code: 'camera_unavailable' | 'camera_denied') => void;
}

export interface CameraAdapter {
  /** Ask for the camera permission; resolves true when granted. */
  requestPermission(): Promise<boolean>;
  /** A component taking a ref to its `CameraHandle` (`forwardRef`). */
  View: ComponentType<CameraViewProps & RefAttributes<CameraHandle>>;
}
