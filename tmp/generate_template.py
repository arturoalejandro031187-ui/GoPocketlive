import cv2
import numpy as np
import sys

def main():
    img_path = r'C:\Users\ALEJANDRO\.gemini\antigravity\brain\e826e10d-59dd-461f-bb98-86c87be7cc64\media__1775685520704.jpg' # 2 of diamonds
    img = cv2.imread(img_path)
    if img is None:
        print("Failed to load image")
        return
    
    # 1. Isolate the center pip (it is ornate, let's save it as template!)
    # Center is around x=360, y=512. Size of pip is maybe 200x200
    h, w = img.shape[:2]
    pip_crop = img[h//2-120:h//2+120, w//2-80:w//2+80]
    
    # create alpha channel for pip: anything that is not red makes transparent?
    # actually, just keep pip as is, maybe create a mask for it
    lower_red1 = np.array([0, 0, 80])
    upper_red1 = np.array([80, 80, 255])
    # The gold border also has red in it? No, gold is yellowish.
    
    # To create blank canvas, mask all very red pixels inside the border
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    # Red is around hue 0-10 and 160-180 in OpenCV
    lower_red1 = np.array([0, 50, 50])
    upper_red1 = np.array([10, 255, 255])
    mask1 = cv2.inRange(hsv, lower_red1, upper_red1)
    
    lower_red2 = np.array([160, 50, 50])
    upper_red2 = np.array([180, 255, 255])
    mask2 = cv2.inRange(hsv, lower_red2, upper_red2)
    
    mask = mask1 + mask2
    
    # Dilate mask to ensure edges are covered
    kernel = np.ones((5,5), np.uint8)
    mask_dilated = cv2.dilate(mask, kernel, iterations=2)
    
    # Inpaint
    blank_canvas = cv2.inpaint(img, mask_dilated, 5, cv2.INPAINT_NS)
    
    # Save results
    cv2.imwrite('blank_card.png', blank_canvas)
    cv2.imwrite('pip_diamond.png', pip_crop)
    cv2.imwrite('mask.png', mask_dilated)
    
    print("Done generating templates")

if __name__ == '__main__':
    main()
