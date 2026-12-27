import assert from 'node:assert/strict';
import ImageEditor from '@react-native-community/image-editor';
import { PRECHECK_EDGE, precheckCopy } from '../camera/process';

jest.mock('@react-native-community/image-editor', () => ({
  __esModule: true,
  default: { cropImage: jest.fn() },
}));
const crop = ImageEditor.cropImage as jest.Mock;

beforeEach(() => crop.mockReset());

test('the photo check gets the whole photo at 1024 px, a lighter JPEG', async () => {
  crop.mockResolvedValue({ uri: 'file:///copy.jpg', width: 1024, height: 646 });
  const copy = await precheckCopy({
    uri: 'file:///front.jpg',
    width: 1600,
    height: 1010,
  });
  assert.deepEqual(copy, { uri: 'file:///copy.jpg', width: 1024, height: 646 });
  const [uri, o] = crop.mock.calls[0]!;
  assert.equal(uri, 'file:///front.jpg');
  assert.deepEqual(o.offset, { x: 0, y: 0 });
  assert.deepEqual(o.size, { width: 1600, height: 1010 });
  assert.equal(
    Math.max(o.displaySize.width, o.displaySize.height),
    PRECHECK_EDGE
  );
  assert.ok(o.quality < 0.85, 'lighter than the upload');
});

test('a photo already small enough, or a failed resize, is sent as it is', async () => {
  assert.equal(
    await precheckCopy({ uri: 'file:///small.jpg', width: 900, height: 600 }),
    null
  );
  assert.equal(crop.mock.calls.length, 0);
  crop.mockRejectedValue(new Error('no'));
  assert.equal(
    await precheckCopy({ uri: 'file:///front.jpg', width: 1600, height: 1010 }),
    null
  );
});
