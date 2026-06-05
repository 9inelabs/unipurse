import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { NewCircleProvider } from './NewCircleContext';
import NewCircleScreen from './NewCircleScreen';
import ContributionAmountScreen from './ContributionAmountScreen';
import ProtectionPolicyScreen from './ProtectionPolicyScreen';
import InviteMembersScreen from './InviteMembersScreen';
import CircleLiveScreen from './CircleLiveScreen';
import { useTheme } from '../../theme/ThemeProvider';

const Stack = createNativeStackNavigator();

// Mount this as a single screen inside your root Stack.Navigator in App.js:
//   <Stack.Screen name="CreateCircle" component={CreateCircleStack} />
//
// Trigger from your Circles tab with:
//   navigation.navigate('CreateCircle')
//
// The NewCircleProvider keeps the in-progress draft alive across all 5 steps.
export default function CreateCircleStack() {
  const { colors } = useTheme();
  return (
    <NewCircleProvider>
      <Stack.Navigator
        initialRouteName="NewCircle"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="NewCircle" component={NewCircleScreen} />
        <Stack.Screen name="ContributionAmount" component={ContributionAmountScreen} />
        <Stack.Screen name="ProtectionPolicy" component={ProtectionPolicyScreen} />
        <Stack.Screen name="InviteMembers" component={InviteMembersScreen} />
        <Stack.Screen
          name="CircleLive"
          component={CircleLiveScreen}
          options={{ gestureEnabled: false }}
        />
      </Stack.Navigator>
    </NewCircleProvider>
  );
}
