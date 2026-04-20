import cv2
import numpy as np
import os

input_file = "C:/Users/ALEJANDRO/.gemini/antigravity/brain/0297a1ef-263f-459c-8df4-d3950222a6ab/true_cat_emojis_1776642653884.png"
output_dir = "C:/Users/ALEJANDRO/Documents/GOPOCKET LIVE ORIGINAL/public/emojis/kawaii-cats"

if not os.path.exists(output_dir):
    os.makedirs(output_dir)

# Read the image
image = cv2.imread(input_file)
if image is None:
    print("Could not read image")
    exit(1)

# Convert to grayscale and threshold to find non-white objects
gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
# Anything darker than 240 is considered part of the cat
_, thresh = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

# Find contours
contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

# Filter contours by size to avoid noise
min_area = 1000 # reasonable size for a cat face
faces = []
for cnt in contours:
    x, y, w, h = cv2.boundingRect(cnt)
    if w*h > min_area:
        faces.append((x, y, w, h))

# Sort faces left-to-right, top-to-bottom
# Group by rows: sort by Y first, then group, then X within groups
faces.sort(key=lambda b: b[1])
rows = []
current_row = []
last_y = -100
for f in faces:
    x, y, w, h = f
    if y - last_y > h/2: # new row
        if current_row:
            rows.append(sorted(current_row, key=lambda b: b[0]))
        current_row = [f]
    else:
        current_row.append(f)
    last_y = y
if current_row:
    rows.append(sorted(current_row, key=lambda b: b[0]))

# Flatten the sorted rows
sorted_faces = [f for row in rows for f in row]

names = [
    'cat_happy', 'cat_laugh', 'cat_wink', 'cat_love', 'cat_shock', 'cat_sad',
    'cat_surprise', 'cat_crying', 'cat_sleep', 'cat_shy', 'cat_kiss', 'cat_giggle',
    'cat_confused', 'cat_angry', 'cat_excited', 'cat_blush', 'cat_doubt', 'cat_smirk',
    'cat_extra1', 'cat_extra2', 'cat_extra3', 'cat_extra4', 'cat_extra5', 'cat_extra6'
]

print(f"Found {len(sorted_faces)} cat faces.")

# Extract and save
for idx, (x, y, w, h) in enumerate(sorted_faces):
    if idx >= len(names):
        break
        
    name = names[idx]
    
    # Add a little padding without going out of bounds
    pad = 10
    x1 = max(0, x - pad)
    y1 = max(0, y - pad)
    x2 = min(image.shape[1], x + w + pad)
    y2 = min(image.shape[0], y + h + pad)
    
    face_img = image[y1:y2, x1:x2]
    
    # Create RGBA version for transparency
    rgba = cv2.cvtColor(face_img, cv2.COLOR_BGR2BGRA)
    
    # Use floodfill from corners to make background transparent
    # Or simply replace pure white with transparent
    
    h_face, w_face = rgba.shape[:2]
    mask = np.zeros((h_face+2, w_face+2), np.uint8)
    # create a copy for floodfilling
    fill_img = face_img.copy()
    
    # simple transparency replacement (pixels close to white)
    dist = np.linalg.norm(rgba[:,:,:3] - np.array([255,255,255]), axis=2)
    rgba[dist < 30, 3] = 0 # set alpha 0
    
    out_path = os.path.join(output_dir, f"{name}.png")
    cv2.imwrite(out_path, rgba)
    print(f"Saved {name}.png")
    
print("Extraction complete.")
