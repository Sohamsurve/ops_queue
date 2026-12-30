import type { NextApiRequest, NextApiResponse } from 'next'
import { getQueue } from '../../lib/store'
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.setHeader('Allow','GET').status(405).json({error:'Use GET.'})
  res.setHeader('Cache-Control','no-store')
  return res.json(getQueue().agents)
}
