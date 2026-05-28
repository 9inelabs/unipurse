import PinLoginScreen from './screens/PinLoginScreen';
import { useState, useEffect } from 'react';
import { supabase } from './lib/supabase';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View } from 'react-native';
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
import { Feather } from '@expo/vector-icons';

import Dashboard from './screens/Dashboard.js';
import Circles from './screens/Circles.js';
import Activity from './screens/Activity.js';
import Profile from './screens/Profile.js';

const Tab = createMaterialTopTabNavigator();

function MainTabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      tabBarPosition="bottom"
      screenOptions={{
        animationEnabled: false,
        swipeEnabled: true,
        tabBarShowIcon: true,
        tabBarShowLabel: true,
        tabBarActiveTintColor: '#74ff5e',
        tabBarInactiveTintColor: '#6c6c6c',
        tabBarPressColor: 'transparent',
        tabBarStyle: {
          backgroundColor: '#fafafa',
          borderTopColor: '#d9d9d9',
          borderTopWidth: 0.5,
          paddingTop: 8,
          paddingBottom: insets.bottom + 4,
          height: 64 + insets.bottom,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
          textTransform: 'none',
          marginTop: 2,
        },
        tabBarIndicatorStyle: {
          backgroundColor: 'transparent',
          height: 0,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={Dashboard}
        options={{ tabBarIcon: ({ color }) => <Feather name="home" size={20} color={color} /> }}
      />
      <Tab.Screen
        name="Circles"
        component={Circles}
        options={{ tabBarIcon: ({ color }) => <Feather name="users" size={20} color={color} /> }}
      />
      <Tab.Screen
        name="Activity"
        component={Activity}
        options={{ tabBarIcon: ({ color }) => <Feather name="activity" size={20} color={color} /> }}
      />
      <Tab.Screen
        name="Profile"
        component={Profile}
        options={{ tabBarIcon: ({ color }) => <Feather name="user" size={20} color={color} /> }}
      />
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
import PayoutReceipt from './screens/PayoutReceipt';
import ContributionReceipt from './screens/ContributionReceipt';
import RecoveryNotice from './screens/RecoveryNotice';
import DefaultAlert from './screens/DefaultAlert';
import InsuranceRestored from './screens/InsuranceRestored';
import SendReminder from './screens/SendReminder';
import OurPromise from './screens/OurPromise';
import TwoLayerProtection from './screens/TwoLayerProtection';

const Stack = createNativeStackNavigator();

export default function App() {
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
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setInitialRoute(session ? 'PinLogin' : 'Onboarding');
    });
  }, []);

  if (!fontsLoaded || !initialRoute) {
    return <View style={{ flex: 1, backgroundColor: '#fafafa' }} />;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName={initialRoute}
          screenOptions={{ headerShown: false }}
        >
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
          <Stack.Screen name="Loading" component={Loading} />
          <Stack.Screen name="AccountCreated" component={AccountCreated} />
          <Stack.Screen name="ConfirmPIN" component={ConfirmPIN} />
          <Stack.Screen name="Dashboard" component={MainTabs} />
          <Stack.Screen name="ChatDetail" component={ChatDetail} />
          <Stack.Screen name="CreateCircle" component={CreateCircleStack} />
          <Stack.Screen name="JoinCircle" component={JoinCircle} />
          <Stack.Screen name="CircleInvitePreview" component={CircleInvitePreview} />
          <Stack.Screen name="CircleSearch" component={CircleSearch} />
          <Stack.Screen name="CircleUnavailable" component={CircleUnavailable} />
          <Stack.Screen name="SendReminder" component={SendReminder} />
          <Stack.Screen name="OurPromise" component={OurPromise} />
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
          <Stack.Screen name="PayoutReceipt" component={PayoutReceipt} />
          <Stack.Screen name="ContributionReceipt" component={ContributionReceipt} />
          <Stack.Screen name="RecoveryNotice" component={RecoveryNotice} />
          <Stack.Screen name="DefaultAlert" component={DefaultAlert} />
          <Stack.Screen name="InsuranceRestored" component={InsuranceRestored} />
          <Stack.Screen
            name="RemoveMember"
            component={RemoveMember}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen name="AssignPayoutOrder" component={AssignPayoutOrder} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}