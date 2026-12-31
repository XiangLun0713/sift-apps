import { feature } from '../feature';
import { ReportPage } from './ReportPage';
import { type Report, useReport } from './useReport';

/** A report for when something is wrong. Reports are off until Rust turns them on. */
export const report = feature<Report>({
  id: 'report',
  use: useReport,
  actions: (_, own) => [
    own.on && {
      name: 'Report a problem',
      group: 'act',
      also: 'bug crash broken issue feedback help',
      run: () => own.open(null),
    },
  ],
  pages: (sift, own) => [
    own.on && {
      id: 'report',
      name: 'Report a problem',
      about: 'Tell the makers what went wrong',
      brief: (tools) => <ReportPage sift={sift} own={own} {...tools} />,
    },
  ],
});
