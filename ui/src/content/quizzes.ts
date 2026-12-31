/** Check My Understanding. Answers come from this project's code and README (checked by tests). */

export interface Question {
  id: string;
  question: string;
  options: string[];
  /** Index into `options`. Exactly one option is correct. */
  answer: number;
  explanation: string;
}

export const QUESTIONS: Question[] = [
  {
    id: 'q1',
    question: 'Why does password storage use PBKDF2 with a unique salt per user?',
    options: [
      'It is faster than a single SHA-256, so login is quicker.',
      'It repeats the work many times and gives each user\'s hash its own salt.',
      'It lets one salt be shared by all users to save storage.',
      'It encrypts the password so the server can read it back.',
    ],
    answer: 1,
    explanation: 'hash_password() calls hashlib.pbkdf2_hmac with 210,000 iterations by default and a 16-byte random salt per user (app/tools.py).',
  },
  {
    id: 'q2',
    question: 'What does verify_token() check before it trusts any claim in a token?',
    options: [
      'The username in the payload matches the database.',
      'The token length is under 2 KB.',
      'The header names HS256 and a known key id, before the signature and claims are checked.',
      'The client IP address matches the one that logged in.',
    ],
    answer: 2,
    explanation: 'verify_token() reads the unverified header, refuses any alg other than HS256, looks up the kid in the key ring, and only then calls jwt.decode with the required claims (app/tools.py).',
  },
  {
    id: 'q3',
    question: 'Why are permissions re-derived from roles on every request instead of read from the token?',
    options: [
      'Tokens cannot carry any role information.',
      'A role change takes effect at the next call, not when the token expires.',
      'It makes tokens smaller on the wire.',
      'It removes the need for a signature check.',
    ],
    answer: 1,
    explanation: 'verify_token() calls permissions_for(roles) and clearance_for(roles) on each request. The token still carries roles and clr, but the decision comes from the current role table.',
  },
  {
    id: 'q4',
    question: 'What is the difference between a permission and a clearance in this service?',
    options: [
      'They are the same check under two names.',
      'A permission names an action such as documents:read; clearance names the highest data classification that may be read.',
      'A permission is for people and clearance is for agents only.',
      'Clearance is stored in the password hash.',
    ],
    answer: 1,
    explanation: 'ROLE_PERMISSIONS lists actions such as documents:read. ROLE_CLEARANCE and CLEARANCE_RANK set the highest classification (public to restricted). GET /v1/documents/{id} checks both.',
  },
  {
    id: 'q5',
    question: 'A valid token gets 403 on POST /v1/users. Which check failed?',
    options: [
      'The signature check, so the token is forged.',
      'The expiry check, so the token is too old.',
      'The users:manage permission, because the token is valid but its roles do not grant it.',
      'The rate limit, because too many requests were sent.',
    ],
    answer: 2,
    explanation: 'The route uses require("users:manage"). Authentication passed, so the failure is in authorize(), which returns forbidden (403). Rate limits apply only to login.',
  },
  {
    id: 'q6',
    question: 'Why does login still run a PBKDF2 check when the username does not exist?',
    options: [
      'To create the missing user automatically.',
      'To log the attempt for audit.',
      'So an unknown username takes about as long to refuse as a wrong password, and timing does not reveal which accounts exist.',
      'Because PBKDF2 is required for every request.',
    ],
    answer: 2,
    explanation: 'authenticate() verifies the password against a dummy hash when the user is unknown. Both paths take a similar time, so timing does not reveal valid usernames.',
  },
  {
    id: 'q7',
    question: 'If the model proposes keys.rotate, can the agent rotate keys?',
    options: [
      'Yes, if the caller holds keys:rotate.',
      'Yes, because the model is trusted.',
      'No. The tool is marked write, and writes run only from an explicit API call, never from model text.',
      'Only after a second login.',
    ],
    answer: 2,
    explanation: 'TOOLS in app/agent.py marks keys.rotate as write=True. DelegatedAgent.run() returns deny for any model-proposed write before it checks permissions.',
  },
  {
    id: 'q8',
    question: 'How does key rotation avoid logging users out?',
    options: [
      'It extends every token lifetime to one day.',
      'It deletes the old key and asks users to sign in again.',
      'It adds a new current key, and older keys stay in the ring so their tokens verify until they expire.',
      'It copies the same key into a new key id.',
    ],
    answer: 2,
    explanation: 'KeyRing.rotate() adds a key under a new kid and makes it current. verify_token() looks up the token kid, so tokens signed with the previous key still verify until exp.',
  },
];
