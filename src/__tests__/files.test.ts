import assert from 'node:assert/strict';
import { discarder, Scratch } from '../files';

test('without removeFile, discarding does nothing and never throws', () => {
  assert.doesNotThrow(() => discarder(undefined)('file:///a.jpg'));
});

test('a failing removeFile never reaches the flow', async () => {
  const d = discarder(() => {
    throw new Error('gone');
  });
  assert.doesNotThrow(() => d('file:///a.jpg'));
  const r = discarder(() => Promise.reject(new Error('gone')));
  assert.doesNotThrow(() => r('file:///a.jpg'));
  await new Promise((res) => setTimeout(res, 0));
});

test('the photos kept are deleted when dropped or cleared, once each', () => {
  const removed: string[] = [];
  const scratch = new Scratch(discarder((u) => removed.push(u)));
  scratch.keep('file:///front.jpg');
  scratch.keep('file:///back.jpg');
  scratch.drop('file:///front.jpg');
  assert.deepEqual(removed, ['file:///front.jpg']);
  scratch.clear();
  scratch.clear();
  assert.deepEqual(removed, ['file:///front.jpg', 'file:///back.jpg']);
  assert.equal(scratch.size, 0);
});
