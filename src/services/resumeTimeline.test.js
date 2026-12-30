import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  getTimelineEventKey,
  getTimelineStartYear,
  sortTimelineChronologically,
  timelineEvents,
  toggleTimelineDetails,
} from '../components/resumeTimeline.js';

test('timeline sorts by the most recent known start year and preserves tied source order', () => {
  const sorted = sortTimelineChronologically(timelineEvents);

  assert.deepEqual(sorted.map((event) => event.title), [
    'B.Sc. in Computer Science & Engineering',
    'MERN Stack Development Training',
    'Frontend Developer Intern',
    'Diploma in Computer Science & Engineering',
  ]);
  assert.equal(getTimelineStartYear({ range: 'May 2024 – August 2025' }), 2024);
  assert.equal(getTimelineStartYear({ range: 'date not available' }), null);
});

test('timeline detail state toggles independently per record', () => {
  const firstKey = getTimelineEventKey(timelineEvents[0]);
  const secondKey = getTimelineEventKey(timelineEvents[1]);
  const expandedFirst = toggleTimelineDetails({}, firstKey);
  const expandedBoth = toggleTimelineDetails(expandedFirst, secondKey);
  const collapsedFirst = toggleTimelineDetails(expandedBoth, firstKey);

  assert.equal(expandedFirst[firstKey], true);
  assert.equal(expandedBoth[firstKey], true);
  assert.equal(expandedBoth[secondKey], true);
  assert.equal(collapsedFirst[firstKey], false);
  assert.equal(collapsedFirst[secondKey], true);
});

test('timeline component wires collapsed semantic disclosures and keeps summaries visible', async () => {
  const source = await readFile(new URL('../components/ResumeSection.jsx', import.meta.url), 'utf8');

  assert.match(source, /const \[expandedDetails, setExpandedDetails\] = useState\(\{\}\);/);
  assert.match(source, /aria-expanded=\{isExpanded\}/);
  assert.match(source, /aria-controls=\{detailsId\}/);
  assert.match(source, /hidden=\{!isExpanded\}/);
  assert.match(source, /\{item\.range\}/);
  assert.match(source, /\{item\.title\}/);
  assert.match(source, /\{item\.institution\}/);
});
