# 🔮 Animations Attic — Rehydration Guide

This folder contains the animated splash and onboarding screens. They use
`react-native-reanimated` which is **NOT** currently installed because it
crashes Expo Go on startup.

## When to add them back

After you've finished all your other edits in Expo Go and you're ready to
build the FINAL APK for your leader, do the following — in order.

## Step 1: Install reanimated

```powershell
cd E:\projects\unipurse
npx expo install react-native-reanimated
```

## Step 2: Move files back into screens/

```powershell
# In Windows Explorer, do the following manually:
# 1. Cut attic\Splash.js → paste into screens\Splash.js
# 2. Cut attic\OnboardingScreen.animated.js → paste into screens\
#    Then rename screens\OnboardingScreen.animated.js → screens\OnboardingScreen.js
#    (overwrite the existing simple one)
```

Or via PowerShell from the project root:

```powershell
Move-Item attic\Splash.js screens\Splash.js -Force
Move-Item screens\OnboardingScreen.js attic\OnboardingScreen.simple.js  # backup
Move-Item attic\OnboardingScreen.animated.js screens\OnboardingScreen.js -Force
```

## Step 3: Update App.js to include Splash

Add the Splash import near the top with other screen imports:

```js
import Splash from './screens/Splash';
```

In the `<Stack.Navigator>`:
- Change `initialRouteName={initialRoute}` to `initialRouteName="Splash"`
- Remove the `useState(null)` for `initialRoute` and the `useEffect` that
  sets it (Splash handles session check now)
- Add `<Stack.Screen name="Splash" component={Splash} options={{ gestureEnabled: false }} />`
  as the FIRST screen in the navigator
- Add `screenOptions={{ headerShown: false, animation: 'fade', animationDuration: 350 }}`
  for smooth transitions

(Or just paste the App.with-animations.js file when Claude provides it.)

## Step 4: Build APK

```powershell
npx expo start --clear  # quick sanity check, ctrl+c to stop
eas build --platform android --profile preview
```

Wait ~15 min, install on phone, watch the animations play.

## ⚠️ Reminder

Reanimated v4 **requires** New Architecture which you already have enabled
(`"newArchEnabled": true` in app.json). Don't change that.

Reanimated v4 will **NOT** work in Expo Go. After re-installing it, you
have to use the EAS-built APK or a development build to test. So save
this rehydration for last.