import { useState, useEffect } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, ScrollView,
    Alert, TextInput, Modal, Switch, ActivityIndicator, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { supabase } from '@/lib/supabase';

const PINK = '#E91E63';

type StatusOption = 'online' | 'away' | 'offline';

const STATUS_OPTIONS: { value: StatusOption; label: string; desc: string; color: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { value: 'online', label: 'En línea', desc: 'Tus contactos pueden verte activo', color: '#22c55e', icon: 'radio-button-on' },
    { value: 'away', label: 'Ausente', desc: 'Apareces como ocupado', color: '#f59e0b', icon: 'moon' },
    { value: 'offline', label: 'Sin conexión', desc: 'Apareces como desconectado', color: '#9ca3af', icon: 'ellipse' },
];

export default function SettingsScreen() {
    const { user, signOut } = useAuth();
    const [status, setStatus] = useState<StatusOption>('online');
    const [savingStatus, setSavingStatus] = useState(false);
    const [showStatusModal, setShowStatusModal] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportText, setReportText] = useState('');
    const [sendingReport, setSendingReport] = useState(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);

    useEffect(() => {
        loadCurrentStatus();
    }, [user]);

    const loadCurrentStatus = async () => {
        if (!user) return;
        const { data } = await supabase
            .from('profiles')
            .select('status')
            .eq('id', user.id)
            .single();
        if (data?.status && STATUS_OPTIONS.find(s => s.value === data.status)) {
            setStatus(data.status as StatusOption);
        }
    };

    const saveStatus = async (newStatus: StatusOption) => {
        if (!user) return;
        setSavingStatus(true);
        setStatus(newStatus);
        setShowStatusModal(false);
        await supabase
            .from('profiles')
            .update({ status: newStatus, updated_at: new Date().toISOString() })
            .eq('id', user.id);
        setSavingStatus(false);
    };

    const sendReport = async () => {
        if (!reportText.trim()) {
            Alert.alert('Escribe tu reporte', 'Por favor describe el problema antes de enviarlo.');
            return;
        }
        setSendingReport(true);
        await supabase.from('problem_reports').insert({
            user_id: user?.id,
            description: reportText.trim(),
            platform: 'android',
            app: 'gopocket-mensajes',
        });
        setSendingReport(false);
        setReportText('');
        setShowReportModal(false);
        Alert.alert('✅ Reporte enviado', 'Gracias por reportar el problema. Lo revisaremos pronto.');
    };

    const currentStatusObj = STATUS_OPTIONS.find(s => s.value === status)!;

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#fcfcfc' }}>
            {/* Profile Card */}
            <View style={styles.profileCard}>
                <View style={styles.profileAvatar}>
                    <Text style={styles.profileInitial}>
                        {(user?.email ?? 'U').charAt(0).toUpperCase()}
                    </Text>
                </View>
                <View style={styles.profileInfo}>
                    <Text style={styles.profileName}>{user?.user_metadata?.full_name ?? user?.email ?? 'Usuario'}</Text>
                    <Text style={styles.profileEmail}>{user?.email}</Text>
                    <View style={styles.statusBadge}>
                        <View style={[styles.statusDot, { backgroundColor: currentStatusObj.color }]} />
                        <Text style={styles.statusLabel}>{currentStatusObj.label}</Text>
                    </View>
                </View>
            </View>

            {/* Presence Section */}
            <View style={styles.section}>
                <Text style={styles.sectionLabel}>PRESENCIA</Text>
                <TouchableOpacity style={styles.row} onPress={() => setShowStatusModal(true)}>
                    <Ionicons name={currentStatusObj.icon} size={22} color={currentStatusObj.color} style={styles.rowIcon} />
                    <View style={styles.rowInfo}>
                        <Text style={styles.rowTitle}>Mi estado</Text>
                        <Text style={styles.rowSub}>{currentStatusObj.desc}</Text>
                    </View>
                    {savingStatus
                        ? <ActivityIndicator size="small" color={PINK} />
                        : <Ionicons name="chevron-forward" size={20} color="#ccc" />
                    }
                </TouchableOpacity>
            </View>

            {/* Notifications Section */}
            <View style={styles.section}>
                <Text style={styles.sectionLabel}>NOTIFICACIONES</Text>
                <View style={styles.row}>
                    <Ionicons name="notifications-outline" size={22} color="#555" style={styles.rowIcon} />
                    <View style={styles.rowInfo}>
                        <Text style={styles.rowTitle}>Notificaciones push</Text>
                        <Text style={styles.rowSub}>Avisos de mensajes nuevos</Text>
                    </View>
                    <Switch
                        value={notificationsEnabled}
                        onValueChange={setNotificationsEnabled}
                        trackColor={{ false: '#e0e0e0', true: PINK }}
                        thumbColor="#fff"
                    />
                </View>
            </View>

            {/* Help Section */}
            <View style={styles.section}>
                <Text style={styles.sectionLabel}>AYUDA</Text>
                <TouchableOpacity style={styles.row} onPress={() => setShowReportModal(true)}>
                    <Ionicons name="bug-outline" size={22} color="#555" style={styles.rowIcon} />
                    <View style={styles.rowInfo}>
                        <Text style={styles.rowTitle}>Reportar un problema</Text>
                        <Text style={styles.rowSub}>Cuéntanos qué no funciona bien</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#ccc" />
                </TouchableOpacity>
                <View style={[styles.row, styles.rowBorderless]}>
                    <Ionicons name="information-circle-outline" size={22} color="#555" style={styles.rowIcon} />
                    <View style={styles.rowInfo}>
                        <Text style={styles.rowTitle}>Versión de la app</Text>
                        <Text style={styles.rowSub}>1.0.0</Text>
                    </View>
                </View>
            </View>

            {/* Sign Out */}
            <TouchableOpacity style={styles.signOutBtn} onPress={() => {
                Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Salir', style: 'destructive', onPress: signOut },
                ]);
            }}>
                <Ionicons name="log-out-outline" size={20} color={PINK} style={{ marginRight: 8 }} />
                <Text style={styles.signOutText}>Cerrar sesión</Text>
            </TouchableOpacity>

            {/* Status Modal */}
            <Modal visible={showStatusModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowStatusModal(false)}>
                <View style={styles.modal}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Mi estado</Text>
                        <TouchableOpacity onPress={() => setShowStatusModal(false)}>
                            <Ionicons name="close" size={24} color="#aaa" />
                        </TouchableOpacity>
                    </View>
                    {STATUS_OPTIONS.map(opt => (
                        <TouchableOpacity
                            key={opt.value}
                            style={[styles.statusOption, status === opt.value && styles.statusOptionSelected]}
                            onPress={() => saveStatus(opt.value)}
                        >
                            <View style={[styles.statusOptionDot, { backgroundColor: opt.color }]} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.statusOptionLabel}>{opt.label}</Text>
                                <Text style={styles.statusOptionDesc}>{opt.desc}</Text>
                            </View>
                            {status === opt.value && <Text style={styles.checkmark}>✓</Text>}
                        </TouchableOpacity>
                    ))}
                </View>
            </Modal>

            {/* Report Modal */}
            <Modal visible={showReportModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowReportModal(false)}>
                <View style={styles.modal}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Reportar problema</Text>
                        <TouchableOpacity onPress={() => setShowReportModal(false)}>
                            <Text style={styles.modalClose}>✕</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.reportHint}>Describe el problema con el mayor detalle posible:</Text>
                    <TextInput
                        style={styles.reportInput}
                        multiline
                        numberOfLines={6}
                        placeholder="Ej: Al abrir la app, la pantalla se congela y..."
                        placeholderTextColor="#bbb"
                        value={reportText}
                        onChangeText={setReportText}
                        textAlignVertical="top"
                    />
                    <TouchableOpacity
                        style={[styles.sendBtn, !reportText.trim() && styles.sendBtnDisabled]}
                        onPress={sendReport}
                        disabled={sendingReport || !reportText.trim()}
                    >
                        {sendingReport
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.sendBtnText}>Enviar reporte</Text>
                        }
                    </TouchableOpacity>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    profileCard: {
        backgroundColor: '#fff',
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        gap: 16,
        marginBottom: 20,
    },
    profileAvatar: {
        width: 72, height: 72, borderRadius: 36,
        backgroundColor: PINK, alignItems: 'center', justifyContent: 'center',
    },
    profileInitial: { color: '#fff', fontSize: 30, fontWeight: '800' },
    profileInfo: { flex: 1 },
    profileName: { fontSize: 18, fontWeight: '800', color: '#1a1a1a' },
    profileEmail: { fontSize: 13, color: '#888', marginTop: 2 },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusLabel: { fontSize: 12, color: '#555', fontWeight: '600' },
    section: {
        backgroundColor: '#fff',
        marginBottom: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#f0f0f0',
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#aaa',
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 6,
        letterSpacing: 0.5,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f5f5f5',
        gap: 12,
    },
    rowBorderless: { borderBottomWidth: 0 },
    rowEmoji: { fontSize: 22, width: 28, textAlign: 'center' },
    rowInfo: { flex: 1 },
    rowTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a1a' },
    rowSub: { fontSize: 12, color: '#aaa', marginTop: 2 },
    rowChevron: { fontSize: 22, color: '#ccc' },
    signOutBtn: {
        margin: 20,
        backgroundColor: '#fff',
        borderRadius: 14,
        padding: 16,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#ffb3c6',
    },
    signOutText: { color: PINK, fontWeight: '800', fontSize: 15 },
    // Modals
    modal: { flex: 1, backgroundColor: '#fff', padding: 24 },
    modalHeader: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 24,
    },
    modalTitle: { fontSize: 20, fontWeight: '800', color: '#1a1a1a' },
    modalClose: { fontSize: 18, color: '#aaa', padding: 4 },
    statusOption: {
        flexDirection: 'row', alignItems: 'center',
        padding: 16, borderRadius: 14, marginBottom: 10,
        backgroundColor: '#f8f8f8', gap: 14,
    },
    statusOptionSelected: { backgroundColor: '#fff5f8', borderWidth: 2, borderColor: PINK },
    statusOptionDot: { width: 18, height: 18, borderRadius: 9 },
    statusOptionLabel: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
    statusOptionDesc: { fontSize: 12, color: '#888', marginTop: 2 },
    checkmark: { fontSize: 20, color: PINK, fontWeight: '800' },
    reportHint: { fontSize: 14, color: '#888', marginBottom: 12 },
    reportInput: {
        backgroundColor: '#f7f7f7',
        borderRadius: 12,
        padding: 14,
        fontSize: 14,
        color: '#1a1a1a',
        borderWidth: 1.5,
        borderColor: '#ebebeb',
        minHeight: 120,
        marginBottom: 16,
    },
    sendBtn: {
        backgroundColor: PINK,
        borderRadius: 14,
        padding: 16,
        alignItems: 'center',
    },
    sendBtnDisabled: { opacity: 0.5 },
    sendBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
