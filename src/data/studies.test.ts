import { describe, expect, it } from 'vitest';
import { resolveReference, sourceName, STUDIES, studyById, studyGroups, supports } from './studies';

describe('regional figures', () => {
  it('lists the studies first, then each review’s regions under its own heading', () => {
    const groups = studyGroups();
    expect(groups.map((g) => g.heading)).toEqual([
      'Studies',
      'By region · Belladelli 2023',
      'By WHO region · Mostafaei 2025',
    ]);
    expect(groups[0].studies).toHaveLength(7);
    expect(groups[1].studies).toHaveLength(6);
    expect(groups[2].studies).toHaveLength(6);
  });

  it('gives every entry its own id', () => {
    const ids = STUDIES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('carries the review’s interval, which always contains the average', () => {
    for (const s of STUDIES.filter((x) => x.group)) {
      for (const state of Object.values(s.states)) {
        for (const m of [state.length, state.girth]) {
          if (!m) continue;
          expect(m.ci).toBeDefined();
          expect(m.ci![0]).toBeLessThan(m.mean);
          expect(m.ci![1]).toBeGreaterThan(m.mean);
          expect(m.sd).toBeUndefined();
        }
      }
    }
  });

  it('reads Belladelli’s table: Asia erect 11.74 cm, between 10.18 and 13.29', () => {
    const r = resolveReference('belladelli2023-asia', 'erect');
    expect(r.study.label).toBe('Asia');
    expect(r.length.mean).toBe(11.74);
    expect(r.length.ci).toEqual([10.18, 13.29]);
    // No spread and no girth by region: both come from Veale 2015, and say so.
    expect(r.length.sdBorrowed).toBe(true);
    expect(r.girth.mean).toBe(11.66);
    expect(r.girth.note).toMatch(/Belladelli 2023 reports no girth for this region/);
  });

  it('has only an erect figure for Oceania', () => {
    const oceania = studyById('belladelli2023-oceania');
    expect(supports(oceania, 'erect')).toBe(true);
    expect(supports(oceania, 'flaccid')).toBe(false);
    expect(resolveReference('belladelli2023-oceania', 'flaccid').study.id).toBe('veale2015');
  });

  it('turns Mostafaei’s standard errors into intervals, and has flaccid girth by region', () => {
    const r = resolveReference('mostafaei2025-euro', 'flaccid');
    expect(r.length.mean).toBe(9.71);
    // 9.71 ± 1.96 × 0.46
    expect(r.length.ci).toEqual([8.81, 10.61]);
    expect(r.girth.mean).toBe(9.36);
    expect(r.girth.note).toBeUndefined();
    expect(r.girth.sdBorrowed).toBe(true);
    // The review has no erect figures by region.
    expect(supports(r.study, 'erect')).toBe(false);
  });

  it('names the paper, not the region, as the source', () => {
    expect(sourceName(studyById('mostafaei2025-amro'))).toBe('Mostafaei 2025');
    expect(sourceName(studyById('veale2015'))).toBe('Veale 2015');
  });
});
