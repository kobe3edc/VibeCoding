import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { MapScene } from './scenes/MapScene';
import { GameScene } from './scenes/GameScene';
import { H, W, queueResize } from './viewport';
import { suspendAudio, resumeAudio } from './audio';

export function startGame(): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    width: W,
    height: H,
    backgroundColor: '#0b0620',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: { activePointers: 1 },
    render: { antialias: true, powerPreference: 'high-performance' },
    fps: { target: 60 },
    audio: { noAudio: true },
    banner: false,
    scene: [BootScene, MenuScene, MapScene, GameScene],
  });

  let timer = 0;
  const onResize = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!queueResize()) return;
      // Mid-level relayout would lose board state; the Game scene picks the new size up on its next start.
      for (const scene of game.scene.getScenes(true)) {
        if (scene.scene.key === 'Menu' || scene.scene.key === 'Map') scene.scene.restart();
      }
    }, 250);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      suspendAudio();
      game.events.emit('app-hidden');
    } else {
      resumeAudio();
    }
  });

  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') (window as unknown as { __phaser?: Phaser.Game }).__phaser = game;
  return game;
}
