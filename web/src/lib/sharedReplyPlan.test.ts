import { describe, expect, it } from 'vitest';
import { planSharedReply } from './sharedReplyPlan';
import type { Invite } from './rsvp';
const rows: Invite[] = [
 { id:'1',guest_id:'g',event_date:'2027-02-14',coming:0,maybe:0,declined:0 },
 { id:'2',guest_id:'g',event_date:'2027-02-15',coming:0,maybe:0,declined:0,part:'wedding' },
];
describe('shared reply application',()=>{
 it('splits one-day attendance without assuming the other people declined',()=>{
  expect(planSharedReply({card:'both',answer:'14',headcount:2},3,rows)).toEqual([
   {id:'1',event_date:'2027-02-14',coming:2,maybe:0,declined:0},
   {id:'2',event_date:'2027-02-15',coming:0,maybe:0,declined:3}]);
 });
 it('only updates the invited day for an evening reply',()=>{
  expect(planSharedReply({card:'baraat',answer:'15',headcount:1},2,rows)).toEqual([{id:'2',event_date:'2027-02-15',coming:1,maybe:0,declined:0}]);
 });
 it('refuses mismatched households or missing days',()=>{
  expect(()=>planSharedReply({card:'both',answer:'both',headcount:4},3,rows)).toThrow();
  expect(()=>planSharedReply({card:'both',answer:'both',headcount:1},3,rows.slice(0,1))).toThrow();
 });
});
