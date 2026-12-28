/** Stands in front of all that a plugin adds, the same for every plugin and for nothing else in Sift. */
export const By = ({ name }: { name?: string }) => (
  <>
    <i className="psign" aria-hidden="true" />
    {name}
  </>
);
