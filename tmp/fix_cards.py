import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def create_perfect_blank(img_path):
    img = cv2.imread(img_path)
    if img is None:
        print("Failed to load image")
        return None
        
    blank = img.copy()
    
    # The center of 2 of diamonds is empty: x=100..600, y=400..620
    # We will use the far left margin, which is completely empty of any pips on all cards!
    # x=70 to 170, y=400 to 500 (100x100 patch)
    patch = img[400:500, 70:170]
    ph, pw = patch.shape[:2]
    
    # We will tile this patch over the interior of the card to wipe everything!
    # Interior: x=35..685, y=35..985 (leaving the gold border intact)
    # The gold border seems to end around x=40, y=40
    # Let's be safe: x=45..675, y=45..975
    
    for y in range(45, 975, ph):
        for x in range(45, 675, pw):
            h_rem = min(ph, 975 - y)
            w_rem = min(pw, 675 - x)
            blank[y:y+h_rem, x:x+w_rem] = patch[0:h_rem, 0:w_rem]
            
    # However, tiling might have visible seams. Let's try seamlessly blending the edges of the patch?
    # Because of the simple linen, the seams might be slightly visible. 
    # An alternative is just tiling the patch, and applying a very slight blur only on the seams?
    
    cv2.imwrite('tmp/blank_card_tiled.png', blank)
    return blank

def create_pip_with_alpha(img_path):
    img = cv2.imread(img_path)
    # The top pip is around y=150..350, x=240..480
    pip = img[150:350, 240:480]
    
    # Create alpha channel:
    # Convert to HSV to find red
    hsv = cv2.cvtColor(pip, cv2.COLOR_BGR2HSV)
    lower_red1 = np.array([0, 30, 30])
    upper_red1 = np.array([15, 255, 255])
    lower_red2 = np.array([165, 30, 30])
    upper_red2 = np.array([180, 255, 255])
    
    mask = cv2.inRange(hsv, lower_red1, upper_red1) + cv2.inRange(hsv, lower_red2, upper_red2)
    # Find gold patterns? The center of the pip might have gold. 
    # The masking approach might destroy internal details if they are not specifically "red".
    
    # If we instead just use the pip WITH its background, and paste it, does it look bad?
    # Let's try to just return the cropped pip, but tightly cropped.
    cv2.imwrite('tmp/pip_diamond_raw.png', pip)
    return pip

