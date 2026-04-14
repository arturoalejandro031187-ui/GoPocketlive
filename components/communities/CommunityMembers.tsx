'use client';

import { useState, useEffect } from 'react';
import { Search, Loader2, User } from 'lucide-react';
import Link from 'next/link';

type Member = {
    user_id: string;
    role: string;
    status: string;
    profiles: {
        nickname: string | null;
        full_name: string | null;
        avatar_url: string | null;
    } | null;
};

export default function CommunityMembers({ communityId, token }: { communityId: string, token: string | null }) {
    const [members, setMembers] = useState<Member[]>([]);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');

    useEffect(() => {
        const fetchMembers = async () => {
            try {
                const headers: HeadersInit = {};
                if (token) headers.authorization = `Bearer ${token}`;
                const res = await fetch(`/api/communities/${communityId}/members`, { headers });
                const data = await res.json();
                if (res.ok) {
                    setMembers(data.members || []);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchMembers();
    }, [communityId, token]);

    const filtered = members.filter(m => {
        const name = (m.profiles?.full_name || m.profiles?.nickname || '').toLowerCase();
        return name.includes(q.toLowerCase());
    });

    if (loading) {
        return (
            <div className="flex justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-pink-600" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="relative group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-pink-600 transition-colors" />
                <input 
                    className="w-full bg-white border border-gray-100 rounded-2xl py-4 pl-12 pr-4 text-sm shadow-sm outline-none focus:ring-2 focus:ring-pink-500/20 focus:border-pink-500 transition-all"
                    placeholder="Buscar miembros por nombre o nickname..."
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filtered.map((member) => (
                    <Link 
                        key={member.user_id} 
                        href={`/perfil/${member.profiles?.nickname || member.user_id}`}
                        className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:translate-y-[-2px] transition-all flex items-center gap-4 group"
                    >
                        <div className="relative">
                            <img 
                                src={member.profiles?.avatar_url || '/placeholder-avatar.png'} 
                                className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm ring-2 ring-gray-100 group-hover:ring-pink-100 transition-all" 
                            />
                            {member.role === 'admin' && (
                                <div className="absolute -bottom-1 -right-1 bg-pink-500 text-white p-1 rounded-full border-2 border-white shadow-sm" title="Administrador">
                                    <User className="w-2.5 h-2.5" />
                                </div>
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="font-bold text-gray-900 truncate group-hover:text-pink-600 transition-colors">
                                {member.profiles?.full_name || member.profiles?.nickname}
                            </p>
                            <p className="text-xs text-gray-400 truncate">@{member.profiles?.nickname}</p>
                            <div className="mt-1 flex items-center gap-1.5">
                                <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                    member.role === 'admin' ? 'bg-pink-100 text-pink-700' : 
                                    member.role === 'moderator' ? 'bg-blue-100 text-blue-700' : 
                                    'bg-gray-100 text-gray-500'
                                }`}>
                                    {member.role === 'admin' ? 'Administrador' : member.role === 'moderator' ? 'Moderador' : 'Miembro'}
                                </span>
                            </div>
                        </div>
                    </Link>
                ))}

                {filtered.length === 0 && (
                    <div className="col-span-full py-20 text-center animate-in fade-in zoom-in-95">
                        <User className="w-12 h-12 text-gray-100 mx-auto mb-4" />
                        <p className="text-gray-500 font-medium">No se encontraron miembros con ese nombre.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
