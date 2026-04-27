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
