import assert from 'node:assert/strict';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import { checkMrzKey, mrzKeyFromMrz } from '../nfc/mrzKey';
import { chipFailure, chipProgress } from '../ui/ChipStep';
import {
  ChipReadError,
  cancelChipRead,
  nfcAvailability,
  readChip,
  type ChipReadProgress,
} from '../nfc/reader';

// The ICAO 9303 specimens: no real document.
const TD3 = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
];
const TD1 = [
  'I<UTOD231458907<<<<<<<<<<<<<<<',
  '7408122F1204159UTO<<<<<<<<<<<6',
  'ERIKSSON<<ANNA<MARIA<<<<<<<<<<',
];
const key = {
  documentNumber: 'L898902C3',
  dateOfBirth: '740812',
  dateOfExpiry: '120415',
};

describe('MRZ key', () => {
  test('from a passport (TD3)', () => {
    assert.deepEqual(mrzKeyFromMrz(TD3), key);
  });

  test('from an ID card (TD1)', () => {
    assert.deepEqual(mrzKeyFromMrz(TD1), {
      documentNumber: 'D23145890',
      dateOfBirth: '740812',
      dateOfExpiry: '120415',
    });
  });

  test('from an ID card with a long document number', () => {
    const k = mrzKeyFromMrz([
      'I<UTO987654321<012345679<<<<<<',
      '9001011F3501014UTO<<<<<<<<<<<0',
      'SPECIMEN<<TEST<<<<<<<<<<<<<<<<',
    ]);
    assert.equal(k.documentNumber, '98765432101234567');
  });

  test('other shapes and dates not in YYMMDD are refused', () => {
    assert.throws(() => mrzKeyFromMrz(['too short']), RangeError);
    assert.throws(
      () => checkMrzKey({ ...key, dateOfBirth: '1974-08-12' }),
      RangeError
    );
  });
});

describe('chip reader', () => {
  type Fake = {
    availability: () => Promise<string>;
    read: (o: unknown) => Promise<unknown>;
    cancel: () => Promise<void>;
    addListener: () => void;
    removeListeners: () => void;
  };
  const install = (over: Partial<Fake>) => {
    const fake: Fake = {
      availability: async () => 'ready',
      read: async () => ({ sod: 'AQID', dg1: 'BAU=' }),
      cancel: async () => {},
      addListener: () => {},
      removeListeners: () => {},
      ...over,
    };
    NativeModules.VerifNerNfc = fake;
    return fake;
  };
  afterEach(() => {
    delete NativeModules.VerifNerNfc;
  });

  test('without the native reader, everything answers unavailable', async () => {
    assert.equal(await nfcAvailability(), 'unavailable');
    await assert.rejects(
      readChip(key),
      (e: unknown) => e instanceof ChipReadError && e.code === 'unavailable'
    );
    await cancelChipRead();
  });

  test('availability passes ready and disabled through', async () => {
    install({ availability: async () => 'disabled' });
    assert.equal(await nfcAvailability(), 'disabled');
    install({ availability: async () => 'something else' });
    assert.equal(await nfcAvailability(), 'unavailable');
  });

  test('read hands the key to the platform and returns the files', async () => {
    let seen: unknown = null;
    install({
      read: async (o) => {
        seen = o;
        return {
          sod: 'AQID',
          dg1: 'BAU=',
          dg2: 'Bg==',
          accessProtocol: 'PACE',
        };
      },
    });
    const chip = await readChip(key);
    assert.deepEqual(seen, { ...key, readPortrait: true });
    assert.deepEqual(chip, {
      sod: 'AQID',
      dg1: 'BAU=',
      dg2: 'Bg==',
      accessProtocol: 'PACE',
    });
  });

  test('progress events reach onProgress while reading, and stop after', async () => {
    const got: ChipReadProgress[] = [];
    install({
      read: async () => {
        DeviceEventEmitter.emit('VerifNerNfcProgress', {
          step: 'dg2',
          fraction: 0.5,
        });
        return { sod: 'AQID', dg1: 'BAU=' };
      },
    });
    await readChip(key, { onProgress: (p) => got.push(p) });
    DeviceEventEmitter.emit('VerifNerNfcProgress', {
      step: 'done',
      fraction: 1,
    });
    assert.deepEqual(got, [{ step: 'dg2', fraction: 0.5 }]);
  });

  test('platform error codes become ChipReadError codes', async () => {
    for (const code of ['tagLost', 'accessDenied', 'cancelled', 'busy']) {
      install({
        read: async () => {
          throw Object.assign(new Error('x'), { code });
        },
      });
      await assert.rejects(
        readChip(key),
        (e: unknown) => e instanceof ChipReadError && e.code === code
      );
    }
    install({
      read: async () => {
        throw Object.assign(new Error('x'), { code: 'E_WHATEVER' });
      },
    });
    await assert.rejects(
      readChip(key),
      (e: unknown) => e instanceof ChipReadError && e.code === 'failed'
    );
  });

  test('a key not in MRZ form is refused before the platform is asked', async () => {
    let asked = false;
    install({
      read: async () => {
        asked = true;
        return {};
      },
    });
    await assert.rejects(
      readChip({ ...key, dateOfExpiry: '2031-04-15' }),
      RangeError
    );
    assert.equal(asked, false);
  });
});

describe('chip step', () => {
  test('progress is mostly the portrait, and only moves forward', () => {
    const steps = [
      chipProgress(null),
      chipProgress({ step: 'waiting', fraction: 0 }),
      chipProgress({ step: 'access', fraction: 1 }),
      chipProgress({ step: 'sod', fraction: 1 }),
      chipProgress({ step: 'dg1', fraction: 1 }),
      chipProgress({ step: 'dg2', fraction: 0.5 }),
      chipProgress({ step: 'done', fraction: 1 }),
    ];
    assert.deepEqual(
      steps,
      [...steps].sort((a, b) => a - b)
    );
    assert.equal(steps[0], 0);
    assert.equal(steps.at(-1), 1);
    assert.ok(
      Math.abs(chipProgress({ step: 'dg2', fraction: 0.5 }) - 0.6) < 1e-9
    );
  });

  test('only a refused key sends the person back to the form', () => {
    assert.deepEqual(chipFailure('accessDenied'), {
      text: 'chipDenied',
      askKey: true,
    });
    assert.deepEqual(chipFailure('tagLost'), {
      text: 'chipLost',
      askKey: false,
    });
    assert.deepEqual(chipFailure('cancelled'), { text: null, askKey: false });
    assert.equal(chipFailure('failed').text, 'chipFailed');
  });
});
