import type { NextApiRequest, NextApiResponse } from 'next'
import { validate, ValidationError } from '../../lib/queue'
import { createRequest, getQueue } from '../../lib/store'
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control','no-store')
  if (req.method === 'GET') return res.json(getQueue().requests)
  if (req.method !== 'POST') return res.setHeader('Allow','GET, POST').status(405).json({error:'Use GET or POST.'})
  try {
    return res.status(201).json(createRequest(validate(req.body)))
  } catch (error) {
    if (error instanceof ValidationError) return res.status(400).json({error:error.message})
    throw error
  }
}
