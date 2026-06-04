import CelebrationSuccess from '../components/CelebrationSuccess';

export default function AccountCreatedScreen({ navigation }) {
  const handleGoToDashboard = () => {
    // Wipe the navigation stack so back-button can't return to signup screens
    navigation.reset({
      index: 0,
      routes: [{ name: 'Dashboard' }],
    });
  };

  return (
    <CelebrationSuccess
      title={'Account created\nSuccessfully'}
      subtitle="Start Saving Now."
      buttonLabel="Go to Dashboard"
      onPress={handleGoToDashboard}
    />
  );
}
