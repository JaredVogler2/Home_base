import { useState } from 'react';
import { readAndroidApp } from '../../../shared/settings';
import { DAY_PICTURE_IDS, dayInfo, type DayPictureId } from '../../../shared/pictures';
import { addDays, weekdayOf } from '../../../shared/time';
import { DayPicture } from '../../art/pictures';
import { useParent } from '../context';
import { PageHead } from '../ui/Page';
import {
  Button,
  Card,
  Field,
  kit,
  Line,
  Row,
  Rows,
  Section,
  Sheet,
  Stack,
  TextInput,
  useToast,
} from '../ui/kit';
import styles from './pages.module.css';

/**
 * What kind of day it is, for the children: up to three pictures a day — school, a visitor, a birthday — chosen
 * by a parent. The family's real calendar stays in the display's own calendar; none of its events, places or people
 * ever reach the child's side of HOMEBASE. What a parent can do here is have the wall show a button that opens it.
 */

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function CalendarDays() {
  const parent = useParent();
  const { view } = parent;
  const guardian = parent.can('guardian');
  const [editing, setEditing] = useState<string | null>(null);
  const [settingUp, setSettingUp] = useState(false);
  const days = Array.from({ length: 21 }, (_, index) => addDays(view.today, index));
  const labelsOf = (date: string) => view.calendar.find((day) => day.date === date)?.labels ?? [];
  const current = editing ? labelsOf(editing) : [];

  const toggle = (date: string, label: DayPictureId) => {
    const have = labelsOf(date);
    const next = have.includes(label) ? have.filter((other) => other !== label) : [...have, label].slice(-3);
    parent.tell('calendar.setDay', { date, labels: next });
  };

  return (
    <>
      <PageHead title="Kinds of day" onBack={() => parent.go('more')} />
      <Card tone="blue">
        <Stack gap="s">
          <p>
            These pictures are all the children’s calendar shows. For the family’s real calendar, use the
            display’s own <strong>Calendar</strong> with a shared family calendar — it stays there, and works
            even when HOMEBASE is off.
          </p>
          <Line>
            <span style={{ flex: 1 }}>
              {view.household.settings.wall.calendarApp
                ? 'The house has a button that opens it.'
                : 'With Fully Kiosk, the house can have a button that opens it.'}
            </span>
            <Button onClick={() => setSettingUp(true)} testId="calendar-button">
              {view.household.settings.wall.calendarApp ? 'Change' : 'Set it up'}
            </Button>
          </Line>
        </Stack>
      </Card>
      <Section title="The next three weeks">
        <Rows>
          {days.map((date, index) => {
            const labels = labelsOf(date);
            return (
              <Row
                key={date}
                title={index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : NAMES[weekdayOf(date)]}
                detail={
                  labels.length > 0
                    ? labels.map((label) => dayInfo(label).label).join(' · ')
                    : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })
                }
                after={
                  <span style={{ display: 'flex', gap: 4 }}>
                    {labels.map((label) => (
                      <span key={label} style={{ width: 40, height: 40 }}>
                        <DayPicture id={label} />
                      </span>
                    ))}
                  </span>
                }
                onClick={guardian ? () => setEditing(date) : undefined}
                testId={`day-${index}`}
              />
            );
          })}
        </Rows>
      </Section>
      {settingUp && <CalendarButton onClose={() => setSettingUp(false)} />}
      {editing && (
        <Sheet
          title={new Date(`${editing}T12:00:00`).toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
          onClose={() => setEditing(null)}
          testId="day-sheet"
          footer={
            <Button tone="primary" onClick={() => setEditing(null)}>
              Done
            </Button>
          }
        >
          <p>Up to three. Tap again to take one off.</p>
          <ul className={kit.pictureGrid}>
            {DAY_PICTURE_IDS.map((label) => (
              <li key={label}>
                <button
                  type="button"
                  className={kit.pictureChoice}
                  aria-pressed={current.includes(label)}
                  onClick={() => toggle(editing, label)}
                  data-testid={`day-label-${label}`}
                >
                  <DayPicture id={label} />
                  {dayInfo(label).label}
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.itemNote}>Only these pictures are shown: never a place, a time or a name.</p>
        </Sheet>
      )}
    </>
  );
}

/**
 * Which app the wall's calendar button opens. Only the display knows what is installed on it, and Fully Kiosk is
 * where its full name can be read, so a parent copies it from there once.
 */
function CalendarButton({ onClose }: { onClose: () => void }) {
  const parent = useParent();
  const toast = useToast();
  const guardian = parent.can('guardian');
  const saved = parent.view.household.settings.wall.calendarApp;
  const [typed, setTyped] = useState(saved ?? '');
  const [busy, setBusy] = useState(false);
  const app = readAndroidApp(typed);
  const save = async (calendarApp: string | null) => {
    setBusy(true);
    const ok = await parent.ask('household.settings', { patch: { wall: { calendarApp } } });
    setBusy(false);
    if (!ok) return;
    toast(calendarApp ? 'Saved. The button is on the wall.' : 'The button is gone from the wall.');
    onClose();
  };
  return (
    <Sheet
      title="A button for the calendar"
      onClose={onClose}
      testId="calendar-button-sheet"
      footer={
        <>
          {saved && (
            <Button disabled={!guardian || busy} onClick={() => void save(null)} testId="calendar-app-remove">
              Take it away
            </Button>
          )}
          <Button
            tone="primary"
            busy={busy}
            disabled={!guardian || !app || app === saved}
            onClick={() => void save(app)}
            testId="calendar-app-save"
          >
            Save
          </Button>
        </>
      }
    >
      <Stack gap="s">
        <p>
          For a wall that runs in Fully Kiosk: a round button on the front of the house that opens the
          display’s own calendar.
        </p>
        <ol>
          <li>
            On the display, in Fully’s settings: <strong>Web Content Settings</strong> →{' '}
            <strong>Open Other URL Schemes</strong>, on.
          </li>
          <li>
            Still in Fully’s settings: <strong>Universal Launcher</strong> →{' '}
            <strong>Select Items to Show</strong>. Add the calendar app, then look at that item’s
            configuration for its component name.
          </li>
          <li>Type that name here, exactly as it stands there.</li>
        </ol>
        <Field
          label="The calendar app’s component name"
          hint="It has a slash in the middle, like com.example.calendar/.Main"
          error={typed.trim() !== '' && !app ? 'That is not a whole component name yet.' : null}
        >
          <TextInput
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={!guardian}
            maxLength={400}
            testId="calendar-app"
          />
        </Field>
        <p className={styles.itemNote}>
          Anyone at the wall can tap it, and it shows whatever that app shows. To come back, swipe up from the
          bottom edge and tap the Back arrow. With Fully’s paid licence, its{' '}
          <strong>Regain Focus Timer</strong> can bring the house back by itself.
        </p>
      </Stack>
    </Sheet>
  );
}
