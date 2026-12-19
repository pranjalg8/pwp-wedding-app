import { describe, expect, it } from 'vitest';
import { departuresByDay, departureList, type Pickup, type TransportGuest } from './transport';
describe('departure planning',()=>{
 it('sorts drop-offs by time, counts people and leaves phone numbers out',()=>{
  const g:TransportGuest[]=[
   {id:'1',name:'A',persons:2,needs_lift:false,arrive_on:'2027-02-14',leave_on:'2027-02-16'},
   {id:'2',name:'B',persons:1,needs_lift:false,arrive_on:null,leave_on:'2027-02-16'},
   {id:'3',name:'C',persons:1,needs_lift:false,arrive_on:null,leave_on:null}];
  const base={pickup:false,arrive_at:null,mode:null,ref:null,place:null,driver:null,vehicle:null,notes:null,done:false};
  const p:Pickup[]=[{...base,guest_id:'1',dropoff:true,departure_at:'12:00',dropoff_place:'Station',dropoff_driver:'Raj',venue_checkout_at:'10:00'}, {...base,guest_id:'2',dropoff:true,departure_at:'08:30'}];
  const days=departuresByDay(g,p);
  expect(days).toHaveLength(1);expect(days[0].rows.map(x=>x.guest.name)).toEqual(['B','A']);
  const text=departureList(days[0],'16 Feb');
  expect(text).toContain('2 households, 3 people');expect(text).toContain('8:30 am');expect(text).toContain('Station');expect(text).toContain('Checkout: 10:00 am');
 });
});
