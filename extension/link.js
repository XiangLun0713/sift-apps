/** The Sift link for a pull request page, or null for any other address. */
export function link(address) {
  const url = URL.canParse(address) ? new URL(address) : null;
  const m = url?.origin === 'https://github.com' && url.pathname.match(/^\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(\/|$)/);
  return m ? `sift://pr/${m[1]}/${m[2]}/${m[3]}` : null;
}
