import PinLoginScreen from './screens/PinLoginScreen';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';

import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePushNotifications } from './lib/push';
import { ThemeProvider, useTheme, navigationTheme } from './theme/ThemeProvider';
import { applySystemNavBar } from './lib/systemNavBar';

// One react-query client for the whole app — caches list fetches so revisiting a
// screen reuses data instead of refetching. staleTime keeps recent data "fresh".
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false },
  },
});

// Automatic crash / error reporting. DSN is public-safe; the source-map upload
// auth token is provided by the build environment (SENTRY_AUTH_TOKEN), never here.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0.2,
});
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import {
  useFonts,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
} from '@expo-google-fonts/inter';

import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';

import Dashboard from './screens/Dashboard.js';
import Circles from './screens/Circles.js';
import Activity from './screens/Activity.js';
import Profile from './screens/Profile.js';
import EditProfile from './screens/EditProfile';
import VerificationStatus from './screens/VerificationStatus';
import Tier2Upgrade from './screens/Tier2Upgrade';
import TrustScoreDetail from './screens/TrustScoreDetail';
import BankAccountsList from './screens/BankAccountsList';
import AddBankAccount from './screens/AddBankAccount';
import SecuritySettings from './screens/SecuritySettings';
import HelpSupport from './screens/HelpSupport';
import SupportChat from './screens/SupportChat';
import DisputeForm from './screens/DisputeForm';
import TicketConfirmation from './screens/TicketConfirmation';
import DisputeDetail from './screens/DisputeDetail';
import MyTickets from './screens/MyTickets';
import SupportArticleList from './screens/SupportArticleList';
import SupportArticleDetail from './screens/SupportArticleDetail';
import SupportSearch from './screens/SupportSearch';
import ChangePin from './screens/ChangePin';
import FloatingTabBar from './components/FloatingTabBar';
import { ToastProvider } from './components/Toast';
import { GlobalBiometricNudgeProvider } from './components/GlobalBiometricNudgeProvider';
import { AppConfigProvider } from './components/AppConfig';
import AppGate from './components/AppGate';

const Tab = createMaterialTopTabNavigator();

function MainTabs() {
  // Scene background must follow the theme or tab switches flash white in dark.
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      tabBarPosition="bottom"
      tabBar={(props) => <FloatingTabBar {...props} />}
      sceneContainerStyle={{ backgroundColor: colors.bg }}
      screenOptions={{
        animationEnabled: false,
        swipeEnabled: true,
        // The floating bar handles all visuals; the default chrome is hidden.
      }}
    >
      <Tab.Screen name="Home" component={Dashboard} />
      <Tab.Screen name="Circles" component={Circles} />
      <Tab.Screen name="Activity" component={Activity} />
      <Tab.Screen name="Profile" component={Profile} />
    </Tab.Navigator>
  );
}

