import { describe, expect, it } from 'vitest';
import { emptySave, loadSave, writeSave, type KV } from '../src/core/save';
import { GLYPHS, REQUIRED_CHARS } from '../src/core/font';

class FakeStorage implements KV {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('save', () => {
  it('a value saved in one session is read back in the next', () => {
    const disk = new FakeStorage();
    const s1 = loadSave(disk);
    s1.offset = 0.042;
    s1.flies.push({ id: 'a', pattern: 'woolly', grade: 77, stamp: 'Clean', tiedAt: 1 });
    writeSave(disk, s1);
    const s2 = loadSave(disk); // "next session"
    expect(s2.offset).toBe(0.042);
    expect(s2.flies[0].grade).toBe(77);
  });

  it('a missing or broken save starts fresh', () => {
    expect(loadSave(null)).toEqual(emptySave());
    const disk = new FakeStorage();
    disk.setItem('flyfishing.save.v1', '{not json');
    expect(loadSave(disk)).toEqual(emptySave());
  });
});

describe('placeholder font', () => {
  it('has every character the game uses', () => {
    for (const ch of REQUIRED_CHARS) expect(GLYPHS[ch], ch).toBeDefined();
  });
});
