import { describe, expect, it } from 'vitest';
import { actionInput, filterActions } from '../familyActionFilters';
import type { FamilyAction } from '../../hooks/useFamilyActions';
const first: FamilyAction = {
  id: '1',
  updated_at: 'now',
  kind: 'outfit',
  title: ' Kurta ',
  person: 'Maa',
  function_id: 'f',
  notes: ' ',
  done: true,
};
const rows: FamilyAction[] = [
  first,
  { ...first, id: '2', person: 'Papa', done: false },
  { ...first, id: '3', kind: 'task', function_id: null },
];
const all = { person: '', event: '', kind: '', status: '' };
describe('Family action list', () => {
  it('combines schedule links with the selected person and status', () => {
    expect(filterActions(rows, { person: 'Maa', event: 'f', kind: 'outfit', status: 'done' })).toEqual([first]);
    expect(filterActions(rows, { ...all, status: 'pending' })).toEqual([rows[1]]);
    expect(filterActions(rows, { ...all, event: 'unknown' })).toEqual([]);
  });
  it('puts pending first without changing shared rows and includes unassigned functions', () => {
    expect(filterActions(rows, all).map((r) => r.id)).toEqual(['2', '1', '3']);
    expect(rows[0].id).toBe('1');
  });
  it('sends only editable fields and normalises blank options', () => {
    expect(actionInput({ ...first, function_id: '' })).toEqual({
      person: 'Maa',
      kind: 'outfit',
      title: 'Kurta',
      function_id: null,
      notes: null,
      done: true,
    });
  });
});
