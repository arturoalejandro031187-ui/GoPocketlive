export async function compressImageInBrowser(file: File, maxMb: number = 4, maxDim: number = 3000): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.type === 'image/gif') return file; // Cannot easily compress GIF in browser canvas
  
  // If it's small enough, don't waste CPU
  if (file.size <= maxMb * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      
      ctx.drawImage(img, 0, 0, width, height);
      
      // We use 0.85 quality WebP to compress well and preserve transparency
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file);
          if (blob.size >= file.size) return resolve(file);
          
          const newName = file.name.replace(/\.[^.]+$/, '.webp');
          const newFile = new File([blob], newName, {
            type: 'image/webp',
            lastModified: Date.now(),
          });
          resolve(newFile);
        },
        'image/webp',
        0.85
      );
    };
    
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file); // Fallback to original
    };
    
    img.src = url;
  });
}
