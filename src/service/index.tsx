import { feature } from '../feature';
import { type About, nameOf, newest, saidIn } from './said';
import { ServiceSaid } from './ServiceSaid';
import './service.css';

const VERSION: Record<About, string> = { now: 'This version', older: 'Older version', unknown: '' };

/**
 * What a service of your own wrote on GitHub about a PR. It is shown and nothing more: it never counts for the risk, the
 * fast lane or an approval, and nothing is sent to it.
 */
export const service = feature({
  id: 'service',
  sections: (sift) => {
    const { pr } = sift.rows;
    const { service: name } = sift.config;
    if (!pr || !name) return [];
    const said = saidIn(pr.raw, name);
    if (!said && !newest(sift.remarks.extras?.remarks, name)) return [];
    const open = said?.open.length;
    return [
      {
        id: 'said',
        name: 'Your own service',
        title: `What ${nameOf(name)} said`,
        count: [said && VERSION[said.about], open && `${open} open`].filter(Boolean).join(' · '),
        body: () => <ServiceSaid key={pr.key} sift={sift} pr={pr} />,
      },
    ];
  },
});
