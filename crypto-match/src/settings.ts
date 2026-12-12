import Phaser from 'phaser';
import { setMusic, setSfx } from './audio';
import { canVibrate, setVibrate } from './haptics';
import { load } from './save';
import { NEON, button } from './ui';

/** Adds 音效 / 音乐 / 震动 toggles to a modal box, starting at y; returns the y after the last one. */
export function addToggles(scene: Phaser.Scene, box: Phaser.GameObjects.Container, y: number, gap = 96): number {
  const save = load();
  const rows: { label: string; get: () => boolean; set: (on: boolean) => void; color: number }[] = [
    { label: '音效', get: () => save.sfx, set: setSfx, color: NEON.cyan },
    { label: '音乐', get: () => save.music, set: setMusic, color: NEON.purple },
  ];
  if (canVibrate) rows.push({ label: '震动', get: () => save.vibrate, set: setVibrate, color: NEON.green });
  for (const row of rows) {
    const b = button(scene, 0, y, 400, 80, '', () => {
      row.set(!row.get());
      refresh();
    }, { color: row.color, fontSize: 32, name: `toggle-${row.label}` });
    const refresh = () => {
      b.setLabel(`${row.label}：${row.get() ? '开' : '关'}`);
      b.setAlpha(row.get() ? 1 : 0.7);
    };
    refresh();
    box.add(b);
    y += gap;
  }
  return y;
}
