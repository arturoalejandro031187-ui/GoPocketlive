import { Tabs } from 'expo-router';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PINK = '#E91E63';
const DARK = '#0f0f0f';

const TABS = [
  { name: 'index',       label: 'Inicio',    icon: 'home-outline',          iconActive: 'home'          },
  { name: 'explorar',    label: 'Explorar',  icon: 'compass-outline',       iconActive: 'compass'       },
  { name: 'comunidades', label: 'Comunidad', icon: 'people-outline',        iconActive: 'people'        },
  { name: 'mi-cuenta',   label: 'Cuenta',    icon: 'grid-outline',          iconActive: 'grid'          },
  { name: 'perfil',      label: 'Perfil',    icon: 'person-circle-outline', iconActive: 'person-circle' },
] as const;

function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[s.bar, { paddingBottom: insets.bottom + 4 }]}>
      {state.routes.map((route: any, index: number) => {
        const focused = state.index === index;
        const tab = TABS.find(t => t.name === route.name) ?? TABS[0];

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        // Center "+" button for Explorar (can be repurposed)
        if (route.name === 'explorar') {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={s.centerBtn}
              activeOpacity={0.85}
            >
              <View style={[s.centerBtnInner, focused && s.centerBtnActive]}>
                <Ionicons
                  name={focused ? 'compass' : 'compass-outline'}
                  size={26}
                  color={focused ? '#fff' : '#fff'}
                />
              </View>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={s.tabBtn}
            activeOpacity={0.7}
          >
            <Ionicons
              name={(focused ? tab.iconActive : tab.icon) as any}
              size={23}
              color={focused ? PINK : '#9ca3af'}
            />
            <Text style={[s.tabLabel, focused && s.tabLabelActive]}>
              {tab.label}
            </Text>
            {focused && <View style={s.tabDot} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {TABS.map(tab => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.label }}
        />
      ))}
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 8,
    elevation: 16,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 9,
    color: '#9ca3af',
    marginTop: 2,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabLabelActive: { color: PINK },
  tabDot: {
    position: 'absolute',
    top: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: PINK,
  },
  centerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 4,
  },
  centerBtnInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: PINK,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  centerBtnActive: {
    backgroundColor: '#c2185b',
  },
});
