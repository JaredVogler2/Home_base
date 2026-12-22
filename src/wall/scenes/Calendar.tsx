import { useEffect } from 'react';
import { dayInfo } from '../../../shared/pictures';
import { addDays, weekdayOf } from '../../../shared/time';
import { P } from '../../art/palette';
import { DayPicture } from '../../art/pictures';
import { CalendarGlyph } from '../chrome/chrome';
import { useWall } from '../context';
import { useFamilyCalendar } from '../familyCalendar';
import type { Box } from '../home/layout';
import { BigButton } from './bits';
import { Frame } from './Frame';
import styles from './Calendar.module.css';

/**
 * CALENDAR.
 *
 * Two things. For a child: this week as seven cards with a picture of what kind of day each is — a school day,
 * a visitor, a birthday — and nothing more; a grown-up chooses those pictures, and the appointments themselves
 * never come to this screen. For a grown-up: the way to the display's own calendar, which is where the family's
 * real calendar lives. Where a grown-up has said which app that is, a button opens it (see ../familyCalendar);
 * the way by hand is always shown, because only the display knows whether the button can work.
 */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Calendar({ origin }: { origin: Box | null }) {
  const wall = useWall();
  const { view } = wall;
  const openFamilyCalendar = useFamilyCalendar();
  const week = Array.from({ length: 7 }, (_, index) => addDays(view.today, index));
  const labelsOf = (date: string) => view.calendar.find((day) => day.date === date)?.labels ?? [];
  const todays = labelsOf(view.today);

  useEffect(() => {
    wall.tell(
      todays.length > 0
        ? `Today: ${todays.map((label) => dayInfo(label).say).join(' ')}`
        : 'This is our week.',
      'point',
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Frame tone="cream" origin={origin} testId="scene-calendar" showWho={false}>
      <div className={styles.calendar}>
        <ol className={styles.week} aria-label="This week">
          {week.map((date, index) => {
            const labels = labelsOf(date);
            const name = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : DAYS[weekdayOf(date)];
            return (
              <li key={date} className={styles.day} data-today={index === 0} data-testid={`day-${index}`}>
                <button
                  type="button"
                  className={styles.dayButton}
                  onClick={() => {
                    wall.sound('tap');
                    wall.tell(
                      labels.length > 0
                        ? `${name}: ${labels.map((label) => dayInfo(label).say).join(' ')}`
                        : `${name}. Nothing special.`,
                      'point',
                    );
                  }}
                  aria-label={`${name}: ${labels.length > 0 ? labels.map((label) => dayInfo(label).label).join(', ') : 'nothing special'}`}
                >
                  <span className={styles.dayName}>{name}</span>
                  <span className={styles.dayPictures} data-count={labels.length}>
                    {labels.length === 0 ? (
                      <svg
                        viewBox="0 0 100 100"
                        aria-hidden="true"
                        focusable="false"
                        className={styles.plain}
                      >
                        <circle cx="50" cy="50" r="15" fill={P.creamShade} />
                      </svg>
                    ) : (
                      labels.map((label) => <DayPicture key={label} id={label} play={index === 0} />)
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <aside className={styles.native} aria-label="The family calendar">
          <h2>The family calendar</h2>
          {openFamilyCalendar && (
            <>
              <div className={styles.open}>
                <BigButton
                  tone="honey"
                  word="Open the calendar"
                  onTap={openFamilyCalendar}
                  testId="open-family-calendar"
                >
                  <CalendarGlyph />
                </BigButton>
              </div>
              <p>If it does not open:</p>
            </>
          )}
          <ol className={styles.steps}>
            <li>
              <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                <rect
                  x="14"
                  y="16"
                  width="72"
                  height="56"
                  rx="8"
                  fill={P.paper}
                  stroke={P.ink}
                  strokeWidth="5"
                />
                <rect x="20" y="62" width="60" height="6" rx="3" fill={P.blue} />
                <path
                  d="M50 96 V76 M40 86 l10 -10 l10 10"
                  fill="none"
                  stroke={P.terraDeep}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Swipe up from the bottom edge.</span>
            </li>
            <li>
              <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                <rect
                  x="14"
                  y="20"
                  width="72"
                  height="56"
                  rx="8"
                  fill={P.paper}
                  stroke={P.ink}
                  strokeWidth="5"
                />
                <circle cx="50" cy="66" r="6" fill="none" stroke={P.terraDeep} strokeWidth="5" />
                <path d="M30 66 l-6 -5 v10 z" fill={P.inkSoft} />
                <rect x="66" y="61" width="10" height="10" rx="2" fill={P.inkSoft} />
              </svg>
              <span>Tap the round Home button.</span>
            </li>
            <li>
              <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                <CalendarGlyph />
              </svg>
              <span>Open the Calendar.</span>
            </li>
          </ol>
          <p className={styles.fine}>
            {openFamilyCalendar
              ? 'To come back: swipe up from the bottom edge and tap the Back arrow, or open HOMEBASE again from the display’s home screen.'
              : 'To come back, open HOMEBASE again from the display’s home screen. A grown-up can set a button for all this, on their phone: Family → Kinds of day.'}
          </p>
        </aside>
      </div>
    </Frame>
  );
}
