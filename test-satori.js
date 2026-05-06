const React = require('react');
const { ImageResponse } = require('next/server');

async function run() {
    try {
        const thumbH = 392;
        const res = new ImageResponse(
            React.createElement('div', {
                style: {
                    width: 1200, height: 630, display: 'flex', flexDirection: 'column', background: '#000', fontFamily: 'sans-serif'
                }
            }, [
                React.createElement('div', {
                    style: {
                        position: 'relative', width: 1200, height: thumbH, flexShrink: 0, background: '#14091f'
                    }
                }, [
                    React.createElement('img', {
                        src: 'https://wsrv.nl/?url=https%3A%2F%2Fpub-5b2462102a09402eaad6f79f06b296c3.r2.dev%2Fuser-videos%2F86f3aca0-5d8d-41e6-923c-bd5e014c9abd%2Fthumbs%2F1776454514627-Gemini-Generated-Image-cwo52kcwo52kcwo5.jpg-large.webp&output=jpg',
                        width: 1200,
                        height: thumbH,
                        style: { width: 1200, height: thumbH, objectFit: 'cover', objectPosition: 'center', display: 'block' }
                    }),
                    React.createElement('div', {
                        style: {
                            position: 'absolute', left: 0, right: 0, top: 0, height: 120, background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, transparent 100%)', zIndex: 2
                        }
                    })
                ])
            ]),
            { width: 1200, height: 630 }
        );
        
        const buf = await res.arrayBuffer();
        console.log('Buffer length:', buf.byteLength);
        if (buf.byteLength > 0) {
            require('fs').writeFileSync('test-satori.png', Buffer.from(buf));
            console.log('Wrote test-satori.png');
        } else {
            console.log('0 BYTES RETURNED');
        }
    } catch (e) {
        console.error('ERROR:', e);
    }
}
run();
