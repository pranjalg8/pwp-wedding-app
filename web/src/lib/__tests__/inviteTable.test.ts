import { describe, expect, it } from 'vitest';
import { sharedInviteLink } from '../invites';
import { inviteCsv, type InviteExportRow } from '../inviteExport';

describe('reusable invitation links', () => {
  const site = 'https://example.com/pwp-wedding-invite/next/';
  it('selects the correct fixed version and name order', () => {
    expect(sharedInviteLink(site, 'both', 'bride')).toBe('https://example.com/pwp-wedding-invite/next/invite-pwp-tilak/?order=paridhi');
    expect(sharedInviteLink(site, 'day2', 'groom')).toBe('https://example.com/pwp-wedding-invite/next/invite-pwp-haldi/?order=pranjal');
    expect(sharedInviteLink(site, 'wedding', 'bride')).toBe('https://example.com/pwp-wedding-invite/next/invite-pwp-wedding/?order=paridhi');
  });
  it('does not create a misleading link for unsupported days or an invalid site', () => {
    expect(sharedInviteLink(site, 'day1', 'groom')).toBeNull();
    expect(sharedInviteLink(site, 'none', 'groom')).toBeNull();
    expect(sharedInviteLink('http://example.com', 'both', 'bride')).toBeNull();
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
