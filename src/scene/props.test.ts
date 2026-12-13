import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { closest } from '../lib/like';
import { buildProp, propById, PROPS } from './props';

describe('the everyday objects', () => {
  it('each have their own name and id, shortest first', () => {
    expect(new Set(PROPS.map((p) => p.id)).size).toBe(PROPS.length);
    expect(new Set(PROPS.map((p) => p.label)).size).toBe(PROPS.length);
    for (let i = 1; i < PROPS.length; i++) expect(PROPS[i].height).toBeGreaterThanOrEqual(PROPS[i - 1].height);
    expect(propById('golf')?.label).toBe('Golf ball');
    expect(propById('nothing')).toBeNull();
  });

  it('are built to the size they are said to be, standing on the ground', () => {
    for (const p of PROPS) {
      // Measured point by point: a box round a tilted ring of stitching would be bigger than the ball.
      const group = buildProp(p.id);
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group, true);
      // Stitching on a ball stands a hair proud of it.
      const slack = Math.max(0.06, p.height * 0.02);
      expect(box.min.y, p.id).toBeGreaterThan(-0.01);
      expect(box.max.y, p.id).toBeGreaterThan(p.height - slack);
      expect(box.max.y, p.id).toBeLessThan(p.height + slack);
      const across = box.max.x - box.min.x;
      expect(across, p.id).toBeGreaterThan(p.width - slack);
      expect(across, p.id).toBeLessThan(p.width + slack);
    }
  });

  it('say how far round they are only when they are round, and it agrees with their width', () => {
    for (const p of PROPS) if (p.around !== undefined) expect(p.around, p.id).toBeCloseTo(Math.PI * p.width, 6);
    // Flat things have no distance round, and the tube is asked a different question.
    for (const id of ['card', 'euro20', 'cd', 'tube', 'phone']) expect(propById(id)!.around, id).toBeUndefined();
  });

  it('give a ball the volume of a ball, and a can or bottle what it holds', () => {
    expect(propById('ball')!.volume).toBeCloseTo((Math.PI * 6.7 ** 3) / 6, 6);
    expect(propById('can')!.volume).toBe(330);
    expect(propById('bottle')!.volume).toBe(750);
  });

  it('hold the sizes the standards give', () => {
    const size = (id: string) => [propById(id)!.height, propById(id)!.width];
    expect(size('battery')).toEqual([5.05, 1.45]);
    expect(size('aaa')).toEqual([4.45, 1.05]);
    expect(size('cbat')).toEqual([5.0, 2.62]);
    expect(size('dbat')).toEqual([6.15, 3.42]);
    expect(size('euro5')).toEqual([12.0, 6.2]);
    expect(size('euro10')).toEqual([12.7, 6.7]);
    expect(size('euro20')).toEqual([13.3, 7.2]);
    expect(size('euro50')).toEqual([14.0, 7.7]);
    expect(size('pound5')).toEqual([12.5, 6.5]);
    expect(size('pound10')).toEqual([13.2, 6.9]);
    expect(size('pound20')).toEqual([13.9, 7.3]);
    expect(size('pound50')).toEqual([14.6, 7.7]);
    expect(size('dollar')).toEqual([15.6, 6.63]);
    expect(size('cd')).toEqual([12.0, 12.0]);
    expect(propById('pingpong')!.width).toBe(4.0);
    expect(propById('golf')!.width).toBeCloseTo(4.267, 6);
    expect(propById('pool')!.width).toBeCloseTo(5.715, 6);
    // A baseball is 22.9 to 23.5 cm round, a softball 30.5.
    expect(propById('baseball')!.around!).toBeGreaterThan(22.9);
    expect(propById('baseball')!.around!).toBeLessThan(23.5);
    expect(propById('softball')!.around!).toBeCloseTo(30.5, 1);
  });

  it('match the averages to something sensible', () => {
    // Veale 2015: 13.12 cm long and 11.66 cm round when erect.
    const long = closest(PROPS, (x) => (x.rough ? undefined : x.height), 13.12)!;
    expect(long.nearest.id).toBe('pound10');
    const round = closest(PROPS, (x) => x.around, 11.66)!;
    expect(round.nearest.id).toBe('pingpong');
    expect(round.below?.id).toBe('dbat');
    expect(round.above?.id).toBe('golf');
    // Nothing whose drawn size is only a guide is offered as a length.
    for (const v of [24, 27, 31, 33, 40]) expect(closest(PROPS, (x) => (x.rough ? undefined : x.height), v)!.nearest.rough).toBeFalsy();
    // A breast of about half a litre.
    expect(closest(PROPS, (x) => x.volume, 510)!.nearest.id).toBe('tallcan');
  });
});
