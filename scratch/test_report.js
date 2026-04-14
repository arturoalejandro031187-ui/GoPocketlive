const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const envLocal = fs.readFileSync('.env.local', 'utf8');
let liveUrl, liveKey;
for(const line of envLocal.split('\n')) {
    if(line.startsWith('NEXT_PUBLIC_SUPABASE_URL_LIVE=')) {
        liveUrl = line.split('=')[1].trim().replace(/['"]/g, '');
    }
    if(line.startsWith('SUPABASE_SERVICE_ROLE_KEY_LIVE=')) {
        liveKey = line.split('=')[1].trim().replace(/['"]/g, '');
    }
}

const db = createClient(liveUrl, liveKey);

(async () => {
    try {
        // get a post id to use as valid foreign key
        const { data: posts } = await db.from('social_posts').select('id, user_id').limit(1);
        if(!posts || !posts.length) return console.log('No posts found');
        const targetId = posts[0].id;
        
        // Use a valid UUID format for reporter
        const reporterId = posts[0].user_id; 
        
        const { data, error } = await db.from('social_reports').insert({
            reporter_id: reporterId,
            target_id: targetId,
            target_type: 'post',
            reason: '[COMUNIDAD] Spam',
            comment: 'si',
            status: 'pending'
        });
        console.log('Result error:', error);
    } catch(err) {
        console.error('JS Error:', err);
    }
})();
