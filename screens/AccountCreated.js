import CelebrationSuccess from '../components/CelebrationSuccess';
import Reveal from '../components/Reveal';

export default function AccountCreatedScreen({ navigation }) {
  const handleGoToDashboard = () => {
    // Wipe the navigation stack so back-button can't return to signup screens
    navigation.reset({
      index: 0,
      routes: [{ name: 'Dashboard' }],
    });
  };

  return (
    <Reveal index={0} style={{ flex: 1 }}>
      <CelebrationSuccess
        title={'Account created\nSuccessfully'}
        subtitle="Start Saving Now."
        buttonLabel="Go to Dashboard"
        onPress={handleGoToDashboard}
      />
    </Reveal>
  );
}
