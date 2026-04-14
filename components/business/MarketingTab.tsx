'use client';

import { 
    BarChart3, 
    Users, 
    Heart, 
    Megaphone, 
    TrendingUp, 
    ArrowRight,
    MousePointerClick,
    Eye
} from 'lucide-react';
import { useRouter } from 'next/navigation';

type MarketingTabProps = {
    profileId: string;
    followersCount?: number;
    interactionsCount?: number;
    profileViewsCount?: number;
};

export function MarketingTab({ profileId, followersCount = 0, interactionsCount = 0, profileViewsCount = 0 }: MarketingTabProps) {
    const router = useRouter();

    return (
        <div className="space-y-4">
            {/* Quick Stats */}
            <div className="space-y-2">
                <StatCard icon={Users} label="Seguidores" value={String(followersCount)} subValue={`+${followersCount} total`} color="blue" />
                <StatCard icon={Heart} label="Interacciones" value={String(interactionsCount)} subValue={`+${interactionsCount} total`} color="pink" />
                <StatCard icon={Eye} label="Vistas de perfil" value={String(profileViewsCount)} subValue={`+${profileViewsCount} total`} color="purple" />
            </div>

            {/* Advertising Section */}
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-5 text-white shadow-xl relative overflow-hidden">
                <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-2 text-pink-400">
                        <Megaphone className="w-4 h-4 fill-pink-400/20" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Publicidad Live</span>
                    </div>
                    <h4 className="text-sm font-black mb-1 tracking-tight">Impulsa tu negocio</h4>
                    <p className="text-gray-400 text-xs mb-4 leading-relaxed">
                        Crea campañas publicitarias para que miles de personas descubran tu negocio.
                    </p>
                    
                    <button 
                        onClick={() => router.push('/dashboard/publicidad')}
                        className="px-4 py-2.5 bg-white text-gray-900 rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2 hover:bg-gray-100 hover:scale-105 active:scale-95 transition-all"
                    >
                        Contratar Publicidad <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                </div>
                
                <Megaphone className="absolute -right-6 -bottom-6 w-32 h-32 text-white/5 rotate-12" />
            </div>

            {/* Ads Activity Placeholder */}
            <div className="border border-gray-100 rounded-2xl p-4 bg-white">
                <h5 className="text-xs font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <MousePointerClick className="w-3.5 h-3.5 text-gray-400" />
                    Campañas Activas
                </h5>
                <div className="py-8 flex flex-col items-center justify-center border-2 border-dashed border-gray-50 rounded-xl bg-gray-50/30">
                    <BarChart3 className="w-6 h-6 text-gray-200 mb-2" />
                    <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Sin campañas activas</p>
                </div>
            </div>
        </div>
    );
}

function StatCard({ icon: Icon, label, value, subValue, color }: { icon: any, label: string, value: string, subValue: string, color: 'blue' | 'pink' | 'purple' }) {
    const colorClasses = {
        blue: 'text-blue-500 bg-blue-50',
        pink: 'text-pink-500 bg-pink-50',
        purple: 'text-purple-500 bg-purple-50',
    };

    return (
        <div className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50/50">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${colorClasses[color]}`}>
                <Icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-500">{label}</p>
                <p className="text-[10px] text-green-500 font-medium">{subValue}</p>
            </div>
            <p className="text-xl font-black text-gray-900 shrink-0">{value}</p>
        </div>
    );
}
