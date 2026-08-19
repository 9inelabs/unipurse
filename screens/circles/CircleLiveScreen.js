import { useRef } from 'react';

import CelebrationSuccess from '../../components/CelebrationSuccess';
import Reveal from '../../components/Reveal';
import { useNewCircle } from './NewCircleContext';

export default function CircleLiveScreen({ navigation }) {
  const { draft, reset } = useNewCircle();

  // Snapshot the circle name on first render so it survives any context
  // reset that happens before this screen finishes its exit animation.
  const snapshotName = useRef(draft.name).current;

  const handleView = () => {
    // Navigate FIRST so the destination starts loading, THEN reset the draft.
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('Dashboard', { screen: 'Home' });
    } else {
      navigation.popToTop();
    }
    reset();
  };

  return (
    <Reveal index={0} style={{ flex: 1 }}>
      <CelebrationSuccess
        title="Your circle is live!"
        accent={snapshotName}
        subtitle="Members have been notified. The first round begins as soon as everyone confirms."
        buttonLabel="View My Circle"
        onPress={handleView}
      />
    </Reveal>
  );
}
