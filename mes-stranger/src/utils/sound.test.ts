import test from 'node:test';
import assert from 'node:assert/strict';
import { clampVolume, parseSoundPreferences, DEFAULT_SOUND_PREFS } from './sound';

test('clampVolume keeps values inside [0, 1]', () => {
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(2.5), 1);
  assert.equal(clampVolume(0.456), 0.46);
  assert.equal(clampVolume(Number.NaN), DEFAULT_SOUND_PREFS.volume);
});

test('parseSoundPreferences handles missing, corrupt, and valid JSON', () => {
  assert.deepEqual(parseSoundPreferences(null), DEFAULT_SOUND_PREFS);
  assert.deepEqual(parseSoundPreferences('{invalid'), DEFAULT_SOUND_PREFS);
  assert.deepEqual(
    parseSoundPreferences(JSON.stringify({ enabled: false, volume: 0.72 })),
    { enabled: false, volume: 0.72 },
  );
  assert.deepEqual(
    parseSoundPreferences(JSON.stringify({ enabled: true, volume: 9 })),
    { enabled: true, volume: 1 },
  );
});
