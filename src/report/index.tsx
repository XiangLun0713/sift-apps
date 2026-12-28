import { feature } from '../feature';
import { CheckPage } from './CheckPage';
import { ReportPage } from './ReportPage';
import { type Report, useReport } from './useReport';

/** Whether Sift has all it needs, and a report for when something is wrong. Reports are off until Rust turns them on. */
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
    {
      id: 'check',
      name: 'Check Sift',
      group: 'Connections',
      at: 6,
      finds: [
        ['GitHub', 'signed in login works check'],
        ['GitHub CLI', 'gh version check'],
        ['Git', 'version check'],
        ['Claude Code', 'version signed in check'],
        ['Last sync', 'failed check'],
        ['What Sift remembers', 'database drafts check'],
        ['Disk space', 'room full check'],
      ],
      brief: () => <CheckPage sift={sift} />,
    },
    own.on && {
      id: 'report',
      name: 'Report a problem',
      group: 'Connections',
      at: 7,
      brief: () => <ReportPage sift={sift} own={own} />,
    },
  ],
});
