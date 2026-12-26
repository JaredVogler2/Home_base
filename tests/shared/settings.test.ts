import { describe, expect, it } from 'vitest';
import { readAndroidApp, readSettings } from '../../shared/settings';

/** The name of the calendar app goes into a link the display acts on, so only a name ever gets through. */
describe('the name of an app on the display', () => {
  it('is taken as Android writes it', () => {
    for (const name of [
      'com.example.calendar/.Main',
      'com.example.calendar/com.example.calendar.ui.MainActivity',
      'com.Example.cal_2/.Main$Alias',
    ])
      expect(readAndroidApp(name), name).toBe(name);
  });

  it('is found with spaces around it, or inside the link it was copied with', () => {
    expect(readAndroidApp('  com.example.calendar/.Main \n')).toBe('com.example.calendar/.Main');
    expect(readAndroidApp('intent:#Intent;component=com.example.calendar/.Main;end')).toBe(
      'com.example.calendar/.Main',
    );
  });

  it('is nothing else: not half a name, not an address, and nothing that would add to the link', () => {
    for (const typed of [
      '',
      'Calendar',
      'com.example.calendar',
      'com.example.calendar/',
      '/.Main',
      'https://example.com/calendar',
      'com.example.calendar/.Main;S.extra=1',
      'com.example.calendar/.Main;end#',
      'com.example.calendar/.Main com.example.other/.Main',
      `com.example.${'a'.repeat(200)}/.Main`,
    ])
      expect(readAndroidApp(typed), typed).toBeNull();
  });
});

describe('whose voice Tock has', () => {
  const speakerOf = (stored: unknown) => readSettings(stored).voice.speaker;

  it('is Harper’s in a house where nobody has chosen', () => {
    expect(speakerOf({})).toBe('harper');
    expect(speakerOf({ voice: { enabled: true } })).toBe('harper');
  });

  it('stays the one a grown-up chose', () => {
    expect(speakerOf({ voice: { speaker: 'hadley' } })).toBe('hadley');
    expect(speakerOf({ voice: { speaker: 'godmother' } })).toBe('godmother');
  });
});
