/**
 * Central registry for premium emoji packs and handling of inline shortcodes.
 */

export interface PremiumEmoji {
    name: string;
    image: string;
    emoji: string;
}

export interface EmojiPack {
    name: string;
    reactions: PremiumEmoji[];
}

export const PACK_IMAGES: Record<string, EmojiPack> = {
    'capybaras-pack-v1': {
        name: 'Capibaras',
        reactions: [
            { name: 'Capi Feliz',      emoji: '😄', image: '/emojis/capibaras/capy_happy.png' },
            { name: 'Capi Lol',         emoji: '😂', image: '/emojis/capibaras/capy_laughing.png' },
            { name: 'Capi Amor',        emoji: '❤️', image: '/emojis/capibaras/capy_love.png' },
            { name: 'Capi Bravo',       emoji: '😡', image: '/emojis/capibaras/capy_angry.png' },
            { name: 'Capi Pensativo',   emoji: '🤔', image: '/emojis/capibaras/capy_thinking.png' },
            { name: 'Capi Confundido',  emoji: '😕', image: '/emojis/capibaras/capy_confused.png' },
            { name: 'Capi Cool',        emoji: '😎', image: '/emojis/capibaras/capy_cool.png' },
            { name: 'Capi ZZZ',         emoji: '😴', image: '/emojis/capibaras/capy_sleeping.png' },
            { name: 'Capi Shock',       emoji: '😱', image: '/emojis/capibaras/capy_surprised.png' },
            { name: 'Capi Guiño',       emoji: '😉', image: '/emojis/capibaras/capy_wink.png' },
            { name: 'Capi Fiesta',      emoji: '🎉', image: '/emojis/capibaras/capy_party.png' },
            { name: 'Capi Tristón',     emoji: '😢', image: '/emojis/capibaras/capy_sad.png' },
        ],
    },
    'gatitos-3d-v1': {
        name: 'Gatitos 3D',
        reactions: [
            { name: 'Gato Feliz',     emoji: '😄', image: '/emojis/gatitos/gato_feliz.png' },
            { name: 'Gato Risa',      emoji: '😂', image: '/emojis/gatitos/gato_risa.png' },
            { name: 'Gato Amor',      emoji: '❤️', image: '/emojis/gatitos/gato_amor.png' },
            { name: 'Gato Enojado',   emoji: '😡', image: '/emojis/gatitos/gato_enojado.png' },
            { name: 'Gato Triste',    emoji: '😢', image: '/emojis/gatitos/gato_triste.png' },
            { name: 'Gato Cool',      emoji: '😎', image: '/emojis/gatitos/gato_cool.png' },
            { name: 'Gato Dormido',   emoji: '😴', image: '/emojis/gatitos/gato_dormido.png' },
            { name: 'Gato Shock',     emoji: '😱', image: '/emojis/gatitos/gato_sorprendido.png' },
            { name: 'Gato Guiño',     emoji: '😉', image: '/emojis/gatitos/gato_guino.png' },
            { name: 'Gato Pensativo', emoji: '🤔', image: '/emojis/gatitos/gato_pensativo.png' },
            { name: 'Gato Fiesta',    emoji: '🎉', image: '/emojis/gatitos/gato_fiesta.png' },
            { name: 'Gato Fuego',     emoji: '🔥', image: '/emojis/gatitos/gato_fuego.png' },
        ],
    },
    'pixel-pack-v1': {
        name: 'Pixel Retro',
        reactions: [
            { name: 'Pixel Smile',      emoji: '🙂', image: '/emojis/pixel/pixel_smile.png' },
            { name: 'Pixel Grin',       emoji: '😄', image: '/emojis/pixel/pixel_laughing.png' },
            { name: 'Pixel Sad',        emoji: '☹️', image: '/emojis/pixel/pixel_sad.png' },
            { name: 'Pixel Cry',        emoji: '😢', image: '/emojis/pixel/pixel_crying.png' },
            { name: 'Pixel Rage',       emoji: '😡', image: '/emojis/pixel/pixel_angry.png' },
            { name: 'Pixel Love',       emoji: '😍', image: '/emojis/pixel/pixel_love.png' },
            { name: 'Pixel Cool',       emoji: '😎', image: '/emojis/pixel/pixel_cool.png' },
            { name: 'Pixel Sweat',      emoji: '😅', image: '/emojis/pixel/pixel_sweating.png' },
            { name: 'Pixel Blush',      emoji: '😊', image: '/emojis/pixel/pixel_blush.png' },
            { name: 'Pixel Blank',      emoji: '😐', image: '/emojis/pixel/pixel_blank.png' },
            { name: 'Pixel Wink',       emoji: '😉', image: '/emojis/pixel/pixel_wink.png' },
            { name: 'Pixel Worried',    emoji: '😟', image: '/emojis/pixel/pixel_worried.png' },
            { name: 'Pixel LOL',        emoji: '😂', image: '/emojis/pixel/pixel_joy.png' },
            { name: 'Pixel Clown',      emoji: '🤡', image: '/emojis/pixel/pixel_clown.png' },
            { name: 'Pixel Ghost',      emoji: '👻', image: '/emojis/pixel/pixel_ghost.png' },
            { name: 'Pixel Shock',      emoji: '😱', image: '/emojis/pixel/pixel_shock.png' },
        ],
    },
    'cat-pack-v1': {
        name: 'Caty Kawaii',
        reactions: [
            { name: 'Gatito Feliz',     emoji: '😄', image: '/emojis/cats/cat_happy.png' },
            { name: 'Gatito Risa',      emoji: '😂', image: '/emojis/cats/cat_laughing.png' },
            { name: 'Gatito Triste',    emoji: '😢', image: '/emojis/cats/cat_sad.png' },
            { name: 'Gatito Llanto',    emoji: '😭', image: '/emojis/cats/cat_crying.png' },
            { name: 'Gatito Furia',     emoji: '😡', image: '/emojis/cats/cat_angry.png' },
            { name: 'Gatito Amor',      emoji: '❤️', image: '/emojis/cats/cat_love.png' },
            { name: 'Gatito Cool',      emoji: '😎', image: '/emojis/cats/cat_cool.png' },
            { name: 'Gatito Sudor',     emoji: '😅', image: '/emojis/cats/cat_sweat.png' },
            { name: 'Gatito Sonrojo',   emoji: '😊', image: '/emojis/cats/cat_blush.png' },
            { name: 'Gatito Blank',     emoji: '😐', image: '/emojis/cats/cat_blank.png' },
            { name: 'Gatito Guiño',     emoji: '😉', image: '/emojis/cats/cat_wink.png' },
            { name: 'Gatito Preocupado', emoji: '😟', image: '/emojis/cats/cat_worried.png' },
            { name: 'Gatito Shock',     emoji: '😱', image: '/emojis/cats/cat_shock.png' },
            { name: 'Gatito Payaso',    emoji: '🤡', image: '/emojis/cats/cat_clown.png' },
            { name: 'Gatito Fantasma',  emoji: '👻', image: '/emojis/cats/cat_ghost.png' },
            { name: 'Gatito Fiesta',    emoji: '🎉', image: '/emojis/cats/cat_party.png' },
        ],
    },
    'chetitos-pack-v1': {
        name: 'Pack Chetitos',
        reactions: [
            { name: 'Amor Crunch',   emoji: '😍', image: '/emojis/chetitos/chetito_love.png' },
            { name: 'Crunch Extremo', emoji: '😆', image: '/emojis/chetitos/chetito_crunch_extreme.png' },
            { name: 'Encendido',     emoji: '🔥', image: '/emojis/chetitos/chetito_lit.png' },
            { name: 'Enchilado',     emoji: '🥵', image: '/emojis/chetitos/chetito_spicy.png' },
            { name: 'Enpolvado',     emoji: '🌫️', image: '/emojis/chetitos/chetito_powdered.png' },
            { name: 'Estrella',      emoji: '⭐', image: '/emojis/chetitos/chetito_star.png' },
            { name: 'Feliz Polvo',   emoji: '😊', image: '/emojis/chetitos/chetito_happy_dust.png' },
            { name: 'Flaming',       emoji: '🌶️', image: '/emojis/chetitos/chetito_flaming.png' },
            { name: 'Manos Polvo',   emoji: '🙌', image: '/emojis/chetitos/chetito_hands_dust.png' },
            { name: 'Papas Bien',    emoji: '👍', image: '/emojis/chetitos/chetito_good.png' },
            { name: 'Paws',          emoji: '🐾', image: '/emojis/chetitos/chetito_paws.png' },
            { name: 'Paz y Amor',    emoji: '✌️', image: '/emojis/chetitos/chetito_peace_love.png' },
        ],
    },
    'kawaii-cats-pack-v1': {
        name: 'Gatitos Kawaii Pro',
        reactions: [
            { name: 'Gatito Feliz',     emoji: '😄', image: '/emojis/kawaii-cats/cat_happy.png' },
            { name: 'Gatito Risa',      emoji: '😂', image: '/emojis/kawaii-cats/cat_laugh.png' },
            { name: 'Gatito Guiño',     emoji: '😉', image: '/emojis/kawaii-cats/cat_wink.png' },
            { name: 'Gatito Amor',      emoji: '😍', image: '/emojis/kawaii-cats/cat_love.png' },
            { name: 'Gatito Shock',     emoji: '😱', image: '/emojis/kawaii-cats/cat_shock.png' },
            { name: 'Gatito Triste',    emoji: '😢', image: '/emojis/kawaii-cats/cat_sad.png' },
            { name: 'Gatito Sorpresa',  emoji: '😮', image: '/emojis/kawaii-cats/cat_surprise.png' },
            { name: 'Gatito Llanto',    emoji: '😭', image: '/emojis/kawaii-cats/cat_crying.png' },
            { name: 'Gatito ZZZ',       emoji: '😴', image: '/emojis/kawaii-cats/cat_sleep.png' },
            { name: 'Gatito Tímido',    emoji: '😊', image: '/emojis/kawaii-cats/cat_shy.png' },
            { name: 'Gatito Beso',      emoji: '😘', image: '/emojis/kawaii-cats/cat_kiss.png' },
            { name: 'Gatito Jijiji',    emoji: '🤭', image: '/emojis/kawaii-cats/cat_giggle.png' },
            { name: 'Gatito Confuso',   emoji: '😕', image: '/emojis/kawaii-cats/cat_confused.png' },
            { name: 'Gatito Enojado',   emoji: '😡', image: '/emojis/kawaii-cats/cat_angry.png' },
            { name: 'Gatito Wow',       emoji: '🤩', image: '/emojis/kawaii-cats/cat_excited.png' },
            { name: 'Gatito Sonrojo',   emoji: '🥰', image: '/emojis/kawaii-cats/cat_blush.png' },
            { name: 'Gatito Duda',      emoji: '🤨', image: '/emojis/kawaii-cats/cat_doubt.png' },
            { name: 'Gatito Cool',      emoji: '😏', image: '/emojis/kawaii-cats/cat_smirk.png' },
        ],
    },
    'husky-kawaii-v1': {
        name: 'Husky Kawaii',
        reactions: [
            { name: 'Husky Dormido',    emoji: '😴', image: '/emojis/husky-kawaii/DORMIDO.png' },
            { name: 'Husky Feliz',      emoji: '😄', image: '/emojis/husky-kawaii/FELIZ.png' },
            { name: 'Husky Amigos',     emoji: '🫂', image: '/emojis/husky-kawaii/FRIENDS.png' },
            { name: 'Husky Invierno',   emoji: '❄️', image: '/emojis/husky-kawaii/INVERNAL.png' },
            { name: 'Husky Jugando',    emoji: '⚽', image: '/emojis/husky-kawaii/JUGANDO.png' },
            { name: 'Husky Hola',       emoji: '👋', image: '/emojis/husky-kawaii/KONICHIGUA.png' },
        ],
    },
    'tortuga-kawaii-v1': {
        name: 'Tortuga Kawaii',
        reactions: [
            { name: 'Tortuga Playa',    emoji: '🏖️', image: '/emojis/tortuga-kawaii/BEACH.png' },
            { name: 'Tortuga Dormida',  emoji: '😴', image: '/emojis/tortuga-kawaii/DURMIENDO.png' },
            { name: 'Tortuga Feliz',    emoji: '😊', image: '/emojis/tortuga-kawaii/FELIZ.png' },
            { name: 'Tortuga Amigos',   emoji: '🫂', image: '/emojis/tortuga-kawaii/FRIENDS.png' },
            { name: 'Tortuga Jugando',  emoji: '⚽', image: '/emojis/tortuga-kawaii/JUGANDO.png' },
            { name: 'Tortuga Hola',     emoji: '👋', image: '/emojis/tortuga-kawaii/OHAYO.png' },
        ],
    },
    'tortuga-kawaii-v2': {
        name: 'Tortuga Kawaii 2',
        reactions: [
            { name: 'Tortuga Artista',  emoji: '🎨', image: '/emojis/tortuga-kawaii-2/ARTISTA.png' },
            { name: 'Tortuga Chef',     emoji: '👩‍🍳', image: '/emojis/tortuga-kawaii-2/BAKING.png' },
            { name: 'Tortuga Viajera',  emoji: '⛺', image: '/emojis/tortuga-kawaii-2/EXPLORADOR.png' },
            { name: 'Tortuga Shopping', emoji: '🛍️', image: '/emojis/tortuga-kawaii-2/SHOPPING.png' },
            { name: 'Tortuga Story',    emoji: '📖', image: '/emojis/tortuga-kawaii-2/STORYTIME.png' },
            { name: 'Tortuga Ramen',    emoji: '🍜', image: '/emojis/tortuga-kawaii-2/YUMMY RAMEN.png' },
        ],
    },
    'dragon-kawaii-v1': {
        name: 'Dragon Kawaii',
        reactions: [
            { name: 'Dragon Amor',      emoji: '❤️', image: '/emojis/dragon-kawaii/AMOR.png' },
            { name: 'Dragon Dormido',   emoji: '😴', image: '/emojis/dragon-kawaii/DURMIENDO.png' },
            { name: 'Dragon Feliz',     emoji: '😊', image: '/emojis/dragon-kawaii/FELIZ.png' },
            { name: 'Dragon Guiño',     emoji: '😉', image: '/emojis/dragon-kawaii/GUINO.png' },
            { name: 'Dragon Hola',      emoji: '👋', image: '/emojis/dragon-kawaii/HOLA.png' },
            { name: 'Dragon Seguro',    emoji: '🛡️', image: '/emojis/dragon-kawaii/SEGURO.png' },
            { name: 'Dragon Super',     emoji: '🤩', image: '/emojis/dragon-kawaii/SUPER FELIZ.png' },
            { name: 'Dragon Triste',    emoji: '😢', image: '/emojis/dragon-kawaii/TRISTE.png' },
        ],
    },
    'peach-kawaii-v1': {
        name: 'Peach Kawaii',
        reactions: [
            { name: 'Peach Adorable',   emoji: '🥺', image: '/emojis/peach-kawaii/ADORABLE.png' },
            { name: 'Peach Dormido',    emoji: '😴', image: '/emojis/peach-kawaii/DORMIDO.png' },
            { name: 'Peach Enamorado',  emoji: '😍', image: '/emojis/peach-kawaii/ENAMORADO.png' },
            { name: 'Peach Enojado',    emoji: '😠', image: '/emojis/peach-kawaii/ENOJADO.png' },
            { name: 'Peach Feliz',      emoji: '😊', image: '/emojis/peach-kawaii/FELIZ.png' },
            { name: 'Peach Paz',        emoji: '✌️', image: '/emojis/peach-kawaii/PAZ Y AMOR.png' },
            { name: 'Peach Saludo',     emoji: '👋', image: '/emojis/peach-kawaii/SALUDO.png' },
            { name: 'Peach Super',      emoji: '🤩', image: '/emojis/peach-kawaii/SUPER FELIZ.png' },
        ],
    },
    'gatos-anime-v1': {
        name: 'Gatos Anime',
        reactions: [
            { name: 'Gato Amor',        emoji: '❤️', image: '/emojis/gatos-anime/AMOR.png' },
            { name: 'Gato Contento',    emoji: '😊', image: '/emojis/gatos-anime/CONTENTO.png' },
            { name: 'Gato Relax',       emoji: '😌', image: '/emojis/gatos-anime/DESCANSANDO.png' },
            { name: 'Gato Dormido',     emoji: '😴', image: '/emojis/gatos-anime/DORMIDO.png' },
            { name: 'Gato Esperando',   emoji: '⏳', image: '/emojis/gatos-anime/ESPERANDO.png' },
            { name: 'Gato Guiño',       emoji: '😉', image: '/emojis/gatos-anime/GUINO.png' },
            { name: 'Gato Jugueton',    emoji: '🐈', image: '/emojis/gatos-anime/JUGUETON.png' },
            { name: 'Gato Sorpresa',    emoji: '😲', image: '/emojis/gatos-anime/SORPRENDIDO.png' },
            { name: 'Gato Super',       emoji: '🤩', image: '/emojis/gatos-anime/SUPER FELIZ.png' },
            { name: 'Gato Vuelta',      emoji: '🔄', image: '/emojis/gatos-anime/VUELTA.png' },
        ],
    },
    'mapache-kawaii-v1': {
        name: 'Mapache Kawaii',
        reactions: [
            { name: 'Mapache Artista',  emoji: '🎨', image: '/emojis/mapache-kawaii/ARTISTA.png' },
            { name: 'Mapache Sueños',   emoji: '😴', image: '/emojis/mapache-kawaii/DULCES_SUENOS.png' },
            { name: 'Mapache Viajero',  emoji: '⛺', image: '/emojis/mapache-kawaii/EXPLORADOR.png' },
            { name: 'Mapache Cumple',   emoji: '🎂', image: '/emojis/mapache-kawaii/FELIZ CUMPLE.png' },
            { name: 'Mapache Fruta',    emoji: '🍎', image: '/emojis/mapache-kawaii/FRUTA.png' },
            { name: 'Mapache Hola',     emoji: '👋', image: '/emojis/mapache-kawaii/HOLA AMIGO.png' },
            { name: 'Mapache Lector',   emoji: '📖', image: '/emojis/mapache-kawaii/LECTOR.png' },
            { name: 'Mapache Plantas',  emoji: '🪴', image: '/emojis/mapache-kawaii/PLANTLOVER.png' },
        ],
    },
    'delfin-kawaii-v1': {
        name: 'Delfin Kawaii',
        reactions: [
            { name: 'Delfin Cansado',   emoji: '😫', image: '/emojis/delfin-kawaii/CANSADO.png' },
            { name: 'Delfin Feliz',     emoji: '😊', image: '/emojis/delfin-kawaii/DELFIN FELIZ.png' },
            { name: 'Delfin Divertido', emoji: '🥳', image: '/emojis/delfin-kawaii/DIVERTIDO.png' },
            { name: 'Delfin Amor',      emoji: '😍', image: '/emojis/delfin-kawaii/ENAMORADO.png' },
            { name: 'Delfin Enojo',     emoji: '😠', image: '/emojis/delfin-kawaii/ENOJADO.png' },
            { name: 'Delfin Nervios',   emoji: '😰', image: '/emojis/delfin-kawaii/NERVIOSO.png' },
            { name: 'Delfin Sorpresa',  emoji: '😲', image: '/emojis/delfin-kawaii/SORPRENDIDO.png' },
            { name: 'Delfin Triste',    emoji: '😢', image: '/emojis/delfin-kawaii/TRISTE.png' },
        ],
    },
    'estrella-kawaii-v1': {
        name: 'Estrella Kawaii',
        reactions: [
            { name: 'Estrella Amor',      emoji: '😍', image: '/emojis/estrella-kawaii/AMOR.png' },
            { name: 'Estrella Susto',     emoji: '😨', image: '/emojis/estrella-kawaii/ASUSTADO.png' },
            { name: 'Estrella Dormida',   emoji: '😴', image: '/emojis/estrella-kawaii/DURMIENDO.png' },
            { name: 'Estrella Enojo',     emoji: '😠', image: '/emojis/estrella-kawaii/ENOJO.png' },
            { name: 'Estrella Feliz',     emoji: '😊', image: '/emojis/estrella-kawaii/FELIZ.png' },
            { name: 'Estrella Triste',    emoji: '😭', image: '/emojis/estrella-kawaii/LLORANDO.png' },
            { name: 'Estrella Risa',      emoji: '🤣', image: '/emojis/estrella-kawaii/RISA.png' },
            { name: 'Estrella Super',     emoji: '🤩', image: '/emojis/estrella-kawaii/SUPER FELIZ.png' },
        ],
    },
};

/**
 * Regex for detecting premium emoji shortcodes: [s:pack_id:reaction_name]
 */
export const PREMIUM_EMOJI_REGEX = /\[s:([a-z0-9-]+):([^\]]+)\]/g;

/**
 * Formats a premium emoji as a shortcode string.
 */
export function formatPremiumEmojiShortcode(packId: string, reactionName: string): string {
    return `[s:${packId}:${reactionName}]`;
}

/**
 * Resolves a shortcode back to its emoji data (image and metadata).
 */
export function resolvePremiumEmoji(packId: string, reactionName: string): PremiumEmoji | null {
    const pack = PACK_IMAGES[packId];
    if (!pack) return null;
    return pack.reactions.find(r => r.name === reactionName) || null;
}
