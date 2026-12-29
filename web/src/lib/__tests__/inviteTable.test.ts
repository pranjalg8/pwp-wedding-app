import { describe, expect, it } from 'vitest';
import { sharedInviteLink } from '../invites';
import { inviteCsv, type InviteExportRow } from '../inviteExport';

describe('reusable invitation links', () => {
  it.each([
    ['both', 'tilak'], ['day2', 'haldi'], ['wedding', 'wedding'],
  ] as const)('selects the correct %s invitation for both sides', (kind, route) => {
    expect(sharedInviteLink(kind, 'bride')).toBe(`https://paridhi-weds-pranjal.online/utsav-${route}-paridhi/`);
    expect(sharedInviteLink(kind, 'groom')).toBe(`https://paridhi-weds-pranjal.online/utsav-${route}-pranjal/`);
  });
  it('does not create a misleading link for unsupported days', () => {
    expect(sharedInviteLink('day1', 'groom')).toBeNull();
    expect(sharedInviteLink('none', 'groom')).toBeNull();
  });
});
describe('tracker CSV', () => {
  it('keeps names and notes readable and prevents spreadsheet formula injection', () => {
    const row: InviteExportRow = { name: 'Test, Family', side: 'Paridhi', group: 'Friends', people: 2, owner: 'Papa', status: 'Replied', card: 'Both', days: '2 yes', lastSent: '', channel: '', note: '=HYPERLINK("https://example.com")' };
    const csv = inviteCsv([row]);
    expect(csv).toContain('"Test, Family"');
    expect(csv).toContain(`"'=HYPERLINK(""https://example.com"")"`);
    expect(csv).toContain('"2"');
  });
});
