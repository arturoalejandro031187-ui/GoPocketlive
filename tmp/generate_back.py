import os
import cv2
import numpy as np
from PIL import Image, ImageDraw

def main():
    out_dir = r"C:\Users\ALEJANDRO\Documents\GOPOCKET LIVE ORIGINAL\public\cards"
    os.makedirs(out_dir, exist_ok=True)
    
    # Create an image 721x1024
    width, height = 721, 1024
    img = Image.new('RGB', (width, height), (10, 10, 15)) # Dark navy/black border if any
    
    # Actually, the user has a blank_card.png which has a nice gold border and linen!
    # Let's try to load either blank_card.png or just generate one natively.
    # The gold border is nice, let's read the 2 of diamonds, extract the border, and fill the center with dark red!
    bg_path = r'C:\Users\ALEJANDRO\.gemini\antigravity\brain\e826e10d-59dd-461f-bb98-86c87be7cc64\media__1775685520704.jpg'
    
    if os.path.exists(bg_path):
        cv_img = cv2.imread(bg_path)
        # Gold border is outside x=50, y=50. Inside, we just fill with a classic casino pattern or solid color.
        # Let's fill the interior box with maroon/dark red
        maroon = (40, 20, 120) # BGR
        interior = cv_img.copy()
        
        # We can draw nice geometric diamonds to simulate a casino grid back!
        cv2.rectangle(interior, (45, 45), (width-45, height-45), maroon, -1)
        
        # Add diagonal grid lines
        for i in range(-height, width+height, 30):
            cv2.line(interior, (i, 0), (i+height, height), (50, 30, 140), 2)
            cv2.line(interior, (i, height), (i+height, 0), (50, 30, 140), 2)
            
        # Draw a thick golden inner border to contain the grid
        cv2.rectangle(interior, (45, 45), (width-45, height-45), (100, 150, 220), 5) # BGR
        
        # Central Logo / Emblem
        cv2.circle(interior, (width//2, height//2), 150, maroon, -1)
        cv2.circle(interior, (width//2, height//2), 150, (100, 150, 220), 8)
        
        cv2.imwrite(os.path.join(out_dir, 'card_back.png'), interior)
        print("card_back.png created using source texture border!")
    else:
        print("Base image not found")

if __name__ == '__main__':
    main()
