import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def draw_text(draw, text, x, y, font, fill, align="center"):
    bbox = draw.textbbox((0,0), text, font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    
    if align == "center":
        x -= w / 2
        y -= h / 2
    elif align == "right":
        x -= w
        
    draw.text((x, y), text, font=font, fill=fill)

def main():
    out_dir = r"C:\Users\ALEJANDRO\Documents\GOPOCKET LIVE ORIGINAL\public\cards"
    os.makedirs(out_dir, exist_ok=True)
    
    blank_card_path = 'blank_card.png'
    pip_diamond_path = 'pip_diamond.png'
    
    if not os.path.exists(blank_card_path):
        print("Missing blank_card_path")
        return
        
    base_img = cv2.imread(blank_card_path)
    diamond_img = cv2.imread(pip_diamond_path)
    
    # Try multiple fonts. timesbd.ttf or georgiab.ttf
    try:
        font_large = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 100)
        font_small = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 60)
        font_gigantic = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 350)
    except:
        font_large = ImageFont.load_default()
        font_small = ImageFont.load_default()
        font_gigantic = ImageFont.load_default()

    ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
    suits = ['Diamantes', 'Corazones', 'Picas', 'Treboles']
    colors = {
        'Diamantes': (142, 28, 30), # BGR for PIL is RGB: so (142, 28, 30) is dark red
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

    # Center coords of a 721x1024 card
    cx, cy = 721 // 2, 1024 // 2
    
    # Pip Layouts: (x, y) relative to center, given in scale [-1, 1], y in [-1, 1]
    # We will multiply by x_spread, y_spread
    x_spread = 150
    y_spread = 300
    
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

    def place_pip(canvas_cv2, px, py, suit):
        if suit == 'Diamantes':
            h, w = diamond_img.shape[:2]
            center = (int(px), int(py))
            mask = 255 * np.ones(diamond_img.shape, diamond_img.dtype)
            try:
                canvas_cv2[:] = cv2.seamlessClone(diamond_img, canvas_cv2, mask, center, cv2.NORMAL_CLONE)
            except:
                # If seamlessClone fails (e.g. out of bounds), just ignore or simple paste
                pass
        else:
            # We'll draw text pips using Pillow later
            pass

    for suit in suits:
        for rank in ranks:
            # COPY base canvas
            card_cv2 = base_img.copy()
            
            # Place detailed pips for Diamonds using cv2 first
            if suit == 'Diamantes' and rank in layouts:
                for pos in layouts[rank]:
                    px = cx + pos[0] * x_spread
                    py = cy + pos[1] * y_spread
                    # In true cards, bottom pips are upside down!
                    # For a diamond it is symmetrical, so we just place it
                    place_pip(card_cv2, px, py, suit)
                    
            if suit == 'Diamantes' and rank in ['J', 'Q', 'K']:
                # Place a large pip in center
                place_pip(card_cv2, cx, cy, suit)
                
            # Now switch to Pillow for drawing text and other suits
            # cv2 is BGR! PIL is RGB!
            card_rgb = cv2.cvtColor(card_cv2, cv2.COLOR_BGR2RGB)
            pil_img = Image.fromarray(card_rgb)
            draw = ImageDraw.Draw(pil_img)
            
            color = colors[suit]
            symbol = symbols[suit]
            
            # Draw corner texts:
            # Top Left
            draw_text(draw, rank, 85, 90, font_large, color)
            draw_text(draw, symbol, 85, 170, font_small, color)
            
            # Draw bottom right (rotated)
            # Create a small image for the bottom text, rotate 180, and paste
            corner_w, corner_h = 200, 300
            corner_img = Image.new('RGBA', (corner_w, corner_h), (0,0,0,0))
            corner_draw = ImageDraw.Draw(corner_img)
            draw_text(corner_draw, rank, corner_w//2, 90, font_large, color)
            draw_text(corner_draw, symbol, corner_w//2, 170, font_small, color)
            
            corner_rotated = corner_img.rotate(180)
            # Paste it at bottom right
            pil_img.paste(corner_rotated, (721 - corner_w - 5, 1024 - corner_h - 5), corner_rotated)
            
            # Draw Pips for non-diamonds:
            if suit != 'Diamantes' and rank in layouts:
                for pos in layouts[rank]:
                    px = cx + pos[0] * x_spread
                    py = cy + pos[1] * y_spread
                    # If bottom half, rotate pip 180? Typically yes, except diamond is symmetric
                    char_img = Image.new('RGBA', (300, 300), (0,0,0,0))
                    char_draw = ImageDraw.Draw(char_img)
                    draw_text(char_draw, symbol, 150, 150, font_gigantic, color)
                    
                    if pos[1] > 0: # bottom half usually inverted
                        char_img = char_img.rotate(180)
                        
                    pil_img.paste(char_img, (int(px - 150), int(py - 150)), char_img)
                    
            if suit != 'Diamantes' and rank in ['J', 'Q', 'K']:
                char_img = Image.new('RGBA', (300, 300), (0,0,0,0))
                char_draw = ImageDraw.Draw(char_img)
                draw_text(char_draw, symbol, 150, 150, font_gigantic, color)
                pil_img.paste(char_img, (int(cx - 150), int(cy - 150)), char_img)

            # Draw huge letter for Faces
            if rank in ['J', 'Q', 'K']:
                face_color = (0, 0, 0) if suit in ['Diamantes', 'Corazones'] else (142, 28, 30)
                # Draw HUGE text in center
                draw_text(draw, rank, cx, cy, font_gigantic, face_color)

            # Save card
            filename = f"{suit.lower()}_{rank.lower()}.png"
            filepath = os.path.join(out_dir, filename)
            pil_img.save(filepath)
            print(f"Generated {filename}")

if __name__ == '__main__':
    main()
