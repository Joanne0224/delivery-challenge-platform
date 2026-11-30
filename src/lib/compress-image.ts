// 只在瀏覽器用（canvas）：公告附圖上傳前先在手機上縮小
// 公告附圖全體都會看：長邊 1600px（海報上的字還看得清楚）、400 KB 內，省免費方案的流量
export function compressAnnouncementImage(file: File): Promise<File> {
  return resize(file, 1600, 400 * 1024);
}

async function resize(file: File, maxSide: number, targetBytes: number): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && (blob.size <= targetBytes || quality === 0.5)) {
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  }
  return file;
}
