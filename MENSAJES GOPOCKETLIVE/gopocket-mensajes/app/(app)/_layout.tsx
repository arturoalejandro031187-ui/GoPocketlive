import { Stack } from 'expo-router';

const PINK = '#E91E63';

export default function AppLayout() {
    return (
        <Stack
            screenOptions={{
                headerStyle: { backgroundColor: PINK },
                headerTintColor: '#fff',
                headerTitleStyle: { fontWeight: '800' },
                headerShadowVisible: false,
            }}
        />
    );
}
