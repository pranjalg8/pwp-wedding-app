import type { FamilyAction, FamilyActionInput } from '../hooks/useFamilyActions';

export type ActionFilters = { kind: string; person: string; event: string; status: string };

export function filterActions(actions: FamilyAction[], { kind, person, event, status }: ActionFilters) {
  return actions
    .filter(
      (a) =>
        (!kind || a.kind === kind) &&
        (!event || a.function_id === event) &&
        (!person || a.person === person) &&
        (!status || a.done === (status === 'done')),
    )
    .sort((a, b) => Number(a.done) - Number(b.done) || a.person.localeCompare(b.person));
}

// Keep server IDs and revision timestamps out of the write payload.
export function actionInput(a: FamilyActionInput): FamilyActionInput {
  return {
    person: a.person.trim(),
    title: a.title.trim(),
    notes: a.notes?.trim() || null,
    kind: a.kind,
    function_id: a.function_id || null,
    done: a.done,
  };
}
