import React from 'react';
import { View } from 'react-native';
import { Text } from "../components/HebrewText";
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontFamily, FontSize } from '../constants/theme';

export default function MaintenanceScreen() {
  return (
    <LinearGradient colors={['#080A12', '#0D1020', '#14102A']} style={{ flex: 1 }}>
      <SafeAreaView style={{ direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <Text style={{ fontSize: 64, marginBottom: 24 }}>🔧</Text>
        <Text style={{ alignSelf: 'stretch',  fontFamily: FontFamily.heading, fontSize: 28, color: '#fff', textAlign: 'right', marginBottom: 12 }}>
          האפליקציה בתחזוקה
        </Text>
        <Text style={{ alignSelf: 'stretch',  fontFamily: FontFamily.regular, fontSize: 16, color: '#94A3B8', textAlign: 'right', lineHeight: 26 }}>
          אנחנו עובדים על שיפורים.{'\n'}נחזור בקרוב! 🚀
        </Text>
        <View style={{ marginTop: 32, backgroundColor: 'rgba(124,111,247,0.15)', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: 'rgba(124,111,247,0.3)' }}>
          <Text style={{ alignSelf: 'stretch',  fontFamily: FontFamily.medium, fontSize: 14, color: '#7C6FF7', textAlign: 'right' }}>
            PsychoTechniPlus · בתחזוקה
          </Text>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
