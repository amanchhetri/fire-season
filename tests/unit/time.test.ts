import {
  dateToDayIndex,
  dayIndexToDate,
  daysInYear,
  slotsInYear,
  slotToDayIndex,
  toIstSlot,
} from '../../src/data/time';

describe('toIstSlot', () => {
  it('shifts a morning UTC time into the IST afternoon', () => {
    expect(toIstSlot('2023-01-01', '0745')).toEqual({ year: 2023, slot: 26 });
  });

  it('moves 23:45 UTC on 31 December into the next IST year', () => {
    expect(toIstSlot('2023-12-31', '2345')).toEqual({ year: 2024, slot: 10 });
  });

  it('keeps 18:29 UTC on 31 December in the last slot of the year', () => {
    expect(toIstSlot('2023-12-31', '1829')).toEqual({ year: 2023, slot: 365 * 48 - 1 });
  });

  it('puts 18:30 UTC on 31 December at slot 0 of the next year', () => {
    expect(toIstSlot('2023-12-31', '1830')).toEqual({ year: 2024, slot: 0 });
  });

  it('handles 29 February in a leap year', () => {
    expect(toIstSlot('2024-02-29', '0000')).toEqual({ year: 2024, slot: 59 * 48 + 11 });
  });

  it('parses short and padded times the same', () => {
    expect(toIstSlot('2023-05-05', '7')).toEqual(toIstSlot('2023-05-05', '0007'));
  });

  it('returns null for unparseable dates', () => {
    expect(toIstSlot('bad', '0000')).toBeNull();
    expect(toIstSlot('2023-02-30', '0000')).toBeNull();
  });

  it('never produces a slot past the end of a non-leap year', () => {
    for (const t of ['0000', '1200', '1829', '1830', '2359']) {
      const r = toIstSlot('2023-12-31', t)!;
      expect(r.slot).toBeLessThan(slotsInYear(r.year));
    }
  });
});

describe('year sizes', () => {
  it('counts slots per year', () => {
    expect(slotsInYear(2023)).toBe(17520);
    expect(slotsInYear(2024)).toBe(17568);
    expect(daysInYear(2100)).toBe(365);
    expect(daysInYear(2000)).toBe(366);
  });
});

describe('day index', () => {
  it('maps slots to days', () => {
    expect(slotToDayIndex(0)).toBe(0);
    expect(slotToDayIndex(47)).toBe(0);
    expect(slotToDayIndex(48)).toBe(1);
  });

  it('round-trips every day of 2023 and 2024', () => {
    for (const year of [2023, 2024]) {
      for (let i = 0; i < daysInYear(year); i++) {
        const { month, day } = dayIndexToDate(year, i);
        expect(dateToDayIndex(year, month, day)).toBe(i);
      }
    }
    expect(dayIndexToDate(2024, 59)).toEqual({ month: 2, day: 29 });
    expect(dayIndexToDate(2023, 364)).toEqual({ month: 12, day: 31 });
  });
});
