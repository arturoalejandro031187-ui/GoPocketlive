'use client';

import { Share2, Settings, ShieldCheck, Camera, Store } from 'lucide-react';

type Profile = {
    id: string;
    name: string;
    handle: string;
    avatar_url: string | null;
    cover_url: string | null;
    category: string | null;
};

export function BusinessProfileHeader({ profile, isOwner, onEdit }: { profile: Profile, isOwner: boolean, onEdit: () => void }) {
    return (
        <div className="relative">
            {/* Banner / Cover */}
            <div className="h-48 md:h-64 w-full bg-gradient-to-r from-gray-200 to-gray-300 relative overflow-hidden">
                {profile.cover_url ? (
                    <img src={profile.cover_url} alt="" className="w-full h-full object-cover" />
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center opacity-10">
                        <Store className="w-32 h-32" />
                    </div>
                )}
                {isOwner && (
                    <button className="absolute top-4 right-4 bg-black/50 backdrop-blur-md text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-black/70 transition-all border border-white/20">
                        <Camera className="w-3.5 h-3.5" /> Cambiar portada
                    </button>
                )}
            </div>

            {/* Profile Info Row */}
            <div className="max-w-4xl mx-auto px-4">
                <div className="relative -mt-12 md:-mt-16 flex flex-col md:flex-row md:items-end justify-between gap-4">
                    {/* Avatar & Name */}
                    <div className="flex flex-col md:flex-row md:items-end gap-4">
                        <div className="relative group">
                            <div className="w-24 h-24 md:w-32 md:h-32 rounded-3xl bg-white p-1 md:p-1.5 shadow-xl">
                                <div className="w-full h-full rounded-2xl bg-gradient-to-br from-pink-500 to-red-600 flex items-center justify-center text-white text-3xl font-black overflow-hidden relative">
                                    {profile.avatar_url ? (
                                        <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        profile.name[0].toUpperCase()
                                    )}
                                    {isOwner && (
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer">
                                            <Camera className="w-6 h-6 text-white" />
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="absolute -bottom-1 -right-1 bg-white p-0.5 rounded-full shadow-md">
                                <div className="bg-pink-500 text-white p-1 rounded-full">
                                    <ShieldCheck className="w-4 h-4" />
                                </div>
                            </div>
                        </div>

                        <div className="mb-2">
                            <h1 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight">{profile.name}</h1>
                            <p className="text-gray-500 font-bold mt-1">@{profile.handle}</p>
                            <p className="text-[11px] text-gray-400 font-medium mt-0.5 mb-1">Empresa</p>
                            <div className="flex items-center gap-4 text-xs font-bold text-gray-400">
                                <span><strong>0</strong> Seguidores</span>
                                <span><strong>0</strong> Publicaciones</span>
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 mb-2">
                        {isOwner ? (
                            <button 
                                onClick={onEdit}
                                className="px-5 py-2.5 bg-white border border-gray-200 rounded-2xl font-bold text-gray-700 shadow-sm hover:shadow-md hover:bg-gray-50 transition-all flex items-center gap-2"
                            >
                                <Settings className="w-4 h-4" /> Configurar
                            </button>
                        ) : (
                            <button className="flex-1 md:flex-none px-8 py-2.5 bg-gradient-to-r from-pink-500 to-red-500 text-white rounded-2xl font-bold shadow-lg shadow-pink-200 hover:scale-[1.02] active:scale-95 transition-all">
                                Seguir empresa
                            </button>
                        )}
                        <button className="p-2.5 bg-white border border-gray-200 rounded-2xl text-gray-400 hover:text-gray-900 transition-colors shadow-sm">
                            <Share2 className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
