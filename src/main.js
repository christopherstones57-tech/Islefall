// Entry point: the Phaser game configuration and nothing else. Gameplay lives
// in scenes under src/scenes/.

import { GameScene } from './scenes/GameScene.js';
import { themeValue } from './theme.js';

// Touch screens get a band under the playfield for the on-screen controls, so
// the page has to know what it is running on before the canvas is measured.
if (window.matchMedia('(any-pointer: coarse)').matches) {
  document.body.classList.add('touch');
}

// On window so the running game can be inspected from outside the module graph.
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  backgroundColor: themeValue('--bg'),

  // Drawn one pixel per pixel and scaled up, so the tiles stay crisp.
  render: {
    pixelArt: true,
    antialias: false
  },

  scale: {
    // The panel can be any shape, a phone's or a wide window's, and can change
    // size, so the game fills whatever it is given rather than assuming a
    // fixed resolution.
    // Scenes read this.scale.gameSize instead of hardcoding width and height.
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },

  // Arcade physics is set up but idle: this game resolves its own collisions
  // against the tile grid, which is what a tile world needs.
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false
    }
  },

  input: {
    // Phaser tracks one pointer by default, which silently breaks on-screen
    // controls: holding a direction and tapping jump is two fingers down at
    // once, and the second tap would never register.
    activePointers: 3
  },

  scene: [GameScene]
});
