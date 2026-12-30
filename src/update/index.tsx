import { feature } from '../feature';
import { pageOf } from '../shell/slots';
import { UpdatesPage } from './UpdatesPage';
import { Way } from './Way';
import './update.css';

/** New versions of Sift: they load by themselves, wait for you, and leave a way back. Its state is in `useUpdates`. */
export const update = feature({
  id: 'update',
  actions: ({ updates: { state, restart }, moves }) => [
    !!state?.ready && {
      name: `Restart for Sift ${state.ready}`,
      group: 'act',
      also: 'update new version',
      run: restart,
    },
    !!state?.before && {
      name: `Go back to Sift ${state.before}`,
      group: 'act',
      also: 'update older version undo',
      run: () => moves.openPage(pageOf('update', 'updates')),
    },
  ],
  pages: (sift) => [
    {
      id: 'updates',
      name: 'Updates',
      group: 'Extras',
      about: 'New versions, and the way back',
      at: 10,
      finds: [
        ['New version', 'update look now restart'],
        ['Load new versions', 'update automatic by itself'],
        ['Which versions', 'beta finished early'],
        ['The version before', 'go back older downgrade'],
      ],
      brief: () => <UpdatesPage sift={sift} />,
      code: () => <Way of={sift.updates.state} />,
    },
  ],
});
