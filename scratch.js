async function run() {
    try {
        const res = await fetch("https://live.gopocket.com.mx/perfil/86f3aca0-5d8d-41e6-923c-bd5e014c9abd/p/6356e378-c542-45c4-8be3-11f1c8792b30?bypass_cache=" + Date.now(), { cache: 'no-store' });
        const html = await res.text();
        const matches = html.match(/<meta[^>]+property="og:[^>]+>/g);
        console.log(matches);
    } catch (e) {
        console.error(e);
    }
}
run();
