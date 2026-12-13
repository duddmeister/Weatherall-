import { describe, expect, it } from 'vitest';
import { closest, TUBE_INSIDE, tubeFit } from './like';

const things = [
  { id: 'a', long: 5 },
  { id: 'b', long: 12 },
  { id: 'c', long: 13.3 },
  { id: 'd', long: 14 },
  { id: 'flat' },
  { id: 'e', long: 30 },
] as { id: string; long?: number }[];
const long = (x: { long?: number }) => x.long;

describe('the nearest everyday object', () => {
  it('is the one whose size is closest, with its neighbours on either side', () => {
    const m = closest(things, long, 13.5)!;
    expect(m.nearest.id).toBe('c');
    expect(m.below?.id).toBe('b');
    expect(m.above?.id).toBe('d');
  });

  it('names the neighbour on the other side when the nearest is larger', () => {
    const m = closest(things, long, 13.8)!;
    expect(m.nearest.id).toBe('d');
    expect(m.below?.id).toBe('c');
    expect(m.above?.id).toBe('e');
  });

  it('has nothing beyond the ends', () => {
    expect(closest(things, long, 2)).toMatchObject({ nearest: { id: 'a' }, below: null });
    expect(closest(things, long, 2)!.above?.id).toBe('b');
    expect(closest(things, long, 80)).toMatchObject({ nearest: { id: 'e' }, above: null });
  });

  it('leaves out what has no such measure, and answers nothing when nothing has', () => {
    for (const v of [1, 9, 13, 20, 40]) expect(closest(things, long, v)!.nearest.id).not.toBe('flat');
    expect(closest([{ id: 'flat' }] as { id: string; long?: number }[], long, 10)).toBeNull();
    expect(closest(things, long, 0)).toBeNull();
  });

  it('does not offer as a neighbour something the same size as the nearest', () => {
    const twins = [
      { id: 'a', long: 12 },
      { id: 'b', long: 12 },
      { id: 'c', long: 15 },
    ];
    const m = closest(twins, long, 12.4)!;
    expect(m.nearest.long).toBe(12);
    expect(m.below).toBeNull();
    expect(m.above?.id).toBe('c');
  });
});

describe('the toilet roll tube', () => {
  it('takes anything thinner than the narrowest tube is around inside', () => {
    expect(tubeFit(9)).toBe('fits');
    expect(tubeFit(TUBE_INSIDE[0] * Math.PI - 0.01)).toBe('fits');
  });

  it('is a close call between the narrowest tube and the widest', () => {
    expect(tubeFit(TUBE_INSIDE[0] * Math.PI)).toBe('close');
    expect(tubeFit(13.5)).toBe('close');
    expect(tubeFit(TUBE_INSIDE[1] * Math.PI)).toBe('close');
  });

  it('is too tight for anything thicker than the widest', () => {
    expect(tubeFit(TUBE_INSIDE[1] * Math.PI + 0.01)).toBe('tight');
    expect(tubeFit(16)).toBe('tight');
  });
});