def draw_text(draw, text, x, y, font, fill, align="center"):
    bbox = draw.textbbox((0,0), text, font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    
    if align == "center":
        x -= w / 2
        y -= h / 2
        
    draw.text((x, y), text, font=font, fill=fill)

def main():
    img_path = r'C:\Users\ALEJANDRO\.gemini\antigravity\brain\e826e10d-59dd-461f-bb98-86c87be7cc64\media__1775685520704.jpg'
    
    blank_cv2 = create_perfect_blank(img_path)
    if blank_cv2 is None: return
    
    pip_cv2 = create_pip_with_alpha(img_path)
    
    out_dir = r"C:\Users\ALEJANDRO\Documents\GOPOCKET LIVE ORIGINAL\public\cards"
    os.makedirs(out_dir, exist_ok=True)
    
    try:
        font_large = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 120)
        font_small = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 80)
        font_pips = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 140) 
        font_face = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 400) 
    except:
        font_large = font_small = font_pips = font_face = ImageFont.load_default()

    ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
    suits = ['Diamantes', 'Corazones', 'Picas', 'Treboles']
    colors = {
        'Diamantes': (142, 28, 30),
        'Corazones': (142, 28, 30),
        'Picas': (30, 30, 30),
        'Treboles': (30, 30, 30)
    }
    symbols = {
        'Diamantes': '♦',
        'Corazones': '♥',
        'Picas': '♠',
        'Treboles': '♣'
    }

    cx, cy = 721 // 2, 1024 // 2
    
    # x_spread = 150 -> distance from center. Width is 721, so 360-150=210, 360+150=510. Good.
    # y_spread = 300 -> distance from center. Height is 1024, 512-300=212, 512+300=812. Good for extreme!
    # But for a 10, we have intermediate rows.
    # Let's define the points precisely in absolute terms based on center
    x_off = 150
    y_off = 280
    
    layouts = {
        'A': [(0, 0)],
        '2': [(0, -1), (0, 1)],
        '3': [(0, -1), (0, 0), (0, 1)],
        '4': [(-1, -1), (1, -1), (-1, 1), (1, 1)],
        '5': [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)],
        '6': [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)],
        '7': [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1), (0, -0.5)],
        '8': [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1), (0, -0.5), (0, 0.5)],
        '9': [(-1, -1), (1, -1), (-1, -0.33), (1, -0.33), (-1, 0.33), (1, 0.33), (-1, 1), (1, 1), (0, 0)],
        '10': [(-1, -1), (1, -1), (-1, -0.33), (1, -0.33), (-1, 0.33), (1, 0.33), (-1, 1), (1, 1), (0, -0.66), (0, 0.66)]
    }

    for suit in suits:
        for rank in ranks:
            base_rgb = cv2.cvtColor(blank_cv2, cv2.COLOR_BGR2RGB)
            pil_img = Image.fromarray(base_rgb)
            draw = ImageDraw.Draw(pil_img)
            
            color = colors[suit]
            symbol = symbols[suit]
            
            # Draw corner texts:
            draw_text(draw, rank, 90, 100, font_large, color)
            draw_text(draw, symbol, 90, 180, font_small, color)
            
            # Bottom Right
            corner_img = Image.new('RGBA', (200, 300), (0,0,0,0))
            corner_draw = ImageDraw.Draw(corner_img)
            draw_text(corner_draw, rank, 100, 100, font_large, color)
            draw_text(corner_draw, symbol, 100, 180, font_small, color)
            corner_rotated = corner_img.rotate(180)
            pil_img.paste(corner_rotated, (721 - 200 - 5, 1024 - 300 - 5), corner_rotated)

            # Draw pips
            if rank in layouts:
                for pos in layouts[rank]:
                    px = cx + pos[0] * x_off
                    py = cy + pos[1] * y_off
                    
                    if suit == 'Diamantes':
                        # Paste the raw pip image using crop
                        pip_pil = Image.fromarray(cv2.cvtColor(pip_cv2, cv2.COLOR_BGR2RGB))
                        # Tightly crop the pip to avoid huge squarish overlaps
                        # The pip itself is inside 240x200. The diamond is maybe 120x160.
                        # Let's resize it to 120 width
                        req_w = 110
                        orig_w, orig_h = pip_pil.size
                        req_h = int(req_w * (orig_h / orig_w))
                        pip_pil = pip_pil.resize((req_w, req_h), Image.Resampling.LANCZOS)
                        
                        # Just paste it! (since background is the same tiled linen, the seam should be ok. 
                        # To minimize seam, use a soft alpha mask created globally)
                        # Create an alpha mask that fades out at the edges
                        mask = Image.new('L', pip_pil.size, 0)
                        mask_draw = ImageDraw.Draw(mask)
                        # Ellipse fade
                        mask_draw.ellipse((0, 0, req_w, req_h), fill=255)
                        
                        pil_img.paste(pip_pil, (int(px - req_w//2), int(py - req_h//2)), mask)
                    else:
                        # Draw using font
                        char_img = Image.new('RGBA', (200, 200), (0,0,0,0))
                        char_draw = ImageDraw.Draw(char_img)
                        draw_text(char_draw, symbol, 100, 80, font_pips, color)
                        
                        # Invert bottom half pips
                        if pos[1] > 0: 
                            char_img = char_img.rotate(180)
                            
                        pil_img.paste(char_img, (int(px - 100), int(py - 100)), char_img)

            # Face cards
            if rank in ['J', 'Q', 'K']:
                face_color = (0, 0, 0) if suit in ['Picas', 'Treboles'] else (142, 28, 30)
                draw_text(draw, rank, cx, cy - 40, font_face, face_color)
                # And a medium symbol below it
                char_img = Image.new('RGBA', (200, 200), (0,0,0,0))
                char_draw = ImageDraw.Draw(char_img)
                draw_text(char_draw, symbol, 100, 80, font_pips, color)
                pil_img.paste(char_img, (int(cx - 100), int(cy + 120)), char_img)

            filename = f"{suit.lower()}_{rank.lower()}.png"
            filepath = os.path.join(out_dir, filename)
            pil_img.save(filepath)

if __name__ == '__main__':
    main()
