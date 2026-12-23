/** Solo Safari sabe abrir HEIC: lo dibuja y lo guarda como JPEG. En los demás falla y se avisa. */
export async function toJpeg(heic: ArrayBuffer): Promise<ArrayBuffer | null> {
  const url = URL.createObjectURL(new Blob([heic], { type: 'image/heic' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob ? await blob.arrayBuffer() : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
