import assert from 'node:assert/strict';
import { NativeModules } from 'react-native';
import { cropImage } from '../camera/crop';

const options = {
  offset: { x: 10, y: 20 },
  size: { width: 300, height: 200 },
  displaySize: { width: 150, height: 100 },
  quality: 0.85,
};

afterEach(() => {
  delete (NativeModules as Record<string, unknown>).VerifNerImage;
});

test('crops through the native module, with exactly the options it reads', async () => {
  const crop = jest.fn().mockResolvedValue({
    uri: 'file:///cache/verifner/crop1.jpg',
    width: 150,
    height: 100,
    size: 12000,
  });
  (NativeModules as Record<string, unknown>).VerifNerImage = { crop };
  const out = await cropImage('file:///photo.jpg', {
    ...options,
    // A caller's extra keys never reach the native side.
    ...({ resizeMode: 'stretch' } as object),
  });
  assert.equal(out.size, 12000);
  expect(crop.mock.calls[0]).toEqual([
    'file:///photo.jpg',
    { ...options, includeBase64: false },
  ]);
});

test('says to rebuild the app when the native module is missing', async () => {
  await assert.rejects(
    cropImage('file:///photo.jpg', options),
    /Rebuild the app after installing the SDK/
  );
});
