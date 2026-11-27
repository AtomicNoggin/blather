import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EmailChanges } from './emailChanges.ts';

const settings = {
  name: 'Email',
  title: '',
  summary: '',
  summaryImage: '',
  locale: 'en',
};

test('new emails and edits warn, but a successful save clears the warning', () => {
  const changes = new EmailChanges(true, settings);
  changes.setBaseline('basic', 'visual');
  assert.equal(changes.hasChanges(settings, 'basic', 'visual'), true);
  changes.markSaved('basic', 'visual', settings);
  assert.equal(changes.hasChanges(settings, 'basic', 'visual'), false);
  assert.equal(changes.hasChanges({ ...settings, title: 'New' }, 'basic', 'visual'), true);
  assert.equal(changes.hasChanges(settings, 'basic', 'edited'), true);
});

test('mode changes preserve unsaved edits without treating formatting as an edit', () => {
  const changes = new EmailChanges(false, settings);
  changes.setBaseline('basic', 'visual');
  changes.switchMode('basic', 'visual');
  changes.setBaseline('code', 'formatted');
  assert.equal(changes.hasChanges(settings, 'code', 'formatted'), false);
  changes.switchMode('code', 'edited');
  changes.setBaseline('basic', 'converted');
  assert.equal(changes.hasChanges(settings, 'basic', 'converted'), true);
  changes.markSaved('basic', 'converted', settings);
  assert.equal(changes.hasChanges(settings, 'basic', 'converted'), false);
});

test('edits made while a save is pending remain unsaved', () => {
  const changes = new EmailChanges(false, settings);
  changes.setBaseline('code', 'before');
  const savingSettings = { ...settings, title: 'Saving' };
  changes.markSaved('code', 'saving', savingSettings);
  assert.equal(changes.hasChanges(savingSettings, 'code', 'edited during save'), true);
  assert.equal(changes.hasChanges({ ...savingSettings, title: 'Later' }, 'code', 'saving'), true);
});

test('saving settings updates baselines without discarding unsaved body changes', () => {
  const changes = new EmailChanges(false, settings);
  changes.setBaseline('basic', 'saved body');
  const updated = { ...settings, title: 'Subject' };
  changes.markSettingsSaved(updated, source => `${source} + metadata`);
  assert.equal(changes.hasChanges(updated, 'basic', 'saved body + metadata'), false);
  assert.equal(changes.hasChanges(updated, 'basic', 'edited body + metadata'), true);
});
