import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assign, validate, ValidationError } from '../lib/queue.ts'

const makeAgent = (id,capacity=3) => ({id, name:id, capacity, skills:['api']})
const makeTicket = (id,extra={}) => ({
  id,title:'Example request',priority:2,skill:'api',effortPoints:2,
  createdAt:'2026-11-10T09:00:00.000Z',agentId:null,reason:null,...extra
})

test('distinguishes missing skills from insufficient capacity, counting existing work', () => {
  const [a,b] = assign({agents:[makeAgent('A1')],requests:[
    makeTicket('R0',{agentId:'A1'}),makeTicket('R1',{skill:'security'}),makeTicket('R2')
  ]})
  assert.equal(a.reason,'no_matching_skill')
  assert.equal(b.reason,'no_capacity')
})
test('chooses greatest remaining capacity then lowest agent ID, recalculating after each allocation', () => {
  const result = assign({agents:[makeAgent('A3',4),makeAgent('A2',6),makeAgent('A1',4)],
    requests:[makeTicket('R1'),makeTicket('R2')]})
  assert.deepEqual(result.map(r => r.agentId),['A2','A1'])
})
test('orders by priority, UTC creation time, then ID', () => {
  const result = assign({agents:[makeAgent('A1',2)],requests:[
    makeTicket('R1'),makeTicket('R4',{priority:1}),makeTicket('R3',{priority:1}),
    makeTicket('R2',{priority:1,createdAt:'2026-11-11T09:00:00.000Z'})
  ]})
  assert.deepEqual(result.map(r => r.id),['R3','R4','R2','R1'])
  assert.equal(result[0].agentId,'A1')
})
test('supplied seed assigns six requests and a second run preserves every row', () => {
  const seed = JSON.parse(readFileSync(new URL('../lib/seed.json',import.meta.url)))
  const agents = seed.agents.map(({capacityPoints, ...agent}) => ({...agent, capacity:capacityPoints}))
  const first = assign({agents,requests:seed.requests})
  assert.deepEqual(Object.fromEntries(first.map(r => [r.id,r.agentId || r.reason])),{
    R101:'A2',R102:'A1',R103:'A3',R104:'A2',R105:'no_matching_skill',R106:'no_capacity',
    R107:'A1',R108:'no_capacity',R109:'A2'
  })
  function apply(rows,updates) { return rows.map(row => updates.find(r => r.id === row.id) || row) }
  const saved = apply(seed.requests,first)
  const second = assign({agents,requests:saved})
  assert.equal(second.filter(r => r.agentId).length,0)
  assert.deepEqual(apply(saved,second),saved)
})
test('validates types, allowed values and inclusive boundaries', () => {
  const input = {title:'  API  ',priority:1,skill:'api',effortPoints:1}
  assert.equal(validate(input).title,'API')
  assert.equal(validate({...input,title:'a'.repeat(120),priority:3,effortPoints:5}).effortPoints,5)
  for (const bad of [null,[],{},'request',...[
    {title:' x '},{title:'x'.repeat(121)},{priority:'1'},{priority:4},{skill:'ops'},
    {effortPoints:0},{effortPoints:6},{effortPoints:1.5},{effortPoints:'2'}
  ].map(fields => ({...input,...fields}))]) assert.throws(() => validate(bad),ValidationError)
})
