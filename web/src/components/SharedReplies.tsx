// Shared replies are read and reviewed with a Cognito ID token; no AWS credentials enter the browser.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';
import { planSharedReply } from '../lib/sharedReplyPlan';
import type { Invite } from '../lib/rsvp';
import { CognitoAuth } from 'amazon-cognito-identity-js';
import { Alert, Button, CopyButton, Group, Paper, PasswordInput, Select, Stack, Text, TextInput, Title } from '@mantine/core';

const cards = { both: '14–15 Feb', '15feb': '15 Feb', baraat: 'Baraat onwards' } as const;
const answers = { both: 'Both days', '14': '14 Feb', '15': '15 Feb', no: 'Declined' } as const;
type Item = { id: string; createdAt: string; data: { name: string; card: keyof typeof cards; order: string; answer: keyof typeof answers; headcount: number; status: string; householdId?: string; note?: string } };
type Feedback = { id: string; createdAt: string; data: { name: string; message: string; section: string; card: keyof typeof cards; order: string; status: string } };
// The same Cognito client is used by other apps on this origin. Keep wedding tokens separate.
const storage = {
 async getItem(key: string) { return localStorage.getItem('wedding-rsvp.' + key); },
 async setItem(key: string, value: string) { localStorage.setItem('wedding-rsvp.' + key, value); },
 async removeItem(key: string) { localStorage.removeItem('wedding-rsvp.' + key); },
};
const auth = new CognitoAuth({ userPoolId: 'us-west-2_WMOgHf6cc', clientId: '1kb3vbjtm4ppcme9g0hgt37fhk', tokenStorage: storage }, undefined, false);
const endpoint = import.meta.env.VITE_CORE_DB_URL as string | undefined;
const token = async () => {
 const session=await auth.fetchAuthSession();
 if(!session.tokens?.idToken)throw Error('Sign in to review replies');
 if(session.tokens.idToken.payload['custom:tenantId'] !== 'wedding')throw Error('This account is not configured for wedding replies');
 return session.tokens.idToken.toString();
};
export function SharedReplies({ site, unlocked, guests, invites, onApplied }: { site: string | null; unlocked: boolean; guests: { id: string; name: string; persons: number }[]; invites: Invite[]; onApplied: () => void }) {
 const [sort,setSort]=useState<string | null>('newest');
 const [search,setSearch]=useState('');
 const [matches,setMatches]=useState<Record<string,string | null>>({});
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState<string | null>(null);
 const [feedback,setFeedback]=useState<Feedback[]>([]);
 const [rows,setRows]=useState<Item[]>([]),[error,setError]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[signed,setSigned]=useState(false),[history,setHistory]=useState(false),[challenge,setChallenge]=useState(false),[newPassword,setNewPassword]=useState('');
 async function request(path:string,init:RequestInit={}) {if(!endpoint)throw Error('Core services URL is not configured');const r=await fetch(endpoint.replace(/\/$/,'')+path,{...init,headers:{Authorization:await token(),'Content-Type':'application/json'}});if(!r.ok)throw Error('Could not access replies');return r.status===204?null:r.json()}
 async function load(){try {
  async function list<T>(collection:string):Promise<T[]>{let all:T[]=[],cursor='';do{const data=await request('/collections/'+collection+'/items?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));all=all.concat(data.items);cursor=data.nextCursor||''}while(cursor);return all}
  const [replies,comments]=await Promise.all([list<Item>('wedding-rsvp'),list<Feedback>('wedding-feedback')]);
  setRows(replies.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));
  setFeedback(comments.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));setError('');
 }catch(e){setError((e as Error).message)}}
 useEffect(() => {
  let active = true;
  void (async () => {
   try {
    const session = await auth.fetchAuthSession();
    if (active && session.tokens?.idToken?.payload['custom:tenantId'] === 'wedding') {
     setSigned(true);
     await load();
    }
   } catch { /* No usable saved session: show the sign-in form. */ }
  })();
  return () => { active = false; };
 }, []);
 async function signIn(){try{const result=await auth.signIn({username,password});if(!result.isSignedIn){
 if(result.nextStep.signInStep==='CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' && !result.nextStep.missingAttributes?.length){setPassword('');setChallenge(true);setError('');return}
 throw Error('Additional account setup is required: '+result.nextStep.signInStep);
 }await token();setPassword('');setSigned(true);await load()}catch(e){setPassword('');const err=e as {name?:string;message?:string};const known=['NotAuthorizedException','UserNotFoundException','PasswordResetRequiredException','TooManyRequestsException','NetworkError','UserAlreadyAuthenticatedException','InvalidParameterException','SignInException','EmptySignInPassword','TypeError','Error'];setError(err.message?.startsWith('Additional account setup') ? err.message : known.includes(err.name||'') ? 'Sign-in failed: '+err.name : 'Sign-in failed. Please check the username, password and connection.')}}
 async function completeFirstLogin(){try{const result=await auth.confirmSignIn({challengeResponse:newPassword});setNewPassword('');if(!result.isSignedIn)throw Error();await token();setChallenge(false);setSigned(true);await load()}catch{setNewPassword('');setError('Password change failed or more account setup is required.')}}
 const visible = useMemo(() => rows.filter(r=>(history||r.data.status!=='reviewed') && r.data.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>sort==='name'?a.data.name.localeCompare(b.data.name):sort==='count'?b.data.headcount-a.data.headcount:sort==='version'?a.data.card.localeCompare(b.data.card):b.createdAt.localeCompare(a.createdAt)),[rows,history,search,sort]);
 const activeRows=rows.filter(r=>r.data.status!=='reviewed');
 const count14=activeRows.reduce((n,r)=>n+(['both','14'].includes(r.data.answer)?r.data.headcount:0),0);
 const count15=activeRows.reduce((n,r)=>n+(['both','15'].includes(r.data.answer)?r.data.headcount:0),0);
 function exportReplies() {
  const safe=(v:unknown)=>{const raw=String(v??'');const guarded=/^\s*[=+@\-\t\r]/.test(raw)?"'"+raw:raw;return '"'+guarded.replace(/"/g,'""')+'"'};
  const lines=[['Name','Invitation','Name order','Answer','People','Status','Matched household','Note','Received'],...visible.map(r=>[r.data.name,cards[r.data.card],r.data.order,answers[r.data.answer],r.data.headcount,r.data.status,guests.find(g=>g.id===r.data.householdId)?.name??'',r.data.note??'',r.createdAt])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='shared-invitation-replies.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function saveNote(row:Item) {
  setBusy(row.id);try {await request('/collections/wedding-rsvp/items/'+encodeURIComponent(row.id),{method:'PUT',body:JSON.stringify({...row.data,note:notes[row.id]??row.data.note??''})});await load()}catch(e){setError((e as Error).message)}finally{setBusy(null)}
 }
 async function applyShared(row:Item){
  const household=guests.find(g=>g.id===(matches[row.id]??row.data.householdId));
  if(!household){setError('Choose a household first.');return}
  const current=invites.filter(i=>i.guest_id===household.id);
  let plan: ReturnType<typeof planSharedReply>;
  try{plan=planSharedReply(row.data,household.persons,current)}catch(e){setError((e as Error).message);return}
  const changes=plan.map(r=>`${r.event_date}: ${r.coming} coming, ${r.declined} declined`).join('; ');
  const ok=await confirmDanger({title:`Apply reply to ${household.name}?`,message:`This replaces the attendance counts for this household. ${changes}. Any unaccounted household members remain unanswered. Check for duplicate replies first.`,confirmLabel:'Apply reply',confirmColor:'teal'});
  if(!ok)return;
  setBusy(row.id);try{
   // One upsert request updates all affected days together. Preserve every existing invitation field.
   const updates=plan.map(change=>{const original=current.find(i=>i.id===change.id)!;return {id:original.id,guest_id:original.guest_id,event_date:original.event_date,part:original.part??'full',coming:change.coming,maybe:change.maybe,declined:change.declined}});
   const {error:dbError}=await supabase.from('guest_rsvps').upsert(updates,{onConflict:'guest_id,event_date'});
   if(dbError)throw new Error(dbError.message);
   onApplied();
   try{await request('/collections/wedding-rsvp/items/'+encodeURIComponent(row.id),{method:'PUT',body:JSON.stringify({...row.data,householdId:household.id,note:notes[row.id]??row.data.note??'',status:'reviewed'})})}
   catch{throw new Error('Attendance was saved, but the reply could not be marked reviewed. Refresh before retrying.')}
   await load();setError('');
  }catch(e){setError((e as Error).message)}finally{setBusy(null)}
 }
 async function review(row:Item){try{await request('/collections/wedding-rsvp/items/'+encodeURIComponent(row.id),{method:'PUT',body:JSON.stringify({...row.data,status:row.data.status==='reviewed'?'new':'reviewed'})});await load()}catch(e){setError((e as Error).message)}}
 async function reviewFeedback(row:Feedback){try{await request('/collections/wedding-feedback/items/'+encodeURIComponent(row.id),{method:'PUT',body:JSON.stringify({...row.data,status:row.data.status==='reviewed'?'new':'reviewed'})});await load()}catch(e){setError((e as Error).message)}}
 const base=site?.split(/[?#]/)[0].replace(/\/(seal-v3|jharokha|next)\/?$/,'').replace(/\/$/,'');
 return <Paper withBorder p="md"><Stack gap="sm"><Title order={4}>Shared invitations</Title><Text size="sm">Anyone with a link can reply. Check for duplicates and update the guest list manually.</Text>
 {base?.startsWith('https://')&&['Paridhi','Pranjal'].map(first=><Group key={first}><Text size="sm">{first} first</Text>{Object.entries(cards).map(([card,title])=><CopyButton key={card} value={base+'/next/'+({both:'invite-pwp-tilak','15feb':'invite-pwp-haldi',baraat:'invite-pwp-wedding'} as const)[card as keyof typeof cards]+'/?order='+first.toLowerCase()}>{({copied,copy})=><Button size="xs" variant="light" onClick={copy}>{copied?'Copied':card==='baraat' && first==='Paridhi' ? 'Varmala onwards' : title}</Button>}</CopyButton>)}</Group>)}
 {!signed?(challenge?<><Text size="sm">Choose a new password to finish your first sign-in.</Text><PasswordInput label="New password" value={newPassword} onChange={e=>setNewPassword(e.currentTarget.value)} autoComplete="new-password"/><Button onClick={()=>void completeFirstLogin()}>Set password and sign in</Button></>:<><TextInput label="Core services username" value={username} onChange={e=>setUsername(e.currentTarget.value)} autoComplete="username"/><PasswordInput label="Core services password" value={password} onChange={e=>setPassword(e.currentTarget.value)} autoComplete="current-password"/><Button onClick={()=>void signIn()}>Sign in to review</Button></>):<><Group><Text>{rows.filter(r=>r.data.status!=='reviewed').length} awaiting review</Text><Button variant="subtle" onClick={()=>setHistory(!history)}>{history?'Hide reviewed':'Show reviewed'}</Button><Button variant="subtle" onClick={()=>void load()}>Refresh</Button><Button variant="subtle" onClick={()=>{void auth.signOut();setRows([]);setFeedback([]);setSigned(false)}}>Sign out</Button></Group>{<><Group><Text size="sm">14 Feb: {count14} people · 15 Feb: {count15} people in unreviewed submissions</Text></Group><Text size="xs" c="dimmed">These are submission totals, not guest counts. Duplicate replies can be included. Apply a matched reply to update the guest and room planning totals.</Text><Group grow><TextInput label="Search replies" value={search} onChange={e=>setSearch(e.currentTarget.value)} /><Select label="Sort by" value={sort} onChange={setSort} data={[{value:'newest',label:'Newest'},{value:'name',label:'Name'},{value:'count',label:'People'},{value:'version',label:'Invitation'}]}/></Group><Group><Button size="xs" variant="light" onClick={exportReplies}>Export CSV</Button><Button component={Link} to="/guests?tab=rooms" size="xs" variant="light">Plan rooms</Button><Button component={Link} to="/week" size="xs" variant="light">Plan transport</Button></Group>{visible.map(r=><Paper key={r.id} withBorder p="sm"><Stack gap="xs"><Text fw={600}>{r.data.name} · {answers[r.data.answer]} · {r.data.headcount} attending</Text><Text size="sm">{r.data.card==='baraat' && r.data.order==='paridhi' ? 'Varmala onwards' : cards[r.data.card]} · {r.data.order} first · {new Date(r.createdAt).toLocaleString()}</Text>{unlocked&&<><Select searchable clearable label="Match to a household" placeholder="Choose a household" value={matches[r.id]??r.data.householdId??null} onChange={v=>setMatches({...matches,[r.id]:v})} data={guests.map(g=>({value:g.id,label:`${g.name} · ${g.persons} people`}))}/><TextInput label="Planning note" value={notes[r.id]??r.data.note??''} onChange={e=>setNotes({...notes,[r.id]:e.currentTarget.value})}/><Group><Button size="xs" variant="light" disabled={!!busy} onClick={()=>void saveNote(r)}>Save note</Button><Button size="xs" disabled={!!busy} onClick={()=>void applyShared(r)}>Apply to household</Button><Button size="xs" variant="subtle" disabled={!!busy} onClick={()=>void review(r)}>{r.data.status==='reviewed'?'Reopen':'Mark reviewed'}</Button></Group></>}</Stack></Paper>)}</>}</>}
 {signed&&<><Title order={5}>Invitation review comments</Title><Text size="sm">Comments from the review link appear here. Anyone with the review link can submit a comment. They are separate from guest replies.</Text>{base?.startsWith('https://')&&<CopyButton value={base+'/next/invite-pwp-tilak/?order=paridhi&review=1'}>{({copied,copy})=><Button size="xs" variant="light" onClick={copy}>{copied?'Copied':'Copy Paridhi review link'}</Button>}</CopyButton>}{feedback.length===0?<Text size="sm" c="dimmed">No comments yet.</Text>:feedback.map(c=><Paper key={c.id} withBorder p="xs"><Text fw={600}>{c.data.section} · {c.data.name} · {c.data.status==='reviewed'?'Reviewed':'New'}</Text><Text size="sm" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{c.data.message}</Text><Text size="xs" c="dimmed">{c.data.card==='baraat' && c.data.order==='paridhi'?'Varmala onwards':cards[c.data.card]} · {c.data.order} first · {new Date(c.createdAt).toLocaleString()}</Text>{unlocked&&<Button size="xs" variant="light" onClick={()=>void reviewFeedback(c)}>{c.data.status==='reviewed'?'Reopen':'Mark reviewed'}</Button>}</Paper>)}</>}
 {error&&<Alert color="red">{error}</Alert>}</Stack></Paper>
}
