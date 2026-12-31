/** Nodes of the auth flow diagram, in request order. Titles match app/main.py and app/tools.py. */
export interface FlowNode {
  id: string;
  title: string;
  sub: string;
}

export const FLOW_STEPS: FlowNode[] = [
  { id: 'client', title: 'Client', sub: 'username + password' },
  { id: 'limit', title: 'Rate limit', sub: 'per user, per source' },
  { id: 'pbkdf2', title: 'PBKDF2 check', sub: 'salted hash compare' },
  { id: 'issue', title: 'Issue JWT', sub: 'HS256, kid, exp 15 min' },
  { id: 'verify', title: 'Verify token', sub: 'alg, sig, exp, iss, aud' },
  { id: 'rbac', title: 'Permission + clearance', sub: 'role table, per route' },
];
