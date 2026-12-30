import Head from 'next/head'
import { useRef, useState, type FormEvent } from 'react'
import { getQueue } from '../lib/store'
import { skills, type Queue, type Ticket } from '../lib/queue'

export const getServerSideProps = async () => ({ props: { initial: getQueue() } })
const priorityNames = ['', 'High', 'Medium', 'Low']
const skillNames = {api:'API', ui:'UI', data:'Data', security:'Security'}
const reasons = {no_capacity:'Insufficient capacity', no_matching_skill:'No matching skill'}
async function post(path: string, body?: unknown) {
  const response = await fetch('/api/' + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)})
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}
export default function Home({ initial }: { initial: Queue }) {
  const [queue, setQueue] = useState(initial)
  const [priority,setPriority] = useState('')
  const [status,setStatus] = useState('')
  const [busy,setBusy] = useState('')
  const [message,setMessage] = useState('')
  const [formError,setFormError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const {agents, requests} = queue
  const assigned = requests.filter(r => r.agentId).length
  const used = requests.reduce((sum,r) => sum + (r.agentId ? r.effortPoints : 0),0)
  const capacity = agents.reduce((sum,a) => sum + a.capacity,0)
  const visible = requests.filter(r => (!priority || String(r.priority) === priority) &&
    (!status || (status === 'assigned') === Boolean(r.agentId)))
  async function run() {
    setBusy('run'); setMessage('')
    try {
      const result = await post('assignment')
      setQueue({agents:result.agents, requests:result.requests})
      const counts = Object.entries(reasons).map(([code,label]) => {
        const n = result.unassigned.filter((r: Ticket) => r.reason === code).length
        return n ? n + ' ' + label.toLowerCase() : ''
      }).filter(Boolean)
      setMessage(result.assignedCount + ' newly assigned. ' + result.unassigned.length + ' unassigned' + (counts.length ? ' (' + counts.join(', ') + ').' : '.'))
    } catch (error) { setMessage((error as Error).message) }
    finally { setBusy('') }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setBusy('create'); setFormError('')
    try {
      const ticket: Ticket = await post('requests', {title:fields.get('title'), priority:Number(fields.get('priority')), skill:fields.get('skill'), effortPoints:Number(fields.get('effortPoints'))})
      setQueue(current => ({...current,requests:[...current.requests,ticket].sort((a,b) => a.priority-b.priority || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))}))
      setPriority(''); setStatus(''); setMessage('Created “' + ticket.title + '”.')
      dialog.current?.close()
    } catch (error) { setFormError((error as Error).message) }
    finally { setBusy('') }
  }
  return <>
    <Head><title>Ops Queue · QuickOps</title><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
    <header><div className="bar"><strong className="brand"><i aria-hidden="true" />QuickOps</strong><span className="product">Operations workspace</span></div></header>
    <main>
      <section className="intro"><div><h1>Ops Queue</h1><p>Triage requests and assign work across your team.</p></div>
        <div className="actions"><button onClick={() => {setFormError('');dialog.current?.querySelector('form')?.reset();dialog.current?.showModal()}} disabled={!!busy}>＋ New request</button>
        <button className="primary" disabled={!!busy} onClick={run}><span aria-hidden="true">▷</span> {busy === 'run' ? 'Assigning…' : 'Run assignment'}</button></div></section>
      <div role="status" className={message ? 'notice' : ''}>{message}</div>
      <section className="metrics" aria-label="Queue totals">
        {[['Total requests',requests.length,'all'],['Assigned',assigned,'done'],['Unassigned',requests.length-assigned,'wait'],['Available capacity',capacity-used,'cap']].map(([label,value,key]) =>
          <div className="metric" key={key}><div className="metric-label"><i className={String(key)} />{label}</div><strong>{value}</strong>{key === 'cap' && <small> / {capacity} pts</small>}</div>)}
      </section>
      <div className="layout"><section className="panel"><div className="panel-head"><h2>Request queue</h2><span className="counter">{visible.length}</span></div>
      <div className="filters"><label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}><option value="">All priorities</option>{[1,2,3].map(p => <option key={p} value={p}>P{p} · {priorityNames[p]}</option>)}</select></label>
        <label>Assignment<select value={status} onChange={e => setStatus(e.target.value)}><option value="">All assignments</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option></select></label></div>
      <table><thead><tr>{['Request','Priority','Skill','Effort','Assignment'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{visible.map(r => <tr key={r.id}><td className="request"><small title={r.id}>{r.id}</small><b>{r.title}</b></td>
        <td><span className={'pill p'+r.priority}>P{r.priority} · {priorityNames[r.priority]}</span></td><td><span className="skill">{skillNames[r.skill]}</span></td><td className="effort">{r.effortPoints} pts</td>
        <td className="assignment"><span className={r.agentId ? 'assigned' : 'pending'}>{agents.find(a => a.id === r.agentId)?.name || 'Unassigned'}</span>{!r.agentId && <small>{r.reason ? reasons[r.reason] : 'Awaiting run'}</small>}</td></tr>)}</tbody></table>
        {!visible.length && <p className="empty">No requests match these filters.</p>}</section>
      <aside className="panel"><div className="panel-head"><h2>Agent capacity</h2></div>{agents.map((a,i) => {
        const load = requests.filter(r => r.agentId === a.id).reduce((sum,r) => sum+r.effortPoints,0)
        return <article key={a.id}><div className="agent"><span className={'avatar a'+i}>{a.name[0]}</span><div><b>{a.name}</b><small>{a.skills.map(s => skillNames[s]).join(' · ')}</small></div></div>
          <div className="track"><i style={{width:100*load/a.capacity+'%'}} /></div><small>{load} of {a.capacity} pts used</small></article>})}</aside></div>
    </main>
    <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={e => {if (busy) e.preventDefault()}}><form onSubmit={create}><h2 id="dialog-title">New request</h2>
      <label>Request title<input name="title" autoFocus required minLength={3} maxLength={120} placeholder="Describe the request" /></label>
      <label>Priority<select name="priority" defaultValue="2">{[1,2,3].map(p => <option key={p} value={p}>P{p} · {priorityNames[p]}</option>)}</select></label>
      <label>Required skill<select name="skill">{skills.map(s => <option key={s} value={s}>{skillNames[s]}</option>)}</select></label>
      <label>Effort points<input type="number" name="effortPoints" defaultValue="1" min="1" max="5" required /></label>
      <div role="alert">{formError}</div><div className="actions"><button type="button" disabled={!!busy} onClick={() => dialog.current?.close()}>Cancel</button><button className="primary" disabled={!!busy}>{busy === 'create' ? 'Creating…' : 'Create request'}</button></div></form></dialog>
  </>
}
