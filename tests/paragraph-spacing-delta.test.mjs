import test from 'node:test';
import assert from 'node:assert/strict';
import { spacingDelta, spacingInUnit } from '../extensions/style-editor/ui/src/paragraph-properties.js';

test('points explicitly neutralize inherited lines and zero lines also neutralize the point fallback', () => {
  assert.deepEqual(spacingDelta('Before', 0, 'lines'), { 'Spacing.BeforeLines': 0, 'Spacing.Before': 0 });
  assert.deepEqual(spacingDelta('After', 0, 'pt'), { 'Spacing.After': 0, 'Spacing.AfterLines': 0 });
  assert.deepEqual(spacingDelta('Before', 1.25, 'lines'), { 'Spacing.BeforeLines': 125 });
  const points = spacingDelta('After', 12, 'pt');
  assert.equal(points['Spacing.AfterLines'], 0);
  assert.ok(Math.abs(points['Spacing.After'] - 4.233333333333333) < 1e-9);
});

test('unit conversion follows the installed Word spacing calculation, including its zero-line fallback', () => {
  assert.equal(spacingInUnit({ 'Spacing.BeforeLines': 150, 'Spacing.Before': 25.4 }, 'Before', 'pt'), 18);
  assert.equal(spacingInUnit({ 'Spacing.BeforeLines': 0, 'Spacing.Before': 25.4 }, 'Before', 'pt'), 72);
  assert.equal(spacingInUnit({ 'Spacing.BeforeLines': 0, 'Spacing.Before': 25.4 }, 'Before', 'lines'), 6);
  assert.equal(spacingInUnit({ 'Spacing.After': 2.1166666666666667 }, 'After', 'pt'), 6);
});

test('general display units reuse native settings without writing them; cm/inch editing stores native mm', async () => {
  const { generalMeasurementUnit } = await import('../extensions/style-editor/ui/src/paragraph-properties.js');
  const c_MetricUnits = { cm: 0, pt: 1, inch: 2 };
  for (const [unit, current] of Object.entries(c_MetricUnits)) {
    assert.equal(generalMeasurementUnit({ Common: { Utils: { Metric: { c_MetricUnits, getCurrentMetric: () => current } } } }), unit);
  }
  assert.equal(generalMeasurementUnit(null), 'pt');
  assert.deepEqual(spacingDelta('Before', 2.54, 'cm'), { 'Spacing.Before': 25.4, 'Spacing.BeforeLines': 0 });
  assert.deepEqual(spacingDelta('After', 1, 'inch'), { 'Spacing.After': 25.4, 'Spacing.AfterLines': 0 });
  assert.equal(spacingInUnit({ 'Spacing.BeforeLines': 150 }, 'Before', 'inch'), .25);
  assert.equal(spacingInUnit({ 'Spacing.Before': 25.4 }, 'Before', 'cm'), 2.54);
});
