// Tiny entry: the HTML loading screen paints immediately while the game chunk (Phaser) downloads.
import { apply, measure } from './viewport';
import { setBootProgress } from './boot-screen';

apply(measure());
setBootProgress(0.1);
import('./game')
  .then(({ startGame }) => {
    setBootProgress(0.4);
    startGame();
  })
  .catch(() => setBootProgress(0, '加载失败，请刷新重试'));
