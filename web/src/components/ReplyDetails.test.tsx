import {it,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {ReplyDetails,repliesCsv,type Item} from './ReplyDetails'
for(const card of ['both','15feb','baraat'] as const)
 for(const order of ['pranjal','paridhi'])
  for(const yes of [true,false]) it([card,order,yes].join(' '),()=>{
    const data:Item['data']={name:'QA, Test',phone:'+91 00000 00000',order,card,status:'new',answer:yes?'15':'no',headcount:yes?1:0,...(yes?{arrivalDate:'2027-02-15',arrivalTime:'09:15'}:{})} // guard:ignore fictional zero-number CSV fixture
    const html=renderToStaticMarkup(<ReplyDetails data={data}/>)
    const csv=repliesCsv([{data,id:'test',createdAt:'now'}],[])
    expect(html).toContain(data.phone)
    expect(html).toContain(yes?'2027-02-15 · Arrival time: 09:15':'— · Arrival time: —')
    expect(csv).toContain('"QA, Test"')
    expect(csv).toContain('"Phone","Arrival date","Arrival time"')
    expect(csv.endsWith('"\'+91 00000 00000",'+(yes?'"2027-02-15","09:15"':'"",""'))).toBe(true) // guard:ignore fictional zero-number CSV fixture
  })
