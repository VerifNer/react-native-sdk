// The access key printed in the MRZ that unlocks a document's chip (BAC, and
// PACE with the MRZ as password): document number, date of birth and date of
// expiry. The chip refuses a wrong key, which is also what keeps a stranger
// with a phone from reading a passport in a bag.

export interface MrzKey {
  /** As printed in the MRZ, without its fillers. */
  documentNumber: string;
  /** YYMMDD */
  dateOfBirth: string;
  /** YYMMDD */
  dateOfExpiry: string;
}

const DATE = /^\d{6}$/;

/** Throws a RangeError naming the field that is not in MRZ form. */
export function checkMrzKey(key: MrzKey): MrzKey {
  if (!/^[A-Z0-9<]+$/.test(key.documentNumber))
    throw new RangeError('documentNumber must be MRZ characters');
  if (!DATE.test(key.dateOfBirth))
    throw new RangeError('dateOfBirth must be YYMMDD');
  if (!DATE.test(key.dateOfExpiry))
    throw new RangeError('dateOfExpiry must be YYMMDD');
  return key;
}

const trimFiller = (s: string) => s.replace(/<+$/, '');

/**
 * The key from MRZ lines read by the camera or typed by the person: TD3
 * (passport, 2×44) or TD1 (ID card, 3×30). A TD1 document number longer than
 * nine characters continues in the optional data (ICAO 9303-5 note j); the
 * whole number is the key.
 */
export function mrzKeyFromMrz(lines: string[]): MrzKey {
  const l = lines.map((s) => s.trim().toUpperCase());
  if (l.length === 2 && l.every((s) => s.length === 44)) {
    const two = l[1]!;
    return checkMrzKey({
      documentNumber: trimFiller(two.slice(0, 9)),
      dateOfBirth: two.slice(13, 19),
      dateOfExpiry: two.slice(21, 27),
    });
  }
  if (l.length === 3 && l.every((s) => s.length === 30)) {
    const one = l[0]!;
    const two = l[1]!;
    let documentNumber = trimFiller(one.slice(5, 14));
    if (one[14] === '<') {
      // Long number: the rest is in the optional data up to the first
      // filler, its last character being the check digit.
      const rest = one.slice(15).split('<')[0]!;
      if (rest.length < 2)
        throw new RangeError(
          'TD1 long document number without its continuation'
        );
      documentNumber = one.slice(5, 14) + rest.slice(0, -1);
    }
    return checkMrzKey({
      documentNumber,
      dateOfBirth: two.slice(0, 6),
      dateOfExpiry: two.slice(8, 14),
    });
  }
  throw new RangeError('MRZ must be 2×44 (passport) or 3×30 (ID card)');
}
