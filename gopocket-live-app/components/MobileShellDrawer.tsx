import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MOBILE_SHELL_NAV_GROUPS,
} from '@/lib/shellNavGroups';
import { formatDmTime } from '@/lib/formatDmTime';
import { followSidebarHref } from '@/lib/syncWebNavigation';
import { useAdminAccent } from '@/lib/theme/adminAccent';

const PINK = '#E91E63';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

type Conv = {
  id: string;
  peer: {
    id: string;
    full_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
  } | null;
  last_message_preview: string | null;
  last_message_at: string | null;
  unread_count: number;
};

type MineCommunity = { id: string; name: string; cover_url: string | null };
type BusinessProfileLite = { id: string; name: string; handle: string; avatar_url: string | null };

function peerLabel(p: Conv['peer']) {
  if (!p) return 'Usuario';
  return p.full_name?.trim() || p.nickname?.replace(/^@/, '') || 'Usuario';
}

export function MobileShellDrawer({
  visible,
  onClose,
  router,
  token,
  userId,
  displayName,
  handleLine,
  avatarUrl,
  onSignOut,
}: {
  visible: boolean;
  onClose: () => void;
  router: Router;
  token: string | null;
  userId: string | null;
  displayName: string;
  /** Ej. @nickname o email corto */
  handleLine: string;
  avatarUrl: string | null;
  onSignOut: () => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const drawerW = useMemo(() => Math.min(320, winW * 0.88), [winW]);
  const { accent, accentSoft, accentSoftBorder } = useAdminAccent();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [mine, setMine] = useState<MineCommunity[]>([]);
  const [businesses, setBusinesses] = useState<BusinessProfileLite[]>([]);
  const [convs, setConvs] = useState<Conv[]>([]);
  const [presence, setPresence] = useState<Record<string, { online: boolean }>>({});
  const [loadingRail, setLoadingRail] = useState(false);

  const toggleGroup = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const loadRails = useCallback(async () => {
    if (!token?.trim()) {
      setMine([]);
      setBusinesses([]);
      setConvs([]);
      return;
    }
    setLoadingRail(true);
    try {
      const base = API.replace(/\/$/, '');
      const [cRes, dRes, bRes] = await Promise.all([
        fetch(`${base}/api/communities?mine=1`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${base}/api/dm/conversations`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${base}/api/business-profiles`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const cJson = await cRes.json().catch(() => ({}));
      const dJson = await dRes.json().catch(() => ({}));
      const bJson = await bRes.json().catch(() => ({}));
      setMine(Array.isArray(cJson.communities) ? cJson.communities.slice(0, 8) : []);
      const rawBiz = Array.isArray(bJson.profiles) ? bJson.profiles : [];
      const bizClean: BusinessProfileLite[] = rawBiz
        .filter((x: unknown) => {
          const o = x as { id?: string; handle?: string };
          return Boolean(o?.id && String(o.handle || '').trim());
        })
        .slice(0, 8)
        .map((x: unknown) => {
          const o = x as { id: string; name?: string; handle?: string; avatar_url?: string | null };
          return {
            id: o.id,
            name: String(o.name || 'Empresa').trim() || 'Empresa',
            handle: String(o.handle || '').replace(/^@+/, '').trim(),
            avatar_url: typeof o.avatar_url === 'string' ? o.avatar_url : null,
          };
        });
      setBusinesses(bizClean);
      const list: Conv[] = Array.isArray(dJson.conversations) ? dJson.conversations.slice(0, 5) : [];
      setConvs(list);
      const peerIds = [...new Set(list.map((c) => c.peer?.id).filter(Boolean) as string[])];
      if (peerIds.length) {
        const pRes = await fetch(`${base}/api/dm/presence?ids=${peerIds.join(',')}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const pJson = await pRes.json().catch(() => ({}));
        if (pJson.presence) setPresence(pJson.presence as Record<string, { online: boolean }>);
        else setPresence({});
      } else {
        setPresence({});
      }
    } catch {
      setMine([]);
      setBusinesses([]);
      setConvs([]);
    } finally {
      setLoadingRail(false);
    }
  }, [token]);

  useEffect(() => {
    if (visible) void loadRails();
  }, [visible, loadRails]);

  const openHref = (href: string) => {
    void followSidebarHref(router, href, userId, { onBeforeNavigate: onClose });
  };

  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={md.root}>
        <Pressable style={md.overlay} onPress={onClose} accessibilityLabel="Cerrar menú" />
        <View style={[md.panel, { width: drawerW, paddingTop: insets.top }]}>
          <View style={md.topBar}>
            <View style={md.logoRow}>
              <View style={md.logoDot}>
                <Ionicons name="radio" size={14} color="#fff" />
              </View>
              <Text style={md.logoText}>
                <Text style={md.logoDark}>GoPocket </Text>
                <Text style={md.logoLive}>Live</Text>
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={12} style={md.closeHit}>
              <Ionicons name="close" size={26} color="#374151" />
            </TouchableOpacity>
          </View>

          <ScrollView style={md.scroll} contentContainerStyle={md.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={md.profileBlock}>
              <View style={md.avatarLgWrap}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={md.avatarLg} />
                ) : (
                  <View style={md.avatarLgPh}>
                    <Text style={md.avatarLgPhTxt}>{initial}</Text>
                  </View>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={md.displayName} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={md.handleLine} numberOfLines={1}>
                  {handleLine}
                </Text>
              </View>
            </View>

            {MOBILE_SHELL_NAV_GROUPS.map((g) => {
              const open = !!expanded[g.id];
              return (
                <View key={g.id} style={md.group}>
                  <TouchableOpacity style={md.groupHeader} onPress={() => toggleGroup(g.id)} activeOpacity={0.7}>
                    <Text style={md.groupTitle}>{g.title.toUpperCase()}</Text>
                    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color="#9ca3af" />
                  </TouchableOpacity>
                  {open ? (
                    <View style={md.groupBody}>
                      {g.items.map((it) => {
                        const isGoMart = it.href.startsWith('/gomart');
                        return (
                          <TouchableOpacity
                            key={it.id}
                            style={[md.navRow, isGoMart ? { backgroundColor: accentSoft, borderWidth: 1, borderColor: accentSoftBorder } : null]}
                            onPress={() => openHref(it.href)}
                            activeOpacity={0.75}
                          >
                            <Ionicons name={it.icon as any} size={18} color={isGoMart ? accent : PINK} style={{ width: 22 }} />
                            <Text style={[md.navLabel, isGoMart ? { color: accent, fontWeight: '800' } : null]} numberOfLines={2}>
                              {it.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}

            <TouchableOpacity
              style={md.createBox}
              onPress={() => openHref('/dashboard/comunidades/crear')}
              activeOpacity={0.85}
            >
              <View style={md.createIcon}>
                <Ionicons name="add" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={md.createTitle}>Crear comunidad</Text>
                <Text style={md.createSub}>Grupos públicos o privados — para todos los perfiles</Text>
              </View>
            </TouchableOpacity>

            {mine.length > 0 ? (
              <View style={md.section}>
                <Text style={md.sectionTitle}>MIS COMUNIDADES</Text>
                {mine.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={md.commRow}
                    onPress={() => {
                      onClose();
                      router.push(`/comunidad/${c.id}` as any);
                    }}
                  >
                    <View style={md.commCover}>
                      {c.cover_url ? (
                        <Image source={{ uri: c.cover_url }} style={md.commCoverImg} />
                      ) : (
                        <Text style={md.commCoverPh}>{c.name[0]?.toUpperCase()}</Text>
                      )}
                    </View>
                    <Text style={md.commName} numberOfLines={2}>
                      {c.name}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#d1d5db" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {businesses.length > 0 ? (
              <View style={md.section}>
                <Text style={md.sectionTitle}>MIS EMPRESAS</Text>
                {businesses.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={md.commRow}
                    onPress={() => openHref(`/negocio/${encodeURIComponent(String(b.handle || '').replace(/^@+/, ''))}`)}
                  >
                    <View style={md.commCover}>
                      {b.avatar_url ? (
                        <Image source={{ uri: b.avatar_url }} style={md.commCoverImg} />
                      ) : (
                        <Text style={md.commCoverPh}>{b.name[0]?.toUpperCase()}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={md.commName} numberOfLines={1}>
                        {b.name}
                      </Text>
                      <Text style={md.businessHandle} numberOfLines={1}>
                        @{String(b.handle || '').replace(/^@+/, '')}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#d1d5db" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {token ? (
              <View style={md.msgCard}>
                <TouchableOpacity
                  style={md.msgCardHead}
                  onPress={() => openHref('/mensajes')}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color="#be185d" />
                    <Text style={md.msgCardHeadTxt}>MENSAJES</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#f472b6" />
                </TouchableOpacity>
                {loadingRail ? (
                  <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                    <ActivityIndicator color={PINK} />
                  </View>
                ) : convs.length === 0 ? (
                  <Text style={md.msgEmpty}>Sin conversaciones aún</Text>
                ) : (
                  convs.slice(0, 4).map((c) => {
                    const p = c.peer;
                    const online = p?.id ? !!presence[p.id]?.online : false;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={md.msgRow}
                        onPress={() => openHref(`/mensajes/${c.id}`)}
                        activeOpacity={0.8}
                      >
                        <View style={{ position: 'relative' }}>
                          <View style={md.msgAvatar}>
                            {p?.avatar_url ? (
                              <Image source={{ uri: p.avatar_url }} style={md.msgAvatarImg} />
                            ) : (
                              <Text style={md.msgAvatarTxt}>{peerLabel(p)[0]?.toUpperCase()}</Text>
                            )}
                          </View>
                          <View
                            style={[
                              md.presenceDot,
                              { backgroundColor: online ? '#10b981' : '#9ca3af' },
                            ]}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={md.msgName} numberOfLines={1}>
                            {peerLabel(p)}
                          </Text>
                          <Text style={md.msgPreview} numberOfLines={1}>
                            {c.last_message_preview || ' '}
                          </Text>
                        </View>
                        <Text style={md.msgTime}>{formatDmTime(c.last_message_at)}</Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            ) : null}
          </ScrollView>

          <TouchableOpacity
            style={md.logout}
            onPress={async () => {
              onClose();
              await onSignOut();
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="log-out-outline" size={20} color="#b91c1c" />
            <Text style={md.logoutTxt}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const md = StyleSheet.create({
  root: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  panel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#fff',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 2, height: 0 },
    elevation: 8,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoDot: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 17, fontWeight: '900' },
  logoDark: { color: '#111827' },
  logoLive: { color: PINK },
  closeHit: { padding: 4 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  profileBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  avatarLgWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#f3f4f6',
  },
  avatarLg: { width: '100%', height: '100%' },
  avatarLgPh: {
    flex: 1,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLgPhTxt: { color: '#fff', fontSize: 20, fontWeight: '800' },
  displayName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  handleLine: { fontSize: 12, color: '#9ca3af', marginTop: 2, fontWeight: '600' },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#f3f4f6' },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  groupTitle: { fontSize: 11, fontWeight: '800', color: '#6b7280', letterSpacing: 1 },
  groupBody: { paddingBottom: 8, paddingHorizontal: 8 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  navLabel: { fontSize: 13, fontWeight: '600', color: '#374151', flex: 1 },
  createBox: {
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#fbcfe8',
    backgroundColor: '#fdf2f8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  createIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTitle: { fontSize: 14, fontWeight: '800', color: '#9d174d' },
  createSub: { fontSize: 10, color: '#db2777', marginTop: 2, lineHeight: 14, opacity: 0.9 },
  section: { marginTop: 12, paddingHorizontal: 14 },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#9ca3af',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  commRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  commCover: {
    width: 28,
    height: 28,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commCoverImg: { width: '100%', height: '100%' },
  commCoverPh: { fontSize: 11, fontWeight: '800', color: '#6b7280' },
  commName: { flex: 1, fontSize: 12, fontWeight: '700', color: '#374151' },
  businessHandle: { fontSize: 10, color: '#9ca3af', marginTop: 1, fontWeight: '600' },
  msgCard: {
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  msgCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fdf2f8',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#fce7f3',
  },
  msgCardHeadTxt: { fontSize: 10, fontWeight: '900', color: '#be185d', letterSpacing: 1 },
  msgEmpty: { textAlign: 'center', fontSize: 11, color: '#6b7280', paddingVertical: 14 },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f9fafb',
  },
  msgAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgAvatarImg: { width: '100%', height: '100%' },
  msgAvatarTxt: { fontSize: 12, fontWeight: '800', color: '#6b7280' },
  presenceDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#fff',
  },
  msgName: { fontSize: 12, fontWeight: '800', color: '#111827' },
  msgPreview: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  msgTime: { fontSize: 9, color: '#9ca3af', fontWeight: '600' },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#f3f4f6',
  },
  logoutTxt: { fontSize: 14, fontWeight: '800', color: '#b91c1c' },
});
