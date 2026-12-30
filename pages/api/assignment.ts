import type { NextApiRequest, NextApiResponse } from 'next'
import { runAssignment } from '../../lib/store'
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.setHeader('Allow','POST').status(405).json({error:'Use POST.'})
  return res.json(runAssignment())
}