import OnboardingScreen from './screens/OnboardingScreen';
import LoginScreen from './screens/LoginScreen';
import PhoneNumberScreen from './screens/PhoneNumberScreen';
import VerifyNumberScreen from './screens/VerifyNumberScreen';
import BvnScreen from './screens/BvnScreen.js';
import NinScreen from './screens/NinScreen';
import TellUsAboutYou from './screens/TellUsAboutYou.js';
import AddProfilePhoto from './screens/AddProfilePhoto.js';
import LinkBank from './screens/LinkBank.js';
import CreatePIN from './screens/CreatePIN.js';
import Loading from './screens/Loading.js';
import AccountCreated from './screens/AccountCreated.js';
import ConfirmPIN from './screens/ConfirmPIN';
import CreateCircleStack from './screens/circles/CreateCircleStack';
import JoinCircle from './screens/JoinCircle';
import CircleInvitePreview from './screens/CircleInvitePreview';
import CircleJoined from './screens/CircleJoined';
import CircleDetail from './screens/CircleDetail';
import CircleChats from './screens/CircleChats';
import CircleMembersList from './screens/CircleMembersList';
import CircleAnalytics from './screens/CircleAnalytics';
import EditCircleSettings from './screens/EditCircleSettings';
import PayoutSchedule from './screens/PayoutSchedule';
import MemberDetail from './screens/MemberDetail';
import AddMember from './screens/AddMember';
import RemoveMember from './screens/RemoveMember';
import AssignPayoutOrder from './screens/AssignPayoutOrder';
import ChatDetail from './screens/ChatDetail';
import CircleSearch from './screens/CircleSearch';
import CircleUnavailable from './screens/CircleUnavailable';
import NotificationsScreen from './screens/NotificationsScreen';
import NotificationDetail from './screens/NotificationDetail';
import ForgotPinScreen from './screens/ForgotPinScreen';
import PayoutReceipt from './screens/PayoutReceipt';
import ContributionReceipt from './screens/ContributionReceipt';
import RecoveryNotice from './screens/RecoveryNotice';
import DefaultAlert from './screens/DefaultAlert';
import InsuranceRestored from './screens/InsuranceRestored';
import SendReminder from './screens/SendReminder';
import OurPromise from './screens/OurPromise';
import TwoLayerProtection from './screens/TwoLayerProtection';
import IntroAnimation from './screens/IntroAnimation';
import TransactionHistory from './screens/TransactionHistory';
import InsurancePool from './screens/InsurancePool';
import DeleteAccount from './screens/DeleteAccount';
import CircleInsuranceDetail from './screens/CircleInsuranceDetail';

const Stack = createNativeStackNavigator();

