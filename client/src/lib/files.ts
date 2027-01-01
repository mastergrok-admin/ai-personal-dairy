import toast from "react-hot-toast";
import { isNativeApp } from "@/lib/platform";
import { fetchFile } from "@/services/api";

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Downloads in a browser. In the app, which has no downloads, opens Android's share sheet instead. */
export async function saveFile(endpoint: string, filename: string): Promise<void> {
  try {
    const blob = await fetchFile(endpoint);
    if (isNativeApp) {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import("@capacitor/filesystem"),
        import("@capacitor/share"),
      ]);
      const { uri } = await Filesystem.writeFile({
        path: filename,
        data: await toBase64(blob),
        directory: Directory.Cache,
      });
      await Share.share({ title: filename, files: [uri] }).catch(() => {}); // closed without sharing
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "The file could not be downloaded");
  }
}
