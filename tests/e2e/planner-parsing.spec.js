import { expect, test } from '@playwright/test';
import { parseDate, parseEvents, parseMarks } from '../../src/plannerParsing.js';

test('rejects impossible timetable dates and keeps valid date formats', () => {
  expect(parseDate('Physics 31/99/2026')).toBe('');
  expect(parseDate('Physics 2026-13-40')).toBe('');
  expect(parseDate('Physics 29/02/2025')).toBe('');
  expect(parseDate('Physics 16/12/2026')).toBe('2026-12-16');
  expect(parseEvents('Physics 2026-02-30')).toHaveLength(0);
});

test('imports all rows when scanned marks share one maximum', () => {
  expect(parseMarks('Math 42 / 50\nPhysics 38 / 50')).toEqual({
    rows: [{ name: 'Math', obtained: 42 }, { name: 'Physics', obtained: 38 }],
    maximum: 50,
  });
});

test('reports mixed maxima rather than silently dropping scanned rows', () => {
  expect(parseMarks('Math 42 / 50\nPhysics 38 / 40')).toEqual({ error: 'mixed-maxima' });
});

test('keeps reminders working when browser storage rejects reminder markers', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem('academic-ledger-timetable-v1', JSON.stringify([{ id: 'due-today', title: 'Physics exam', date: today, time: '', remindDaily: true }]));
    const getItem = Storage.prototype.getItem;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith('academic-ledger-in-app-') || key.startsWith('academic-ledger-notified-')) throw new Error('Storage blocked');
      return getItem.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('academic-ledger-in-app-') || key.startsWith('academic-ledger-notified-')) throw new Error('Storage blocked');
      return setItem.call(this, key, value);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Browser storage is unavailable');
  await expect(page.getByRole('heading', { name: 'Physics exam' })).toBeVisible();
});
