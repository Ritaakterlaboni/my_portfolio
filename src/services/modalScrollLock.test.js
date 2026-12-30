import assert from 'node:assert/strict';
import test from 'node:test';
import { lockDocumentScroll } from './modalScrollLock.js';

test('modal scroll lock preserves page styles and restores the original body scroll position', () => {
  const body = { style: { position: 'relative', top: '2px', left: '', right: '', width: 'auto', overflow: 'auto' } };
  const root = { style: { overflow: 'visible' } };
  const restoredPositions = [];
  const windowRef = { scrollY: 480, scrollTo: (x, y) => restoredPositions.push([x, y]) };

  const unlock = lockDocumentScroll({ body, root, windowRef });
  assert.equal(body.style.position, 'fixed');
  assert.equal(body.style.top, '-480px');
  assert.equal(body.style.overflow, 'hidden');
  assert.equal(root.style.overflow, 'hidden');

  unlock();
  assert.deepEqual(body.style, { position: 'relative', top: '2px', left: '', right: '', width: 'auto', overflow: 'auto' });
  assert.equal(root.style.overflow, 'visible');
  assert.deepEqual(restoredPositions, [[0, 480]]);
});
