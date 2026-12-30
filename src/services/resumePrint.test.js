import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  RESUME_PRINT_BUTTON_PROPS,
  triggerResumePrint,
} from './resumePrint.js';

test('triggerResumePrint invokes window.print() only when explicitly called and handles missing print safely', () => {
  let calls = 0;
  const mockWindow = {
    print() {
      calls += 1;
    },
  };

  assert.equal(calls, 0);
  assert.equal(triggerResumePrint(mockWindow), true);
  assert.equal(calls, 1);

  assert.equal(triggerResumePrint({}), false);
  assert.equal(triggerResumePrint(null), false);
  assert.deepEqual(RESUME_PRINT_BUTTON_PROPS, {
    type: 'button',
    'aria-label': 'Print Resume Timeline',
  });
});

test('global CSS includes print isolation rules for #resume without mutating PDF source', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src', 'index.css'), 'utf8');
  assert.match(css, /@media print/);
  assert.match(css, /\.portfolio-home-main > :not\(#resume\)/);
  assert.match(css, /\.resume-no-print/);
  assert.match(css, /break-inside:\s*avoid/);
  assert.match(css, /-webkit-text-fill-color:\s*#0f172a/);
});
