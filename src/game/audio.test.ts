import { SoundController } from './audio';
import {
  createDefaultProgress,
  loadProgress,
  resetProgress,
  sanitizeLoadedProgress,
  saveProgress,
} from './storage';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Audio test failed: ${message}`);
  }
}

// 1. SoundController preferences, clamping, and optional toggles
{
  const ctrl = new SoundController();
  const init = ctrl.getPreferences();
  assert(
    init.soundEnabled === true &&
      init.sfxEnabled === true &&
      init.musicEnabled === true &&
      init.soundVolume === 0.75,
    'Default audio preferences must be enabled at 75% volume'
  );

  ctrl.applyPreferences({
    soundEnabled: false,
    sfxEnabled: false,
    musicEnabled: false,
    soundVolume: 1.8,
  });
  let prefs = ctrl.getPreferences();
  assert(prefs.soundVolume === 1, 'Volume > 1 should clamp to 1');
  assert(!prefs.soundEnabled && !prefs.sfxEnabled && !prefs.musicEnabled, 'Audio toggles update cleanly');

  ctrl.setVolume(-0.4);
  assert(ctrl.getVolume() === 0, 'Negative volume should clamp to 0');
}

// 2. Anti-overlap channel cooldown throttling & optional SFX guard
{
  const ctrl = new SoundController();
  assert(ctrl.canPlayChannel('step', 1000), 'First step sound allowed');
  assert(
    !ctrl.canPlayChannel('step', 1020),
    'Rapid step sound inside cooldown must be throttled'
  );
  assert(
    ctrl.canPlayChannel('step', 1080),
    'Step sound after cooldown should be allowed'
  );
  assert(
    ctrl.canPlayChannel('push', 1080),
    'Different channel (push) can still play independently'
  );

  // Disabling optional SFX blocks all SFX channels
  ctrl.setSfxEnabled(false);
  assert(!ctrl.canPlayChannel('match', 2000), 'Optional SFX off blocks match chime');
  ctrl.setSfxEnabled(true);
  ctrl.setEnabled(false);
  assert(!ctrl.canPlayChannel('match', 2500), 'Master mute blocks match chime');
}

// 3. localStorage persistence & sanitization of audio preferences
{
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage,
  };

  let p = createDefaultProgress();
  p = {
    ...p,
    soundEnabled: true,
    sfxEnabled: false,
    musicEnabled: false,
    soundVolume: 0.42,
  };
  saveProgress(p);

  const reloaded = loadProgress();
  assert(reloaded.sfxEnabled === false, 'Optional SFX preference survives reload');
  assert(reloaded.musicEnabled === false, 'Music play/pause preference survives reload');
  assert(reloaded.soundVolume === 0.42, 'Master volume survives reload');

  // Invalid audio fields recover safely
  const sanitized = sanitizeLoadedProgress({
    soundEnabled: 'invalid',
    sfxEnabled: 123,
    musicEnabled: null,
    soundVolume: 99,
  });
  assert(
    sanitized.soundEnabled === true &&
      sanitized.sfxEnabled === true &&
      sanitized.musicEnabled === true &&
      sanitized.soundVolume === 1,
    'Corrupted audio settings sanitize cleanly'
  );

  const afterReset = resetProgress();
  assert(
    afterReset.soundEnabled === true &&
      afterReset.sfxEnabled === true &&
      afterReset.musicEnabled === true &&
      afterReset.soundVolume === 0.75,
    'resetProgress restores default audio settings'
  );
}

console.log('All audio controller & sound preference tests passed.');
