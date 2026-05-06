import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Image, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore, displayName } from '@/lib/store/authStore';
import { MOBILE_SHELL_NAV_GROUPS } from '@/lib/shellNavGroups';
import { followSidebarHref } from '@/lib/syncWebNavigation';

const PINK = '#E91E63';

const SECTION_LABELS: Record<string, string> = {
  principal: 'PRINCIPAL',
  gestion: 'GESTIÓN',
  eventos: 'TIPOS DE LIVES',
  finanzas: 'FINANZAS',
  cuenta: 'MI CUENTA',
  soporte: 'SOPORTE',
};

/** Misma jerarquía y enlaces que `MOBILE_SHELL_NAV_GROUPS` / sidebar web móvil. */
const SECTIONS = MOBILE_SHELL_NAV_GROUPS.map((g) => ({
  id: g.id,
  label: SECTION_LABELS[g.id] ?? g.title.toUpperCase(),
  defaultOpen: g.id === 'principal',
  items: g.items,
}));

function Section({
  section,
  onNavigate,
}: {
  section: (typeof SECTIONS)[number];
  onNavigate: (href: string) => void;
}) {
  const [open, setOpen] = useState(section.defaultOpen);

  return (
    <View style={s.section}>
      <TouchableOpacity style={s.sectionHeader} onPress={() => setOpen((v) => !v)} activeOpacity={0.7}>
        <Text style={s.sectionLabel}>{section.label}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#9ca3af" />
      </TouchableOpacity>
      {open && (
        <View style={s.sectionBody}>
          {section.items.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={s.menuItem}
              onPress={() => onNavigate(item.href)}
              activeOpacity={0.7}
            >
              <Ionicons name={item.icon as any} size={18} color="#4b5563" style={s.menuIcon} />
              <Text style={s.menuLabel}>{item.label}</Text>
              {item.id === 'perfil' ? <View style={s.badge} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

export default function MiCuentaScreen() {
  const { session, profile, signOut } = useAuthStore();
  const router = useRouter();
  const name = displayName(profile, session?.user ?? null);
  const handle = profile?.nickname ? `@${profile.nickname}` : session?.user?.email ?? '@usuario';
  const initChar = name[0]?.toUpperCase() ?? 'U';
  const userId = session?.user?.id ?? null;

  const handleNavigate = useCallback(
    (href: string) => {
      void followSidebarHref(router, href, userId);
    },
    [router, userId]
  );

  const handleLogout = async () => {
    Alert.alert('Cerrar sesión', '¿Estás seguro de que quieres salir?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: async () => {
          await signOut();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <View style={s.headerLeft}>
          <View style={s.logoIcon}>
            <View style={s.liveDot} />
          </View>
          <Text style={s.logoText}>
            GoPocket <Text style={{ color: PINK }}>Live</Text>
          </Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={s.userCard}>
          <View style={s.userAvatar}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={s.userAvatarImg} />
            ) : (
              <Text style={s.userAvatarChar}>{initChar}</Text>
            )}
          </View>
          <View>
            <Text style={s.userName}>{name}</Text>
            <Text style={s.userHandle}>{handle}</Text>
          </View>
        </View>

        {SECTIONS.map((section) => (
          <Section key={section.id} section={section} onNavigate={handleNavigate} />
        ))}

        <TouchableOpacity
          style={s.createCommunityCard}
          onPress={() => handleNavigate('/dashboard/comunidades/crear')}
          activeOpacity={0.85}
        >
          <View style={s.createCommunityRow}>
            <Ionicons name="add-circle-outline" size={20} color={PINK} />
            <Text style={s.createCommunityTitle}>Crear comunidad</Text>
          </View>
          <Text style={s.createCommunitySubtitle}>Grupos públicos o privados — para todos los perfiles</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={18} color="#6b7280" />
          <Text style={s.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#fff',
    opacity: 0.9,
  },
  logoText: { fontSize: 18, fontWeight: '800', color: '#1a1a1a' },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarImg: { width: 40, height: 40, borderRadius: 20 },
  userAvatarChar: { fontSize: 16, fontWeight: '700', color: '#6b7280' },
  userName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  userHandle: { fontSize: 12, color: '#9ca3af', marginTop: 1 },
  section: { borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9ca3af',
    letterSpacing: 0.8,
  },
  sectionBody: { paddingBottom: 4 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    position: 'relative',
  },
  menuIcon: { marginRight: 12 },
  menuLabel: { fontSize: 14, color: '#374151', fontWeight: '500', flex: 1 },
  badge: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
    marginLeft: 4,
  },
  createCommunityCard: {
    margin: 16,
    borderRadius: 12,
    backgroundColor: '#fff5f7',
    borderWidth: 1,
    borderColor: '#fce7f3',
    padding: 14,
  },
  createCommunityRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  createCommunityTitle: { fontSize: 15, fontWeight: '700', color: PINK },
  createCommunitySubtitle: { fontSize: 12, color: '#9ca3af', lineHeight: 16 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  logoutText: { fontSize: 14, color: '#6b7280', fontWeight: '500' },
});
