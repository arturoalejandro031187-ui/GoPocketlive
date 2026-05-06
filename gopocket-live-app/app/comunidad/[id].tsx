import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Image, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/store/authStore';

const PINK = '#E91E63';

interface Community {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  member_count: number;
}

export default function ComunidadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuthStore();
  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [isMember, setIsMember] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('communities')
      .select('id,name,description,cover_url,member_count')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => {
        setCommunity(data as Community);
        setLoading(false);
      });
  }, [id]);

  const handleJoin = async () => {
    if (!session?.user?.id || joining) return;
    setJoining(true);
    const newMember = !isMember;
    setIsMember(newMember);
    if (newMember) {
      await supabase.from('community_members').insert({ community_id: id, user_id: session.user.id });
    } else {
      await supabase.from('community_members').delete()
        .eq('community_id', id).eq('user_id', session.user.id);
    }
    setJoining(false);
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>;

  if (!community) {
    return (
      <View style={s.center}>
        <Ionicons name="people-outline" size={48} color="#d1d5db" />
        <Text style={s.notFound}>Comunidad no encontrada</Text>
      </View>
    );
  }

  return (
    <ScrollView style={s.safe}>
      {/* Cover */}
      {community.cover_url
        ? <Image source={{ uri: community.cover_url }} style={s.cover} />
        : <View style={[s.cover, s.coverPlaceholder]}>
            <Ionicons name="people" size={48} color="#fff" />
          </View>
      }

      <View style={s.body}>
        <Text style={s.name}>{community.name}</Text>
        {community.description ? (
          <Text style={s.desc}>{community.description}</Text>
        ) : null}

        <View style={s.row}>
          <Ionicons name="people-outline" size={15} color="#6b7280" />
          <Text style={s.memberCount}>{community.member_count.toLocaleString()} miembros</Text>
        </View>

        <TouchableOpacity
          style={[s.joinBtn, isMember && s.joinBtnLeave]}
          onPress={handleJoin}
          disabled={joining}
          activeOpacity={0.85}
        >
          {joining
            ? <ActivityIndicator size="small" color={isMember ? PINK : '#fff'} />
            : <Text style={[s.joinBtnText, isMember && s.joinBtnTextLeave]}>
                {isMember ? 'Salir de comunidad' : 'Unirse a comunidad'}
              </Text>
          }
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  notFound: { fontSize: 15, color: '#9ca3af', marginTop: 10 },
  cover: { width: '100%', height: 180, backgroundColor: PINK },
  coverPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  body: { backgroundColor: '#fff', padding: 20 },
  name: { fontSize: 22, fontWeight: '800', color: '#1a1a1a', marginBottom: 8 },
  desc: { fontSize: 14, color: '#4b5563', lineHeight: 21, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 20 },
  memberCount: { fontSize: 14, color: '#6b7280' },
  joinBtn: { backgroundColor: PINK, borderRadius: 12, paddingVertical: 14, alignItems: 'center', shadowColor: PINK, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  joinBtnLeave: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: PINK },
  joinBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  joinBtnTextLeave: { color: PINK },
});
