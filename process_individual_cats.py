import cv2
import numpy as np
import os
import glob

# Mapeo de prefijos raw con el nombre final
files_map = {
    'raw_cat_happy': 'cat_happy',
    'raw_cat_laugh': 'cat_laugh',
    'raw_cat_wink': 'cat_wink',
    'raw_cat_love': 'cat_love',
    'raw_cat_shock': 'cat_shock',
    'raw_cat_sad': 'cat_sad',
    'raw_cat_surprise': 'cat_surprise',
    'raw_cat_crying': 'cat_crying',
    'raw_cat_sleep': 'cat_sleep',
    'raw_cat_shy': 'cat_shy',
    'raw_cat_kiss': 'cat_kiss',
    'raw_cat_giggle': 'cat_giggle',
    'raw_cat_confused': 'cat_confused',
    'raw_cat_angry': 'cat_angry',
    'raw_cat_excited': 'cat_excited',
    'raw_cat_blush': 'cat_blush',
    'raw_cat_doubt': 'cat_doubt',
    'raw_cat_smirk': 'cat_smirk'
}

input_dir = "C:/Users/ALEJANDRO/.gemini/antigravity/brain/0297a1ef-263f-459c-8df4-d3950222a6ab"
output_dir = "C:/Users/ALEJANDRO/Documents/GOPOCKET LIVE ORIGINAL/public/emojis/kawaii-cats"

if not os.path.exists(output_dir):
    os.makedirs(output_dir)

# Buscar los archivos que acabamos de generar
generated_files = glob.glob(os.path.join(input_dir, "raw_cat_*.png"))

for path in generated_files:
    basename = os.path.basename(path)
    # Ejemplo de basename: raw_cat_happy_1776642833001.png
    prefix = ""
    for k in files_map.keys():
        if basename.startswith(k):
            prefix = k
            break
            
    if not prefix:
        continue
        
    final_name = files_map[prefix]
    
    # Leer imagen
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if img is None:
        continue
        
    # Asegurar que tenga 4 canales
    if img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
        
    # Encontrar la bounding box del gato (todo lo que no sea blanco)
    gray = cv2.cvtColor(img, cv2.COLOR_BGRA2GRAY)
    _, thresh = cv2.threshold(gray, 245, 255, cv2.THRESH_BINARY_INV)
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    if contours:
        # Encontrar el bounding box más grande
        largest_contour = max(contours, key=cv2.contourArea)
        x, y, w, h = cv2.boundingRect(largest_contour)
        
        # Recortar con un pequeño margen
        pad = 15
        x1 = max(0, x - pad)
        y1 = max(0, y - pad)
        x2 = min(img.shape[1], x + w + pad)
        y2 = min(img.shape[0], y + h + pad)
        
        img = img[y1:y2, x1:x2]
        
    # Convertir blanco puro y casi puro a transparente
    diff = np.linalg.norm(img[:,:,:3] - np.array([255,255,255]), axis=2)
    img[diff < 30, 3] = 0
    
    # Redimensionar a tamaño de sticker (128x128 maximo en proporción)
    h, w = img.shape[:2]
    # Queremos que entre en caja de 128x128
    scale = 128 / max(h, w)
    new_w = int(w * scale)
    new_h = int(h * scale)
    
    resized = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)
    
    out_path = os.path.join(output_dir, f"{final_name}.png")
    cv2.imwrite(out_path, resized)
    print("Procesado y guardado: " + final_name + ".png")

print("Todas las imagenes individuales han sido procesadas con transparencia.")
