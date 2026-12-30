import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import seed from './seed.json'
import { assign, type Agent, type Queue, type Ticket, type RequestInput } from './queue'

let connection: DatabaseSync | undefined
function transaction<T>(db: DatabaseSync, work: () => T, immediate = true): T {
  db.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
function database() {
  if (connection) return connection
  const path = resolve(process.env.QUICKOPS_DB || 'data/quickops.sqlite')
  mkdirSync(dirname(path), {recursive: true})
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON')
    transaction(db, () => {
      db.exec(`CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, skills TEXT NOT NULL, capacity INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, title TEXT NOT NULL, priority INTEGER NOT NULL, skill TEXT NOT NULL,
        effortPoints INTEGER NOT NULL, createdAt TEXT NOT NULL, agentId TEXT REFERENCES agents(id), reason TEXT);`)
      if (db.prepare('SELECT id FROM agents LIMIT 1').get()) return
      const insert = db.prepare('INSERT INTO agents VALUES (?,?,?,?)')
      for (const a of seed.agents) insert.run(a.id, a.name, JSON.stringify(a.skills), a.capacityPoints)
      for (const r of seed.requests) insertTicket(db, {...r, createdAt:new Date(r.createdAt).toISOString(), agentId:null, reason:null} as Ticket)
    })
    connection = db
    return db
  } catch (error) { db.close(); throw error }
}
function insertTicket(db: DatabaseSync, r: Ticket) {
  db.prepare('INSERT INTO requests (id,title,priority,skill,effortPoints,createdAt,agentId,reason) VALUES (?,?,?,?,?,?,?,?)')
    .run(r.id,r.title,r.priority,r.skill,r.effortPoints,r.createdAt,r.agentId,r.reason)
}
function snapshot(db: DatabaseSync): Queue {
  const agents = db.prepare('SELECT * FROM agents ORDER BY id').all().map(a => ({...a, skills: JSON.parse(String(a.skills))})) as Agent[]
  const requests = db.prepare('SELECT * FROM requests ORDER BY priority,createdAt,id').all() as unknown as Ticket[]
  return {agents,requests}
}
export function getQueue() {
  const db = database()
  return transaction(db, () => snapshot(db), false)
}
export function createRequest(input: RequestInput) {
  const ticket: Ticket = {...input, id:'R-' + randomUUID(), createdAt:new Date().toISOString(), agentId:null, reason:null}
  insertTicket(database(), ticket)
  return ticket
}
export function runAssignment() {
  const db = database()
  return transaction(db, () => {
    const before = snapshot(db)
    const updates = assign(before)
    const update = db.prepare('UPDATE requests SET agentId=?, reason=? WHERE id=? AND (agentId IS NOT ? OR reason IS NOT ?)')
    for (const r of updates) update.run(r.agentId,r.reason,r.id,r.agentId,r.reason)
    const unassigned = updates.filter(r => !r.agentId).map(({id,reason}) => ({id,reason}))
    return {assignedCount:updates.length-unassigned.length, unassigned, ...snapshot(db)}
  })
}
