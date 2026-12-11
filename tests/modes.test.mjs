import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeOf, modeHref } from '../src/modes.js';

test('an address with no mode opens the welcome screen', () => {
  assert.equal(modeOf(''), null);
  assert.equal(modeOf('?lang=es&nosw'), null);
  assert.equal(modeOf('?mode=nonsense'), null);
});

test('a mode named in the address opens it', () => {
  assert.equal(modeOf('?mode=demo'), 'demo');
  assert.equal(modeOf('?lang=en&mode=creation'), 'creation');
});

test("the old ?demo and a Claude artifact open creation, as they always did", () => {
  assert.equal(modeOf('?lang=en&demo'), 'creation');
  assert.equal(modeOf('', { artifact: true }), 'creation');
  assert.equal(modeOf('?mode=demo', { artifact: true }), 'demo');
});

test("a mode's address keeps the rest of the query, and the welcome screen's drops the mode", () => {
  assert.equal(modeHref('?lang=es&nosw', 'demo'), '?lang=es&nosw&mode=demo');
  assert.equal(modeHref('?lang=en&demo', 'creation'), '?lang=en&mode=creation');
  assert.equal(modeHref('?mode=demo&lang=es', null), '?lang=es');
  assert.equal(modeHref('?mode=demo', null), '?');
});
