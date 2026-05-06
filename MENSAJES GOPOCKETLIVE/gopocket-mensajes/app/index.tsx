import { Redirect } from 'expo-router';
import { useAuth } from '@/lib/authContext';
import { View, ActivityIndicator } from 'react-native';

export default function RootIndex() {
    const { session, loading } = useAuth();

    if (loading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#E91E63" />
            </View>
        );
    }

    if (!session) {
        return <Redirect href="/(auth)/login" />;
    }

    return <Redirect href="/(app)/conversations" />;
}
