import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('login email and password prefill bindings remain unchanged', async () => {
  const source = await readFile(new URL('../pages/LoginPage.jsx', import.meta.url), 'utf8');

  assert.match(source, /const email = import\.meta\.env\.VITE_PRIMARY_EMAIL;/);
  assert.match(source, /const password = import\.meta\.env\.VITE_Password;/);
  assert.match(source, /email:\s*email,\s*password:\s*password,/);
});

test('login password visibility Eye control remains inside a JSX comment', async () => {
  const source = await readFile(new URL('../pages/LoginPage.jsx', import.meta.url), 'utf8');
  const commentedControl = source.match(/\{\/\*\s*<button[\s\S]*?<\/button>\s*\*\/\}/);

  assert.ok(commentedControl, 'expected the existing password visibility button to remain commented out');
  assert.match(commentedControl[0], /<EyeOff\b/);
  assert.match(commentedControl[0], /<Eye\b/);
});
