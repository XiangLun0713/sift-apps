/** Text that GitHub has already cleaned. The page's policy blocks scripts from anywhere else. */
export const Html = ({ html }: { html: string }) => (
  // eslint-disable-next-line react/no-danger -- the only place that does this, for HTML by GitHub alone
  <div className="body" dangerouslySetInnerHTML={{ __html: html }} />
);
