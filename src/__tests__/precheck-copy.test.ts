import assert from 'node:assert/strict';
import ImageEditor from '@react-native-community/image-editor';
import {
  PRECHECK_EDGE,
  PRECHECK_QUALITY,
  precheckCopy,
} from '../camera/process';

jest.mock('@react-native-community/image-editor', () => ({
  __esModule: true,
  default: { cropImage: jest.fn() },
}));
const crop = ImageEditor.cropImage as jest.Mock;
const shown = (width: number, height: number) => async () => ({
  width,
  height,
});

beforeEach(() => crop.mockReset());

test('the photo check gets the whole photo at 1024 px, a lighter JPEG', async () => {
  crop.mockResolvedValue({ uri: 'file:///copy.jpg', width: 1024, height: 646 });
  const copy = await precheckCopy(
    { uri: 'file:///front.jpg', width: 1600, height: 1010 },
    shown(1600, 1010)
  );
  assert.deepEqual(copy, { uri: 'file:///copy.jpg', width: 1024, height: 646 });
  const [uri, o] = crop.mock.calls[0]!;
  assert.equal(uri, 'file:///front.jpg');
  assert.deepEqual(o.offset, { x: 0, y: 0 });
  assert.deepEqual(o.size, { width: 1600, height: 1010 });
  assert.equal(
    Math.max(o.displaySize.width, o.displaySize.height),
    PRECHECK_EDGE
  );
  assert.equal(o.quality, PRECHECK_QUALITY);
});

test('the crop uses the size as displayed, not the stored one', async () => {
  // Android: the upload keeps the camera's EXIF rotation, and the editor
  // reported its stored size, sideways. Cropping with it failed on a phone.
  crop.mockResolvedValue({ uri: 'file:///copy.jpg', width: 1024, height: 730 });
  await precheckCopy(
    { uri: 'file:///front.jpg', width: 1095, height: 1536 },
    shown(1536, 1095)
  );
  const [, o] = crop.mock.calls[0]!;
  assert.deepEqual(o.size, { width: 1536, height: 1095 });
  assert.deepEqual(o.displaySize, { width: 1024, height: 730 });
});

test('a photo under 1024 px is still re-encoded lighter, never enlarged', async () => {
  crop.mockResolvedValue({ uri: 'file:///copy.jpg', width: 900, height: 600 });
  await precheckCopy(
    { uri: 'file:///small.jpg', width: 900, height: 600 },
    shown(900, 600)
  );
  const [, o] = crop.mock.calls[0]!;
  assert.deepEqual(o.displaySize, { width: 900, height: 600 });
});

test('a failed resize, or an unreadable size, sends the photo as it is', async () => {
  crop.mockRejectedValue(new Error('no'));
  const img = { uri: 'file:///front.jpg', width: 1600, height: 1010 };
  assert.equal(await precheckCopy(img, shown(1600, 1010)), null);
  assert.equal(
    await precheckCopy(img, () => Promise.reject(new Error('unreadable'))),
    null
  );
});