function App() {
  // Register device push tokens + route notification taps. Uses the nav ref so
  // a tap can navigate even when triggered from a cold/background launch.
  const navigationRef = useNavigationContainerRef();
  usePushNotifications(navigationRef);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
      <AppConfigProvider>
      <ToastProvider>
      <GlobalBiometricNudgeProvider navigationRef={navigationRef}>
        <Root navigationRef={navigationRef} />
      </GlobalBiometricNudgeProvider>
      </ToastProvider>
      </AppConfigProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

// Root sits BELOW ThemeProvider so it can read the active palette. It owns the
// font gate, the system nav-bar theming, and the navigator. Setting the nav
// theme background + per-screen contentStyle + the font-gate background all to
// colors.bg is what kills the white flash on transitions in dark mode.
function Root({ navigationRef }) {
  const { colors, isDark } = useTheme();

  const [fontsLoaded] = useFonts({
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  // Theme the Android system nav-bar ICONS whenever the theme changes (the bar
  // itself is transparent under edge-to-edge; our background draws behind it).
  useEffect(() => { applySystemNavBar(colors, isDark); }, [colors, isDark]);

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <QueryClientProvider client={queryClient}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Status bar adapts to the active theme (dark icons on light bg, and
          light icons on the dark bg). */}
      <ThemedStatusBar />
      <AppGate>
        <NavigationContainer ref={navigationRef} theme={navigationTheme(colors, isDark)}>
        <Stack.Navigator
          initialRouteName="IntroAnimation"
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
        >
          <Stack.Screen name="IntroAnimation" component={IntroAnimation} />
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="PhoneNumber" component={PhoneNumberScreen} />
          <Stack.Screen name="VerifyNumber" component={VerifyNumberScreen} />
          <Stack.Screen name="BvnScreen" component={BvnScreen} />
          <Stack.Screen name="NinScreen" component={NinScreen} />
          <Stack.Screen name="TellUsAboutYou" component={TellUsAboutYou} />
          <Stack.Screen name="AddProfilePhoto" component={AddProfilePhoto} />
          <Stack.Screen name="LinkBank" component={LinkBank} />
          <Stack.Screen name="CreatePIN" component={CreatePIN} />
          <Stack.Screen name="PinLogin" component={PinLoginScreen} />
          <Stack.Screen name="ForgotPin" component={ForgotPinScreen} />
          <Stack.Screen name="Loading" component={Loading} />
          <Stack.Screen name="AccountCreated" component={AccountCreated} />
          <Stack.Screen name="ConfirmPIN" component={ConfirmPIN} />
          <Stack.Screen name="Dashboard" component={MainTabs} />
          <Stack.Screen name="EditProfile" component={EditProfile} />
          <Stack.Screen name="VerificationStatus" component={VerificationStatus} />
          <Stack.Screen name="Tier2Upgrade" component={Tier2Upgrade} />
          <Stack.Screen name="TrustScoreDetail" component={TrustScoreDetail} />
          <Stack.Screen name="BankAccountsList" component={BankAccountsList} />
          <Stack.Screen name="AddBankAccount" component={AddBankAccount} />
          <Stack.Screen name="SecuritySettings" component={SecuritySettings} />
          <Stack.Screen name="HelpSupport" component={HelpSupport} />
          <Stack.Screen name="SupportChat" component={SupportChat} />
          <Stack.Screen name="DisputeForm" component={DisputeForm} />
          <Stack.Screen name="TicketConfirmation" component={TicketConfirmation} />
          <Stack.Screen name="DisputeDetail" component={DisputeDetail} />
          <Stack.Screen name="MyTickets" component={MyTickets} />
          <Stack.Screen name="SupportArticleList" component={SupportArticleList} />
          <Stack.Screen name="SupportArticleDetail" component={SupportArticleDetail} />
          <Stack.Screen name="SupportSearch" component={SupportSearch} />
          <Stack.Screen name="ChangePin" component={ChangePin} />
          <Stack.Screen name="ChatDetail" component={ChatDetail} />
          <Stack.Screen name="CreateCircle" component={CreateCircleStack} />
          <Stack.Screen name="JoinCircle" component={JoinCircle} />
          <Stack.Screen name="CircleInvitePreview" component={CircleInvitePreview} />
          <Stack.Screen name="CircleSearch" component={CircleSearch} />
          <Stack.Screen name="CircleUnavailable" component={CircleUnavailable} />
          <Stack.Screen name="SendReminder" component={SendReminder} />
          <Stack.Screen name="OurPromise" component={OurPromise} />
          <Stack.Screen name="TransactionHistory" component={TransactionHistory} />
          <Stack.Screen name="TwoLayerProtection" component={TwoLayerProtection} />
          <Stack.Screen
            name="CircleJoined"
            component={CircleJoined}
            options={{ gestureEnabled: false }}
          />
          <Stack.Screen name="CircleDetail" component={CircleDetail} />
          <Stack.Screen name="CircleChats" component={CircleChats} />
          <Stack.Screen name="CircleMembersList" component={CircleMembersList} />
          <Stack.Screen name="CircleAnalytics" component={CircleAnalytics} />
          <Stack.Screen name="EditCircleSettings" component={EditCircleSettings} />
          <Stack.Screen name="PayoutSchedule" component={PayoutSchedule} />
          <Stack.Screen name="MemberDetail" component={MemberDetail} />
          <Stack.Screen name="AddMember" component={AddMember} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="NotificationDetail" component={NotificationDetail} />
          <Stack.Screen name="PayoutReceipt" component={PayoutReceipt} />
          <Stack.Screen name="ContributionReceipt" component={ContributionReceipt} />
          <Stack.Screen name="RecoveryNotice" component={RecoveryNotice} />
          <Stack.Screen name="DefaultAlert" component={DefaultAlert} />
          <Stack.Screen name="DeleteAccount" component={DeleteAccount} />
          <Stack.Screen name="InsuranceRestored" component={InsuranceRestored} />
          <Stack.Screen name="InsurancePool" component={InsurancePool} />
          <Stack.Screen name="CircleInsuranceDetail" component={CircleInsuranceDetail} />
          <Stack.Screen
            name="RemoveMember"
            component={RemoveMember}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen name="AssignPayoutOrder" component={AssignPayoutOrder} />
        </Stack.Navigator>
        </NavigationContainer>
      </AppGate>
    </View>
    </QueryClientProvider>
  );
}

// Status bar that flips its icon color with the theme. Under edge-to-edge the
// bar is transparent and our background draws behind it, so we only set the icon
// `style` — `backgroundColor`/`translucent` are unsupported and would only warn.
function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

export default Sentry.wrap(App);