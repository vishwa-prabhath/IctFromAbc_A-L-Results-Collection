import handleApiRequest from '../lib/app-handler.mjs';

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}
