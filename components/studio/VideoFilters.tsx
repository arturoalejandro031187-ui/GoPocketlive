'use client';

import { useState } from 'react';
import { Sparkles, Sun, Droplets, Palette } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// Video Filters — Real-time CSS filters + presets for live video
// ═══════════════════════════════════════════════════════════════════════════════

interface FilterPreset {
    name: string;
    emoji: string;
    filters: string;
}

const FILTER_PRESETS: FilterPreset[] = [
    { name: 'Normal', emoji: '📷', filters: 'none' },
    { name: 'Cálido', emoji: '🌅', filters: 'brightness(1.05) saturate(1.3) sepia(0.15)' },
    { name: 'Frío', emoji: '❄️', filters: 'brightness(1.05) saturate(0.9) hue-rotate(10deg)' },
    { name: 'Vivid', emoji: '🎨', filters: 'brightness(1.1) saturate(1.5) contrast(1.1)' },
    { name: 'Beauty', emoji: '✨', filters: 'brightness(1.08) contrast(0.95) blur(0.3px)' },
    { name: 'B&N', emoji: '🖤', filters: 'grayscale(1) contrast(1.1)' },
    { name: 'Vintage', emoji: '📻', filters: 'sepia(0.4) contrast(1.1) brightness(0.95)' },
    { name: 'Dramatic', emoji: '🎬', filters: 'contrast(1.3) brightness(0.9) saturate(0.8)' },
    { name: 'Pro HD+', emoji: '💎', filters: 'contrast(1.15) saturate(1.25) brightness(1.04)' },
];

export interface VideoFilterState {
    brightness: number;
    contrast: number;
    saturation: number;
    preset: string;
    cssFilter: string;
}

interface VideoFiltersProps {
    onFilterChange: (filter: string) => void;
    compact?: boolean;
}

export function VideoFilters({ onFilterChange, compact = false }: VideoFiltersProps) {
    const [brightness, setBrightness] = useState(100);
    const [contrast, setContrast] = useState(100);
    const [saturation, setSaturation] = useState(100);
    const [activePreset, setActivePreset] = useState('Normal');
    const [isExpanded, setIsExpanded] = useState(!compact);

    const buildFilter = (b: number, c: number, s: number) => {
        return `brightness(${b / 100}) contrast(${c / 100}) saturate(${s / 100})`;
    };

    const applyPreset = (preset: FilterPreset) => {
        setActivePreset(preset.name);
        setBrightness(100);
        setContrast(100);
        setSaturation(100);
        onFilterChange(preset.filters);
    };

    const handleSliderChange = (type: 'b' | 'c' | 's', value: number) => {
        let b = brightness, c = contrast, s = saturation;
        if (type === 'b') { b = value; setBrightness(value); }
        if (type === 'c') { c = value; setContrast(value); }
        if (type === 's') { s = value; setSaturation(value); }
        setActivePreset('');
        onFilterChange(buildFilter(b, c, s));
    };

    // Compact mobile mode — horizontal swipeable presets
    if (compact && !isExpanded) {
        return (
            <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                    <span className="text-white text-[10px] font-bold flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-pink-400" /> Filtros
                    </span>
                    <button onClick={() => setIsExpanded(true)} className="text-gray-500 text-[10px] hover:text-white">Ajustar</button>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    {FILTER_PRESETS.map(p => (
                        <button key={p.name} onClick={() => applyPreset(p)}
                            className={`flex-shrink-0 flex flex-col items-center gap-0.5 w-14 py-1.5 rounded-xl transition-all ${activePreset === p.name
                                ? 'bg-pink-600/30 border border-pink-500/50'
                                : 'bg-white/5 border border-white/5 hover:bg-white/10'
                                }`}>
                            <span className="text-lg">{p.emoji}</span>
                            <span className="text-[8px] text-gray-400">{p.name}</span>
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between">
                <h4 className="text-white text-xs font-bold flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-pink-400" /> Filtros de Video
                </h4>
                {compact && (
                    <button onClick={() => setIsExpanded(false)} className="text-gray-500 text-xs hover:text-white">Minimizar</button>
                )}
            </div>

            {/* Preset Grid */}
            <div className="grid grid-cols-4 gap-1.5">
                {FILTER_PRESETS.map(p => (
                    <button key={p.name} onClick={() => applyPreset(p)}
                        className={`flex flex-col items-center gap-1 py-2 rounded-xl transition-all ${activePreset === p.name
                            ? 'bg-pink-600/30 border border-pink-500/50 scale-105'
                            : 'bg-white/5 border border-white/5 hover:bg-white/10'
                            }`}>
                        <span className="text-lg">{p.emoji}</span>
                        <span className="text-[9px] text-gray-400 font-semibold">{p.name}</span>
                    </button>
                ))}
            </div>

            {/* Manual Sliders */}
            <div className="space-y-2 pt-1 border-t border-white/5">
                <div className="flex items-center gap-2">
                    <Sun className="w-3 h-3 text-yellow-400" />
                    <span className="text-[10px] text-gray-400 w-14">Brillo</span>
                    <input type="range" min={50} max={150} value={brightness}
                        onChange={e => handleSliderChange('b', Number(e.target.value))}
                        className="flex-1 h-1 bg-gray-700 rounded-full appearance-none cursor-pointer accent-yellow-400" />
                    <span className="text-[10px] text-gray-500 w-8 text-right">{brightness}%</span>
                </div>
                <div className="flex items-center gap-2">
                    <Palette className="w-3 h-3 text-blue-400" />
                    <span className="text-[10px] text-gray-400 w-14">Contraste</span>
                    <input type="range" min={50} max={150} value={contrast}
                        onChange={e => handleSliderChange('c', Number(e.target.value))}
                        className="flex-1 h-1 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-400" />
                    <span className="text-[10px] text-gray-500 w-8 text-right">{contrast}%</span>
                </div>
                <div className="flex items-center gap-2">
                    <Droplets className="w-3 h-3 text-emerald-400" />
                    <span className="text-[10px] text-gray-400 w-14">Saturación</span>
                    <input type="range" min={0} max={200} value={saturation}
                        onChange={e => handleSliderChange('s', Number(e.target.value))}
                        className="flex-1 h-1 bg-gray-700 rounded-full appearance-none cursor-pointer accent-emerald-400" />
                    <span className="text-[10px] text-gray-500 w-8 text-right">{saturation}%</span>
                </div>
            </div>
        </div>
    );
}
