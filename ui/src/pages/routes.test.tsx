import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderApp } from '../test/render';
import { stubIdentityApi } from '../test/apiMocks';
import { makeToken } from '../test/fetchMock';
import spec from '../test/fixtures/openapi.json';

const SIGNED_IN = makeToken({ sub: 'demo-admin', roles: ['platform_admin'], clr: 'restricted', exp: Math.floor(Date.now() / 1000) + 600 });

describe('left menu routing', () => {
  it('lists the menu in the required order, with Check My Understanding at the bottom', () => {
    stubIdentityApi();
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const labels = within(nav).getAllByRole('link').map((a) => a.textContent);
    expect(labels).toEqual([
      'Overview', 'API reference', 'Term glossary', 'About this Project', 'Tools & Frameworks', 'Code explainer',
    ]);
    const footer = document.querySelector('.nav-footer') as HTMLElement;
    expect(within(footer).getByRole('link').textContent).toBe('Check My Understanding');
  });

  it.each([
    ['/', 'Sign in and inspect a token'],
    ['/api', 'API reference'],
    ['/knowledge/glossary', 'Term glossary'],
    ['/knowledge/about', 'About this Project'],
    ['/knowledge/tools', 'Tools & Frameworks'],
    ['/knowledge/code', 'Code explainer'],
    ['/learn', 'Check My Understanding'],
  ])('renders the page for %s', async (route, heading) => {
    stubIdentityApi();
    renderApp(route);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });

  it('sends /knowledge to the glossary and shows a not-found page for unknown paths', async () => {
    stubIdentityApi();
    const first = renderApp('/knowledge');
    expect(await screen.findByRole('heading', { level: 1, name: 'Term glossary' })).toBeInTheDocument();
    first.unmount();
    renderApp('/no-such-page');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('marks the Knowledge Base tab that matches the route', async () => {
    stubIdentityApi();
    renderApp('/knowledge/tools');
    await screen.findByRole('heading', { level: 1, name: 'Tools & Frameworks' });
    const tabs = within(screen.getByRole('navigation', { name: 'Knowledge Base sections' }));
    expect(tabs.getByRole('link', { name: 'Tools & Frameworks' }).className).toContain('tab-active');
    expect(tabs.getByRole('link', { name: 'Term glossary' }).className).not.toContain('tab-active');
  });
});

describe('overview: sign-in and token inspector', () => {
  it('shows the API as ready and the flow diagram', async () => {
    stubIdentityApi();
    renderApp('/');
    expect(await screen.findByText('ready')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /client logs in/i })).toBeInTheDocument();
    expect(screen.getByText('No token yet')).toBeInTheDocument();
  });

  it('shows unreachable when readiness fails', async () => {
    stubIdentityApi((url) => (url === '/health/ready' ? { status: 503, body: { code: 'down', message: 'x' } } : undefined));
    renderApp('/');
    expect(await screen.findByText('unreachable')).toBeInTheDocument();
  });

  it('signs in with the typed password, stores the token, and inspects it', async () => {
    const { calls } = stubIdentityApi();
    renderApp('/');
    fireEvent.click(await screen.findByRole('button', { name: 'demo-agent' }));
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'typed-by-user' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and get a token' }));

    // The empty inspector has the same heading, so wait for a field that only the token view shows.
    expect(await screen.findByLabelText('Decoded header')).toBeInTheDocument();
    const login = calls.find((c) => c.url === '/v1/auth/login');
    expect(JSON.parse(String(login?.init.body))).toEqual({ username: 'demo-agent', password: 'typed-by-user' });
    expect(sessionStorage.getItem('identity.token')).toMatch(/\./);
    // The password field is cleared after a successful sign-in.
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('Decoded header').textContent).toContain('HS256');
  });

  it('reports a wrong password as a plain message', async () => {
    stubIdentityApi((url) => (url === '/v1/auth/login' ? { status: 401, body: { code: 'invalid_credentials', message: 'username or password is incorrect' } } : undefined));
    renderApp('/');
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'nope-nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and get a token' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username or password is incorrect.');
  });

  it('tells the user how long to wait after a 429 rate limit', async () => {
    stubIdentityApi((url) => (url === '/v1/auth/login' ? { status: 429, body: { code: 'rate_limited', message: 'slow down' }, headers: { 'Retry-After': '30' } } : undefined));
    renderApp('/');
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'nope-nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and get a token' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 30 seconds.');
  });

  it('shows a generic message for other failures', async () => {
    stubIdentityApi((url) => (url === '/v1/auth/login' ? { status: 500, body: { code: 'boom', message: 'server exploded' } } : undefined));
    renderApp('/');
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'nope-nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and get a token' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('server exploded');
  });

  it('falls back to a generic sign-in message for non-API errors', async () => {
    const { fn } = stubIdentityApi();
    renderApp('/');
    const field = await screen.findByLabelText('Password');
    // Make the next request fail at the network layer, not with an HTTP status.
    fn.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fireEvent.change(field, { target: { value: 'nope-nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and get a token' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
  });

  it('asks the server to verify the token and lists the permissions it returns', async () => {
    stubIdentityApi();
    renderApp('/', SIGNED_IN);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask the server: is this token valid?' }));
    expect(await screen.findByText('Accepted.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('user demo-user');
    expect(screen.getByRole('group', { name: 'Demo users' })).toBeInTheDocument();
  });

  it('shows a forged copy as refused by the server with its code', async () => {
    stubIdentityApi();
    renderApp('/', SIGNED_IN);
    fireEvent.click(await screen.findByRole('button', { name: 'Try a forged copy' }));
    await waitFor(() => expect(screen.getByText('Refused')).toBeInTheDocument());
    expect(screen.getByText('invalid_token')).toBeInTheDocument();
  });

  it('reports a verification that fails for a reason other than 401', async () => {
    stubIdentityApi((url) => (url === '/v1/auth/me' ? { status: 500, body: { code: 'boom', message: 'verification broke' } } : undefined));
    renderApp('/', SIGNED_IN);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask the server: is this token valid?' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('verification broke');
  });

  it('signs out and returns to the empty inspector', async () => {
    stubIdentityApi();
    renderApp('/', SIGNED_IN);
    fireEvent.click(within(document.querySelector('main') as HTMLElement).getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('No token yet')).toBeInTheDocument();
    expect(sessionStorage.getItem('identity.token')).toBeNull();
  });

  it('warns when the stored value is not a JWT', async () => {
    stubIdentityApi();
    renderApp('/', 'not-a-jwt');
    expect(await screen.findByRole('alert')).toHaveTextContent('not a JWT');
  });

  it('shows the token lifetime from exp', async () => {
    stubIdentityApi();
    renderApp('/', SIGNED_IN);
    expect(await screen.findByText(/^\d+m \d{2}s$/)).toBeInTheDocument();
    expect(screen.getAllByText('platform_admin', { exact: false }).length).toBeGreaterThan(0);
  });

  it('shows expired when the token exp has passed', async () => {
    stubIdentityApi();
    renderApp('/', makeToken({ sub: 'x', roles: [], exp: 1 }));
    expect(await screen.findByText('expired')).toBeInTheDocument();
  });
});

describe('API reference page', () => {
  it('renders every operation from the real OpenAPI document', async () => {
    stubIdentityApi();
    renderApp('/api');
    expect(await screen.findByLabelText('Operations')).toBeInTheDocument();
    const paths = document.querySelectorAll('.op-path');
    expect(paths).toHaveLength(Object.values(spec.paths).reduce((n, ops) => n + Object.keys(ops).length, 0));
    expect(screen.getByRole('link', { name: 'Open Swagger UI' })).toHaveAttribute('href', '/docs');
    expect(screen.getByText('request: LoginIn')).toBeInTheDocument();
  });

  it('shows an error when the spec cannot be loaded', async () => {
    stubIdentityApi((url) => (url === '/openapi.json' ? { status: 503, body: { code: 'down', message: 'spec unavailable' } } : undefined));
    renderApp('/api');
    expect(await screen.findByRole('alert')).toHaveTextContent('spec unavailable');
  });
});

describe('knowledge pages', () => {
  it('filters glossary terms and shows an empty message when nothing matches', async () => {
    stubIdentityApi();
    renderApp('/knowledge/glossary');
    const filter = await screen.findByLabelText('Filter terms');
    fireEvent.change(filter, { target: { value: 'rotation' } });
    expect(screen.getByRole('heading', { name: 'Key rotation' })).toBeInTheDocument();
    fireEvent.change(filter, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText(/No term matches/)).toBeInTheDocument();
  });

  it('shows the PRD status counts on About this Project', async () => {
    stubIdentityApi();
    renderApp('/knowledge/about');
    expect(await screen.findByText('4 of 4')).toBeInTheDocument();
    expect(screen.getAllByText('Met offline (unit test)')).toHaveLength(4);
    expect(screen.getByText(/AWS adapters\. DynamoCounter/)).toBeInTheDocument();
  });

  it('renders the code explainer excerpts and the request flow', async () => {
    stubIdentityApi();
    renderApp('/knowledge/code');
    expect(await screen.findByRole('heading', { name: 'Request flow' })).toBeInTheDocument();
    expect(screen.getByText('Refuse anything that is not HS256')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

describe('Check My Understanding', () => {
  it('checks one answer at a time and counts the score', async () => {
    stubIdentityApi();
    renderApp('/learn');
    const radios = document.querySelectorAll('input[type="radio"][name="q1"]');
    expect(radios).toHaveLength(4);
    const checkButtons = screen.getAllByRole('button', { name: 'Check answer' });
    expect(checkButtons[0]).toBeDisabled();
    expect(checkButtons[1]).toBeDisabled();

    fireEvent.click(radios[0]);
    fireEvent.click(checkButtons[0]);
    expect(screen.getByRole('status')).toHaveTextContent('Not quite.');
    expect(screen.getByText('Score 0 of 1 checked')).toBeInTheDocument();

    const q2 = document.querySelectorAll('input[type="radio"][name="q2"]');
    fireEvent.click(q2[2]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Check answer' })[1]);
    expect(screen.getByText('Score 1 of 2 checked')).toBeInTheDocument();
    expect(screen.getAllByRole('status').at(-1)).toHaveTextContent('Correct.');

    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByText('Score 0 of 0 checked')).toBeInTheDocument();
  });
});

describe('visibility of the signed-in principal in the top bar', () => {
  it('shows the subject from the token, and "Not signed in" without one', async () => {
    stubIdentityApi();
    const { unmount } = renderApp('/', SIGNED_IN);
    expect(await screen.findByText('demo-admin', { selector: 'strong' })).toBeInTheDocument();
    unmount();
    sessionStorage.clear();
    renderApp('/', null);
    expect(screen.getByText('Not signed in')).toBeInTheDocument();
  });
});
